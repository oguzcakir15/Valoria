begin;
-- Old editions have no weather observation. Keep them and their reports intact.
alter table valoria_private.news
  add column weather numeric check(weather between -.13 and .13),
  add column outlook text check(outlook in ('poor','mixed','good')),
  add column wheat_residue numeric check(abs(wheat_residue)<=2.5),
  add column benchmark_residue numeric check(abs(benchmark_residue)<=2.5);

create or replace function valoria_private.publish_news(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  prior valoria_private.news%rowtype;
  trends numeric[]:='{}'; stories jsonb:='[]'; t numeric;
  climate numeric; estimate numeric; innovation numeric;
begin
  select * into prior from valoria_private.news where room=r.id and day=r.market_day-1;
  -- Positive weather pressure means worse growing conditions, pushing wheat up.
  climate:=round(least(.13,greatest(-.13,.70*coalesce(prior.weather,0)
           +.045*sqrt(-2*ln(1-random()))*cos(2*pi()*random())))::numeric,5);
  estimate:=climate+.035*sqrt(-2*ln(1-random()))*cos(2*pi()*random());
  for i in 1..6 loop
    innovation:=(random()-.5)*.16;
    if i=1 then innovation:=.8*innovation+.25*climate; end if;
    t:=round(least(.15,greatest(-.15,.65*coalesce(prior.trend[i],0)+innovation)),4);
    trends:=array_append(trends,t);
    stories:=stories||jsonb_build_array(jsonb_build_array(
      valoria_private.dispatch(t,false,r.prices[i]),valoria_private.dispatch(t,true,r.prices[i])));
  end loop;
  insert into valoria_private.news(room,day,trend,reports,weather,outlook)
    values(r.id,r.market_day,trends,stories,climate,
      case when estimate>.035 then 'poor' when estimate<-.035 then 'good' else 'mixed' end);
end;
$$;

-- A host can reopen the same lobby before trading. Returning must not reroll the news.
create or replace function valoria_private.news_day() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.phase='in_game' and (old.phase='lobby' or new.market_day>old.market_day)
     and not exists(select from valoria_private.news where room=new.id and day=new.market_day) then
    perform valoria_private.publish_news(new);
  end if;
  return new;
end;
$$;

create or replace function valoria_private.settle(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  base int[] := '{20,40,80,100,60,150}';
  depth int[] := '{18,16,14,12,14,10}';
  shock numeric; ref int; lo int; hi int; closing int; npc_bid int; npc_ask int; volume int;
  final_day boolean := r.market_day=r.game_days;
  trends numeric[]; surprise int;
  residual numeric; independent_residual numeric;
  raw_quote numeric; raw_benchmark numeric;
  tie_seed uuid := gen_random_uuid();
begin
  select trend into trends from valoria_private.news where room=r.id and day=r.market_day;
  select wheat_residue,benchmark_residue into residual,independent_residual
    from valoria_private.news where room=r.id and day=r.market_day-1;
  if trends is not null and random()<.11 then
    surprise:=(1+floor(random()*6))::int * case when random()<.5 then -1 else 1 end;
  end if;
  for g in 1..6 loop
    shock:=case when trends is null then (floor(random()*31)-15)/100
                else trends[g]+(random()-.5)*.16 end;
    if abs(surprise)=g then shock:=shock+sign(surprise)*(.08+.06*random()); end if;
    raw_quote:=r.prices[g]*(.94+shock)+.06*base[g];
    raw_benchmark:=r.benchmark[g]*(.94+shock)+.06*base[g];
    if g=1 then
      raw_quote:=greatest(5,raw_quote+coalesce(residual,0));
      raw_benchmark:=greatest(5,raw_benchmark+coalesce(independent_residual,0));
    end if;
    ref:=greatest(5,5*round(raw_quote/5));
    r.benchmark[g]:=greatest(5,5*round(raw_benchmark/5));
    if g=1 then
      -- Use pre-auction values. Orders can never enter the liquidation path.
      update valoria_private.news set event=surprise,
        wheat_residue=round(raw_quote-ref,6),
        benchmark_residue=round(raw_benchmark-r.benchmark[1],6)
        where room=r.id and day=r.market_day;
    end if;
    hi := least(greatest(10,5*round(ref*.65/5)+5,5*round(ref*1.45/5)),
                5*round(r.prices[g]*1.25/5),5*round(base[g]*3.5/5));
    lo := least(hi,greatest(5,5*round(ref*.65/5),5*round(r.prices[g]*.75/5)));
    with book as (
      select * from valoria_private.orders where room=r.id and day=r.market_day and good=g
    ), quotes as (
      select p,
        greatest(0,round(depth[g]*(.85-.70*(p-ref)/greatest(5,ref*.18))))::int bid,
        greatest(0,round(depth[g]*(.85+.70*(p-ref)/greatest(5,ref*.18))))::int ask
      from generate_series(lo,hi,5) p
    ), totals as (
      select *, bid+coalesce((select sum(qty) from book where side='buy' and price_limit>=p),0) demand,
        ask+coalesce((select sum(qty) from book where side='sell' and price_limit<=p),0) supply
      from quotes
    )
    select p,bid,ask,least(demand,supply) into closing,npc_bid,npc_ask,volume from totals
      order by 4*least(demand,supply)-abs(demand-supply) desc,least(demand,supply) desc,
        abs(demand-supply),abs(p-ref),p limit 1;
    r.prices[g] := closing;
    -- Largest remainders include background merchants. Ties ignore arrival order.
    with eligible as (
      select merchant,side,qty from valoria_private.orders where room=r.id and day=r.market_day and good=g
        and ((side='buy' and price_limit>=closing) or (side='sell' and price_limit<=closing))
      union all select null::uuid,'buy',npc_bid where npc_bid>0
      union all select null::uuid,'sell',npc_ask where npc_ask>0
    ), totals as (
      select *,sum(qty) over(partition by side) total from eligible
    ), portions as (
      select *,qty*volume/total units,
        row_number() over(partition by side order by (qty*volume)%total desc,
          md5(concat(tie_seed,g,side,merchant))) pos from totals
    ), fills as (
      select merchant,units+case when pos<=volume-sum(units) over(partition by side)
        then 1 else 0 end filled from portions
    )
    update valoria_private.orders o set price=closing,
      filled=coalesce((select f.filled from fills f where f.merchant=o.merchant),0)
      where room=r.id and day=r.market_day and good=g;
    update valoria_private.orders set fee=valoria_private.fee(filled*price)
      where room=r.id and day=r.market_day and good=g;
    update valoria_private.traders t set
      cash=t.cash+(case when o.side='buy' then -1 else 1 end)*o.filled*o.price-o.fee,
      stock[g]=t.stock[g]+(case when o.side='buy' then 1 else -1 end)*o.filled
      from valoria_private.orders o where t.room=r.id and o.room=t.room and o.merchant=t.merchant
        and o.day=r.market_day and o.good=g;
  end loop;
  update valoria_private.traders set ready=false,
    score=case when final_day then cash+valoria_private.liquidate(stock,r.benchmark) end where room=r.id;
  update public.valoria_rooms set prices=r.prices, benchmark=r.benchmark,
    market_day=least(game_days,market_day+1),phase=case when final_day then 'results' else 'in_game' end
    where id=r.id;
end;
$$;

create or replace function public.valoria_market(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room and phase<>'lobby';
  select * into me from valoria_private.traders where room=p_room and merchant=auth.uid();
  return jsonb_build_object('day',r.market_day,'prices',r.prices,'phase',r.phase,
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),'abandoned',r.abandoned,
    'news',coalesce((select jsonb_agg(jsonb_build_object('day',n.day,'reports',n.reports,
      'event',n.event,'outlook',n.outlook) order by n.day desc) from valoria_private.news n where n.room=p_room
      and n.day<=r.market_day),'[]'::jsonb),
    'business',jsonb_build_object(
      'costs',valoria_private.costs(r.game_days),'holdings',coalesce(me.holdings,'{}'::int[]),
      'base',array[10,15,25,30],'pending',case when not r.abandoned then me.pending end,
      'value',valoria_private.asset_value(me.holdings,r.game_days),'debt',coalesce(me.arrears,0),
      'levy',valoria_private.levy(me.holdings,r.game_days),
      'log',coalesce((select jsonb_agg(to_jsonb(l)-'room'-'merchant' order by day)
        from valoria_private.business_log l where room=p_room and merchant=auth.uid()),'[]'::jsonb)),
    'stock',coalesce(me.stock,array[0,0,0,0,0,0]),'ready',coalesce(me.ready,false),
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',day,'prices',prices) order by day)
        from valoria_private.closes where room=r.id),'[]'::jsonb),
    'players',(select jsonb_agg(jsonb_build_object(
       'name',m.nickname,'mine',m.user_id=auth.uid(),'ready',coalesce(t.ready,false),
       'score',t.score,'wealth',coalesce(t.score,t.cash+valoria_private.asset_value(t.holdings,r.game_days)-t.arrears+(select sum(t.stock[i]*r.prices[i]) from generate_series(1,6) i),2000),
       'away',greatest(0,floor(extract(epoch from statement_timestamp()-p.seen))::int),
       'vote',coalesce(p.vote,false)) order by t.score desc,m.joined_at)
       from public.valoria_members m left join valoria_private.traders t on t.room=m.room_id and t.merchant=m.user_id
       left join valoria_private.presence p on p.room=m.room_id and p.merchant=m.user_id
       where m.room_id=p_room),
    'orders',coalesce((select jsonb_agg(to_jsonb(o)-'room'-'merchant' order by day desc,good)
       from valoria_private.orders o where room=p_room and merchant=auth.uid()
       and (not r.abandoned or filled is not null)),'[]'::jsonb));
end;
$$;
commit;
