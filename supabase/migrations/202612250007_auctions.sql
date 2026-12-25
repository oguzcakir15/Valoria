begin;

-- One short, public ascending auction between a trade close and the next morning.
-- Only the room RPCs may read offers or change the clock.
create table valoria_private.auctions (
  room uuid references public.valoria_rooms on delete cascade,
  day integer check(day between 1 and 29),
  good integer not null check(good between 1 and 6),
  quantity integer not null check(quantity between 3 and 8),
  kind text not null check(kind in ('caravan','contract_supply')),
  reserve integer not null check(reserve>0 and reserve%5=0),
  quote integer not null,
  before_benchmark integer[] not null,
  deadline timestamptz not null,
  passed uuid[] not null default '{}',
  leader uuid,
  price integer not null default 0,
  bids integer not null default 0,
  closed boolean not null default false,
  primary key(room,day),
  check((leader is null and price=0 and bids=0) or
        (leader is not null and price>=reserve and price%5=0 and bids>0))
);
create unique index one_open_auction on valoria_private.auctions(room) where not closed;
create table valoria_private.offers (
  room uuid, day integer, amount integer, bidder uuid not null,
  primary key(room,day,amount),
  foreign key(room,day) references valoria_private.auctions on delete cascade
);
alter table valoria_private.auctions enable row level security;
alter table valoria_private.offers enable row level security;
revoke all on valoria_private.auctions,valoria_private.offers from public,anon,authenticated;

-- All callers hold the public room lock. r contains the pre-close benchmark.
create function valoria_private.open_lot(r public.valoria_rooms)
returns boolean language plpgsql set search_path='' as $$
declare
  after_close public.valoria_rooms%rowtype;
  g int; qty int; factor numeric; minimum int;
begin
  if r.market_day>=r.game_days or random()>=.20 then return false; end if;
  select * into strict after_close from public.valoria_rooms where id=r.id;
  g:=1+floor(random()*6)::int;
  qty:=3+floor(random()*6)::int;
  factor:=(array[.63,.75,.90,1.03,1.15,1.32])[1+floor(random()*6)::int];
  minimum:=5*round(qty*greatest(after_close.prices[g]*factor,after_close.benchmark[g]*.8)/5);
  insert into valoria_private.auctions(room,day,good,quantity,kind,reserve,quote,before_benchmark,deadline)
    values(r.id,r.market_day,g,qty,case when random()<.35 then 'contract_supply' else 'caravan' end,
      minimum,after_close.prices[g],r.benchmark,clock_timestamp()+interval '30 seconds');
  return true;
end;
$$;

create function valoria_private.bid_budget(r public.valoria_rooms, bidder uuid)
returns int language sql stable set search_path='' as $$
  select greatest(0,cash-75-coalesce((valoria_private.costs(r.game_days))[pending],0)-arrears)
    from valoria_private.traders where room=r.id and merchant=bidder;
$$;

-- Finish exactly once, including when everyone disconnected and a client returns.
create function valoria_private.finish_lot(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare lot valoria_private.auctions%rowtype;
begin
  update valoria_private.auctions set closed=true where room=r.id and not closed
    returning * into lot;
  if not found then return; end if;
  if lot.leader is not null then
    update valoria_private.traders set cash=cash-lot.price,stock[lot.good]=stock[lot.good]+lot.quantity
      where room=r.id and merchant=lot.leader and valoria_private.bid_budget(r,lot.leader)>=lot.price;
    if not found then raise exception 'Cannot settle the winning bid'; end if;
  end if;
  -- The exchange already advanced market_day. Resume the pending business close
  -- with the original benchmark so yields, purchases and maintenance post once.
  r.market_day:=lot.day;
  r.benchmark:=lot.before_benchmark;
  perform valoria_private.close_businesses(r);
  update public.valoria_rooms set market_revision=market_revision+1 where id=r.id;
end;
$$;

create function valoria_private.check_trading(rid uuid)
returns void language plpgsql set search_path='' as $$
begin
  if exists(select from valoria_private.auctions where room=rid and not closed) then
    raise exception 'An auction is in progress. Refresh to join it.';
  end if;
end;
$$;

-- A pass is final for this lot. Offers are absolute, so a stale button can
-- never accidentally authorise the next, higher price.
create function public.valoria_auction(p_room uuid,p_day int,p_action text,p_amount int)
returns void language plpgsql security definer set search_path='' as $$
declare
  r public.valoria_rooms%rowtype; lot valoria_private.auctions%rowtype;
  who uuid:=auth.uid(); t timestamptz;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  select * into lot from valoria_private.auctions where room=p_room and day=p_day and not closed;
  if not found or r.phase<>'in_game' or r.market_day<>p_day+1 then raise exception 'This auction is closed'; end if;
  t:=clock_timestamp();
  if t>=lot.deadline then perform valoria_private.finish_lot(r); return; end if;
  if who=lot.leader then raise exception 'You are already leading'; end if;
  if who=any(lot.passed) then raise exception 'You already passed'; end if;
  if p_action='pass' and p_amount is null then
    lot.passed:=array_append(lot.passed,who);
  elsif p_action='bid' then
    if p_amount is null or p_amount%5<>0 or p_amount<greatest(lot.reserve,lot.price+5) then
      raise exception 'Offer changed. Check the minimum and bid in £5 steps.';
    end if;
    if p_amount>valoria_private.bid_budget(r,who) then raise exception 'Bid exceeds available cash'; end if;
    insert into valoria_private.offers values(p_room,p_day,p_amount,who);
    lot.price:=p_amount; lot.leader:=who; lot.bids:=lot.bids+1;
    lot.deadline:=greatest(lot.deadline,t+interval '8 seconds');
  else raise exception 'Unknown auction action'; end if;
  update valoria_private.auctions set passed=lot.passed,leader=lot.leader,price=lot.price,
    bids=lot.bids,deadline=lot.deadline where room=p_room and day=p_day;
  if not exists(select from public.valoria_members where room_id=p_room and
      user_id is distinct from lot.leader and not(user_id=any(lot.passed))) then
    perform valoria_private.finish_lot(r);
  else
    update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
  end if;
end;
$$;

revoke all on function valoria_private.open_lot(public.valoria_rooms),
  valoria_private.bid_budget(public.valoria_rooms,uuid),valoria_private.finish_lot(public.valoria_rooms),
  valoria_private.check_trading(uuid),public.valoria_auction(uuid,int,text,int) from public,anon,authenticated;
grant execute on function public.valoria_auction(uuid,int,text,int) to authenticated;

create or replace function public.valoria_presence(p_room uuid,p_vote boolean default null,p_day integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; t timestamptz; last_seen timestamptz;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  if p_vote is not null then perform valoria_private.check_trading(p_room); end if;
  if r.phase<>'in_game' then return; end if;
  t:=clock_timestamp();
  select seen into strict last_seen from valoria_private.presence where room=p_room and merchant=auth.uid();
  if last_seen<=t-interval '45 seconds' then
    update valoria_private.presence set vote=false where room=p_room and vote;
  end if;
  update valoria_private.presence set seen=t where room=p_room and merchant=auth.uid();
  if p_vote is null then return; end if;
  if p_day is distinct from r.market_day then raise exception 'The day changed. Refresh the market.'; end if;
  if p_vote and (not exists(select from valoria_private.presence where room=p_room and seen<=t-interval '10 minutes')
     or exists(select from valoria_private.presence where room=p_room and seen<=t-interval '45 seconds' and seen>t-interval '10 minutes')) then
    raise exception 'Someone returned or is still in their grace period';
  end if;
  update valoria_private.presence set vote=p_vote where room=p_room and merchant=auth.uid();
  if p_vote and not exists(select from valoria_private.presence
      where room=p_room and seen>t-interval '45 seconds' and not vote) then
    update public.valoria_rooms set phase='results',abandoned=true,market_revision=market_revision+1 where id=p_room;
    update valoria_private.traders set ready=false where room=p_room;
  else
    update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
  end if;
end;
$$;

create or replace function public.valoria_investigate(p_room uuid,p_day int,p_good int)
returns void language plpgsql security definer set search_path='' as $$
declare
  r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
  signal numeric; detected boolean; prior int;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  perform valoria_private.check_trading(p_room);
  if r.phase<>'in_game' or p_day is distinct from r.market_day then raise exception 'This day is closed'; end if;
  if p_good is null or p_good not between 1 and 6 then raise exception 'Unknown commodity'; end if;
  insert into valoria_private.traders(room,merchant) values(p_room,auth.uid()) on conflict do nothing;
  select * into strict me from valoria_private.traders where room=p_room and merchant=auth.uid();
  if me.ready then raise exception 'Orders already locked'; end if;
  select good into prior from valoria_private.surveys where room=p_room and merchant=auth.uid() and day=p_day;
  if prior=p_good then return; end if; -- Retries never charge or draw twice.
  if exists(select from valoria_private.surveys where room=p_room and merchant=auth.uid() and day>p_day-4)
    then raise exception 'Wait four days between investigations'; end if;
  if me.cash<15 then raise exception 'Insufficient cash for investigation'; end if;
  select .35*trend[p_good]+.05*sqrt(-2*ln(1-random()))*cos(2*pi()*random())
    into signal from valoria_private.news where room=p_room and day=p_day;
  if signal is null then raise exception 'No current edition'; end if;
  detected:=exists(select from valoria_private.campaigns where room=p_room and day=p_day-1
    and good=p_good and outcome='published' and merchant<>auth.uid()) and random()<.78;
  insert into valoria_private.surveys values(p_room,auth.uid(),p_day,p_good,
    case when signal>.035 then 'tight' when signal<-.035 then 'ample' else 'uncertain' end,detected);
  update valoria_private.traders set cash=cash-15 where room=p_room and merchant=auth.uid();
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
end;
$$;

create or replace function public.valoria_plan_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype; reserved bigint;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  perform valoria_private.check_trading(p_room);
  if r.phase<>'in_game' or p_day is distinct from r.market_day then raise exception 'This day is closed'; end if;
  insert into valoria_private.traders(room,merchant)
    select p_room,user_id from public.valoria_members where room_id=p_room on conflict do nothing;
  select * into strict me from valoria_private.traders where room=p_room and merchant=auth.uid();
  if p_orders is null then raise exception 'Confirmed orders are locked'; end if;
  perform public.valoria_presence(p_room);
    if me.ready then raise exception 'Orders already locked'; end if;
    if jsonb_typeof(p_orders)<>'array' or jsonb_array_length(p_orders)>4 then raise exception 'At most four orders'; end if;
    insert into valoria_private.orders(room,merchant,day,good,side,qty,price_limit)
      select p_room,auth.uid(),p_day,good,side,qty,price_limit from jsonb_to_recordset(p_orders)
        as x(good int,side text,qty int,price_limit int);
    select coalesce(sum(qty*price_limit+valoria_private.fee(qty*price_limit)),0)
      into reserved from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid() and side='buy';
    if p_business is not null then
      if p_business not between 1 and 4 then raise exception 'Invalid business'; end if;
      if cardinality(me.holdings)>=3 then raise exception 'You already own three businesses'; end if;
      reserved:=reserved+(valoria_private.costs(r.game_days))[p_business];
    end if;
    if p_campaign is not null then
      if p_campaign not between 1 and 6 then raise exception 'Unknown commodity'; end if;
      if p_day>r.game_days-2 then raise exception 'No campaigns in the last two days'; end if;
      if exists(select from valoria_private.campaigns where room=p_room and merchant=auth.uid() and day>p_day-5)
        then raise exception 'Wait five days between campaigns'; end if;
      insert into valoria_private.campaigns(room,merchant,day,good) values(p_room,auth.uid(),p_day,p_campaign);
      reserved:=reserved+15;
    end if;
    if reserved>me.cash then raise exception 'Insufficient cash including fees'; end if;
    if exists(select from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid()
        and side='sell' and qty>me.stock[good]) then raise exception 'Insufficient inventory'; end if;
  update valoria_private.traders set ready=true,pending=p_business where room=p_room and merchant=auth.uid();
  if not exists(select from valoria_private.traders where room=p_room and not ready) then
    perform valoria_private.settle(r);
    perform valoria_private.run_press(r);
    if not valoria_private.open_lot(r) then perform valoria_private.close_businesses(r); end if;
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
end;
$$;

create or replace function public.valoria_market(p_room uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare lot valoria_private.auctions%rowtype; r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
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
  select * into me from valoria_private.traders where room=p_room and merchant=auth.uid();
  return jsonb_build_object('day',r.market_day,'prices',r.prices,'phase',r.phase,
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),'abandoned',r.abandoned,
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
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',day,'prices',prices) order by day)
        from valoria_private.closes where room=r.id),'[]'::jsonb),
    'players',(select jsonb_agg(jsonb_build_object(
       'name',m.nickname,'mine',m.user_id=auth.uid(),'ready',coalesce(t.ready,false),
       'score',t.score,'wealth',coalesce(t.score,t.cash+
         case when r.phase='in_game' and t.merchant<>auth.uid() and exists(
           select from valoria_private.surveys where room=p_room and merchant=t.merchant and day=r.market_day)
         then 15 else 0 end+valoria_private.asset_value(t.holdings,r.game_days)-t.arrears+(select sum(t.stock[i]*r.prices[i]) from generate_series(1,6) i),2000),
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
