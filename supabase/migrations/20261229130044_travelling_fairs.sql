begin;
set local lock_timeout='3s';

-- Only the announcement is public to the room. Old editions remain untouched.
alter table valoria_private.news
  add column if not exists fair_route int[] check (fair_route is null or (cardinality(fair_route)=6 and day=1)),
  add column if not exists fair_notice jsonb,
  add column if not exists ordinary_index int[] check (cardinality(ordinary_index)=6);

create or replace function valoria_private.publish_news(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  prior valoria_private.news%rowtype;
  trends numeric[]:='{}'; stories jsonb:='[]'; t numeric;
  capacity int[]; ordinary int[];
  route int[]; notice jsonb; fair_day int; slot int; incoming int; outgoing int;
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
    -- Set before orders. No player quotes or orders enter the production index.
    -- Yesterday's disruption affects only the corresponding good.
    if capacity is not null then
      capacity[i]:=greatest(70,least(130,round(100
        +.45*(coalesce(prior.ordinary_index[i],prior.supplier_index[i],100)-100) -120*t
        -case when abs(prior.event)=i then 12*sign(prior.event::numeric) else 0 end)));
    end if;
    stories:=stories||jsonb_build_array(jsonb_build_array(
      valoria_private.dispatch(t,false,r.prices[i]),valoria_private.dispatch(t,true,r.prices[i])));
  end loop;
  -- Draw once in a fresh room. A missing Day 1 route keeps the original
  -- rules even if the old match has locked some, but not all, orders.
  if r.market_day=1 then
    route:=array(select g from generate_series(1,6) g order by random(),g);
  elsif r.market_day%5 in (1,2) then
    select fair_route into route from valoria_private.news where room=r.id and day=1;
  end if;

  if route is not null then
    slot:=1+(r.market_day-1)/5;
    fair_day:=2+(slot-1)*5;
    -- Every good visits once per three fairs. On the return journey
    -- the roles swap and each good travels with a different partner.
    incoming:=route[(array[1,3,5,2,4,6])[slot]];
    outgoing:=route[(array[2,4,6,5,1,3])[slot]];
    notice:=jsonb_build_object('day',fair_day,'ample',incoming,'tight',outgoing);
    if r.market_day=fair_day then
      -- Keep the ordinary supply path for tomorrow. Only today's
      -- background offers change. Trends and benchmarks stay independent.
      ordinary:=capacity;
      capacity[incoming]:=130;
      capacity[outgoing]:=70;
    end if;
  end if;

  insert into valoria_private.news(room,day,trend,reports,weather,outlook,supplier_index,
      fair_route,fair_notice,ordinary_index)
    values(r.id,r.market_day,trends,stories,climate,
      case when estimate>.035 then 'poor' when estimate<-.035 then 'good' else 'mixed' end,capacity,
      case when r.market_day=1 then route end,notice,ordinary);
end;
$$;
revoke all on function valoria_private.publish_news(public.valoria_rooms) from public,anon,authenticated;

-- Keep the membership check, timed events and private ledger unchanged.
-- Append the fair to its preview and live editions, never the whole itinerary.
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
    'guild',case when not r.abandoned and exists(
      select from valoria_private.news where room=p_room and day=1 and guild_enabled)
      then jsonb_build_object('bonus',coalesce(me.guild_bonus,0),'cap',20*r.game_days) end,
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
      'event',n.event,'outlook',n.outlook)
      || case when n.fair_notice is null then '{}'::jsonb else jsonb_build_object('fair',n.fair_notice) end
      order by n.day desc) from valoria_private.news n where n.room=p_room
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
revoke all on function public.valoria_market(uuid) from public,anon;
grant execute on function public.valoria_market(uuid) to authenticated;
commit;
