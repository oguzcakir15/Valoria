begin;
-- One private production index per commodity. 100 is the original supply.
-- Existing editions keep NULL so even a partially locked Day 1 stays unchanged.
alter table valoria_private.news add column supplier_index int[]
  check (cardinality(supplier_index)=6 and 70<=all(supplier_index) and 130>=all(supplier_index));

create or replace function valoria_private.publish_news(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  prior valoria_private.news%rowtype;
  trends numeric[]:='{}'; stories jsonb:='[]'; t numeric;
  capacity int[];
  climate numeric; estimate numeric; innovation numeric;
begin
  select * into prior from valoria_private.news where room=r.id and day=r.market_day-1;
  -- A missing index on an earlier edition identifies a legacy campaign.
  -- Keep its original fixed supply for every remaining turn.
  if r.market_day=1 or prior.supplier_index is not null then
    capacity:='{}';
  end if;
  -- Positive weather pressure means worse growing conditions, pushing wheat up.
  climate:=round(least(.13,greatest(-.13,.70*coalesce(prior.weather,0)
           +.045*sqrt(-2*ln(1-random()))*cos(2*pi()*random())))::numeric,5);
  estimate:=climate+.035*sqrt(-2*ln(1-random()))*cos(2*pi()*random());
  for i in 1..6 loop
    innovation:=(random()-.5)*.16;
    if i=1 then innovation:=.8*innovation+.25*climate; end if;
    t:=round(least(.15,greatest(-.15,.65*coalesce(prior.trend[i],0)+innovation)),4);
    trends:=array_append(trends,t);
    -- Set before orders. No player quotes, orders or extra random draws.
    -- Yesterday's disruption affects only the corresponding good.
    if capacity is not null then
      capacity[i]:=greatest(70,least(130,round(100
        +.45*(coalesce(prior.supplier_index[i],100)-100) -120*t
        -case when abs(prior.event)=i then 12*sign(prior.event::numeric) else 0 end)));
    end if;
    stories:=stories||jsonb_build_array(jsonb_build_array(
      valoria_private.dispatch(t,false,r.prices[i]),valoria_private.dispatch(t,true,r.prices[i])));
  end loop;
  insert into valoria_private.news(room,day,trend,reports,weather,outlook,supplier_index)
    values(r.id,r.market_day,trends,stories,climate,
      case when estimate>.035 then 'poor' when estimate<-.035 then 'good' else 'mixed' end,capacity);
end;
$$;

create or replace function valoria_private.settle(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  base int[] := '{20,40,80,100,60,150}';
  depth int[] := '{18,16,14,12,14,10}';
  shock numeric; ref int; lo int; hi int; closing int; npc_bid int; npc_ask int; volume int;
  matched int[] := '{}';
  final_day boolean := r.market_day=r.game_days;
  capacity int[];
  trends numeric[]; surprise int;
  residual numeric; independent_residual numeric;
  raw_quote numeric; raw_benchmark numeric;
  tie_seed uuid := gen_random_uuid();
begin
  select trend,supplier_index into trends,capacity from valoria_private.news where room=r.id and day=r.market_day;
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
        greatest(0,round(depth[g]*coalesce(capacity[g],100)/100.0*(.85+.70*(p-ref)/greatest(5,ref*.18))))::int ask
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
    matched[g] := volume;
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
  perform valoria_private.settle_crown(r);
  update valoria_private.traders set ready=false,
    score=case when final_day then cash-crown_debt+valoria_private.liquidate(stock,r.benchmark) end where room=r.id;
  update public.valoria_rooms set prices=r.prices, benchmark=r.benchmark,
    market_day=least(game_days,market_day+1),phase=case when final_day then 'results' else 'in_game' end
    where id=r.id;
  -- The synchronous track_match trigger has now inserted this close,
  -- including the final day when market_day does not advance.
  update valoria_private.closes set matched_units=matched
    where room=r.id and day=r.market_day;
end;
$$;

create or replace function public.valoria_market(p_room uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare hunt valoria_private.hunts%rowtype; player valoria_private.hunters%rowtype;
  lot valoria_private.auctions%rowtype; r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room and phase<>'lobby' for update;
  select * into lot from valoria_private.auctions where room=p_room and not closed;
  if found then
    if clock_timestamp()>=lot.deadline then
      perform valoria_private.finish_lot(r);
      select * into strict r from public.valoria_rooms where id=p_room;
    else
      -- No next-day forecasts, drafts or other players' budgets during bidding.
      return jsonb_build_object('day',lot.day,'revision',r.market_revision,'phase','auction',
        'auction',jsonb_build_object('day',lot.day,'kind',lot.kind,'good',lot.good,
          'quantity',lot.quantity,'quote',lot.quote,'reserve',lot.reserve,'price',lot.price,
          'bids',lot.bids,'budget',valoria_private.bid_budget(r,auth.uid()),
          'remaining',greatest(0,round(1000*extract(epoch from lot.deadline-clock_timestamp()))),
          'players',(select jsonb_agg(jsonb_build_object('name',nickname,
            'mine',user_id=auth.uid(),'leading',user_id is not distinct from lot.leader,
            'passed',user_id=any(lot.passed)) order by joined_at)
            from public.valoria_members where room_id=p_room),
          'offers',coalesce((select jsonb_agg(jsonb_build_object('name',nickname,'amount',amount)
            order by amount desc) from (select bidder,amount from valoria_private.offers
            where room=p_room and day=lot.day order by amount desc limit 8) recent
            join public.valoria_members on user_id=bidder and room_id=p_room),'[]'::jsonb)));
    end if;
  end if;
  select * into hunt from valoria_private.hunts where room=p_room;
  if found and not hunt.closed then
    if clock_timestamp()>=hunt.deadline then
      perform valoria_private.finish_hunt(p_room);
      select * into strict r from public.valoria_rooms where id=p_room;
    else
      select * into strict player from valoria_private.hunters where room=p_room and merchant=auth.uid();
      return jsonb_build_object('day',hunt.day,'phase','hunt','revision',r.market_revision,
        'hunt',jsonb_build_object('day',hunt.day,'prize',hunt.prize,'name',
          (select nickname from public.valoria_members where room_id=p_room and user_id=auth.uid()),
          'remaining',greatest(0,round(1000*extract(epoch from hunt.deadline-clock_timestamp()))),
          'turn',player.turn,'stage',player.stage,'mistakes',player.mistakes,'wrong',player.wrong,
          'searches',player.searches,'status',player.status,'eligible',player.eligible,
          'clues',hunt.clues[1:player.stage-1],
          'puzzle',case when player.stage<=3 and player.status='playing'
            then (hunt.puzzles->(player.stage-1))-'answer' end));
    end if;
  end if;
  select * into me from valoria_private.traders where room=p_room and merchant=auth.uid();
  return jsonb_build_object('day',r.market_day,'prices',r.prices,'phase',r.phase,
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),'abandoned',r.abandoned,
    'treasure',(select jsonb_build_object('day',h.day,'site',h.site,'prize',h.prize,
        'award',p.award,'status',p.status,'mistakes',p.mistakes,'eligible',p.eligible,
        'misses',cardinality(p.searches)-case when p.status='found' then 1 else 0 end,
        'winners',coalesce((select jsonb_agg(m.nickname order by m.joined_at)
          from valoria_private.hunters w join public.valoria_members m
            on m.room_id=w.room and m.user_id=w.merchant
          where w.room=p_room and w.award>0),'[]'::jsonb))
      from valoria_private.hunts h join valoria_private.hunters p using(room)
      where h.room=p_room and p.merchant=auth.uid() and h.closed),
    'contracts',valoria_private.contracts(r),'crownDebt',coalesce(me.crown_debt,0),
    'auctions',coalesce((select jsonb_agg(jsonb_build_object('day',a.day,'good',a.good,
      'quantity',a.quantity,'kind',a.kind,'reserve',a.reserve,'quote',a.quote,'price',a.price,
      'bids',a.bids,'winner',m.nickname,'mine',coalesce(a.leader=auth.uid(),false)) order by a.day desc)
      from valoria_private.auctions a left join public.valoria_members m on m.room_id=a.room and m.user_id=a.leader
      where a.room=p_room and a.closed),'[]'::jsonb),
    'news',coalesce((select jsonb_agg(jsonb_build_object('day',n.day,'reports',n.reports,
      'event',n.event,'outlook',n.outlook) order by n.day desc) from valoria_private.news n where n.room=p_room
      and n.day<=r.market_day),'[]'::jsonb),
    'intel',jsonb_build_object(
      'reputation',round(100*valoria_private.reputation(p_room,auth.uid())),
      'surveys',coalesce((select jsonb_agg(to_jsonb(x)-'room'-'merchant' order by day desc)
        from valoria_private.surveys x where room=p_room and merchant=auth.uid()),'[]'::jsonb),
      'campaigns',coalesce((select jsonb_agg(to_jsonb(x)-'room'-'merchant' order by day desc)
        from valoria_private.campaigns x where room=p_room and merchant=auth.uid()
        and (not r.abandoned or outcome is not null)),'[]'::jsonb),
      'tips',coalesce((select jsonb_agg(jsonb_build_object('day',day,'stories',tips) order by day desc)
        from valoria_private.news where room=p_room and day<=r.market_day and tips<>'[]'::jsonb),'[]'::jsonb)),
    'business',jsonb_build_object(
      'costs',valoria_private.costs(r.game_days),'holdings',coalesce(me.holdings,'{}'::int[]),
      'base',array[10,15,25,30],'pending',case when not r.abandoned then me.pending end,
      'value',valoria_private.asset_value(me.holdings,r.game_days),'debt',coalesce(me.arrears,0),
      'levy',valoria_private.levy(me.holdings,r.game_days),
      'log',coalesce((select jsonb_agg(to_jsonb(l)-'room'-'merchant' order by day)
        from valoria_private.business_log l where room=p_room and merchant=auth.uid()),'[]'::jsonb)),
    'stock',coalesce(me.stock,array[0,0,0,0,0,0]),'ready',coalesce(me.ready,false),
    'history',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'day',c.day,'prices',c.prices,'volume',c.matched_units,
        -- Publish broad conditions only after this day actually settled.
        'supply',case when n.supplier_index is not null then array(
          select case when v<=90 then 'tight' when v>=110 then 'ample' else 'normal' end
          from unnest(n.supplier_index) with ordinality as levels(v,pos) order by pos
        ) end)) order by c.day)
        from valoria_private.closes c left join valoria_private.news n using(room,day)
        where c.room=r.id),'[]'::jsonb),
    'players',(select jsonb_agg(jsonb_build_object(
       'name',m.nickname,'mine',m.user_id=auth.uid(),'ready',coalesce(t.ready,false),
       'score',t.score,'wealth',coalesce(t.score,t.cash+
         case when r.phase='in_game' and t.merchant<>auth.uid() and exists(
           select from valoria_private.surveys where room=p_room and merchant=t.merchant and day=r.market_day)
         then 15 else 0 end+coalesce((select bond from valoria_private.tenders where room=r.id and winner=t.merchant and status='active'),0)
         +valoria_private.asset_value(t.holdings,r.game_days)-t.arrears-t.crown_debt+(select sum(t.stock[i]*r.prices[i]) from generate_series(1,6) i),2000),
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
