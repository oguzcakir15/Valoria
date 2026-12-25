begin;
-- One draw per published morning. Existing days and reopened lobbies keep
-- their original edition, including an edition with no invitation.
create table valoria_private.tenders(
  room uuid, day int, good int not null check(good between 1 and 6),
  qty int not null check(qty between 2 and 9), due int not null check(due between day+1 and day+3),
  cap int not null check(cap>0 and cap%5=0),
  status text not null default 'open' check(status in ('open','unawarded','active','delivered','defaulted')),
  winner uuid, payment int, bond int, fine int not null default 0, paid int not null default 0,
  primary key(room,day), foreign key(room,day) references valoria_private.news on delete cascade,
  check((status in ('open','unawarded') and winner is null and payment is null and bond is null)
     or (status in ('active','delivered','defaulted') and winner is not null and payment is not null
        and payment between 5 and cap and bond is not null and bond>=0)),
  check(paid between 0 and fine)
);
create unique index one_active_delivery on valoria_private.tenders(room,winner) where status='active';
create table valoria_private.quotes(
  room uuid, day int, merchant uuid, amount int not null check(amount>0 and amount%5=0),
  primary key(room,day,merchant),
  foreign key(room,day) references valoria_private.tenders on delete cascade,
  foreign key(room,merchant) references valoria_private.traders on delete cascade
);
alter table valoria_private.tenders enable row level security;
alter table valoria_private.quotes enable row level security;
revoke all on valoria_private.tenders,valoria_private.quotes from public,anon,authenticated;
alter table valoria_private.traders add column crown_debt int not null default 0 check(crown_debt>=0);
alter table valoria_private.business_log add column crown_paid int not null default 0;

create function valoria_private.invite() returns trigger
language plpgsql set search_path='' as $$
declare r public.valoria_rooms%rowtype; g int; tier int; units int; draw float;
begin
  select * into strict r from public.valoria_rooms where id=new.room;
  if new.day>r.game_days-3 or random()>=.42 then return new; end if;
  draw:=random();
  tier:=case when draw<.40 then 1 when draw<.80 then 2 else 3 end;
  g:=1+floor(random()*6)::int;
  units:=2*tier+floor(random()*case when tier=3 then 4 else 3 end)::int;
  insert into valoria_private.tenders(room,day,good,qty,due,cap)
    values(new.room,new.day,g,units,new.day+tier,
      5*round((units*r.benchmark[g]*(array[1.42,1.58,1.80])[tier]+10)/5));
  return new;
end;
$$;
create trigger morning_invitation after insert on valoria_private.news
  for each row execute function valoria_private.invite();

-- Seal once, under the same lock as purchases, campaigns and trade orders.
create function valoria_private.reserve_quote(r public.valoria_rooms,t valoria_private.traders,amount int)
returns int language plpgsql set search_path='' as $$
declare
  lot valoria_private.tenders%rowtype;
  sale int; cover int; purchase int;
begin
  select * into lot from valoria_private.tenders where room=r.id and winner=t.merchant and status='active';
  if found then
    if amount is not null then raise exception 'Finish your active contract first'; end if;
    if exists(select from valoria_private.orders where room=r.id and merchant=t.merchant and day=r.market_day
      and side='sell' and good=lot.good and qty>greatest(0,t.stock[lot.good]-lot.qty)) then
      raise exception 'Stock reserved for royal delivery';
    end if;
    return 0;
  end if;
  if amount is null then return 0; end if;
  select * into lot from valoria_private.tenders where room=r.id and day=r.market_day and status='open';
  if not found then raise exception 'No royal tender today'; end if;
  if amount<5 or amount>lot.cap or amount%5<>0 then raise exception 'Quote in £5 steps up to the Crown budget'; end if;
  select coalesce(sum(qty) filter(where side='sell'),0),
         coalesce(sum(qty*price_limit) filter(where side='buy'),0)
    into sale,purchase from valoria_private.orders where room=r.id and merchant=t.merchant and day=r.market_day and good=lot.good;
  cover:=greatest(0,lot.qty-t.stock[lot.good]+sale)*5*round(r.prices[lot.good]*1.20/5);
  insert into valoria_private.quotes values(r.id,r.market_day,t.merchant,amount);
  return 5*round(amount::numeric/25)+greatest(0,cover-purchase);
end;
$$;

-- Called after all market fills and before liquidation. Deadline-day orders
-- count, but goods bought at the subsequent evening auction arrive too late.
create function valoria_private.settle_crown(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  lot valoria_private.tenders%rowtype; t valoria_private.traders%rowtype;
  best valoria_private.quotes%rowtype; held int;
begin
  for lot in select * from valoria_private.tenders where room=r.id and due=r.market_day and status='active' loop
    select * into strict t from valoria_private.traders where room=r.id and merchant=lot.winner;
    if t.stock[lot.good]>=lot.qty then
      update valoria_private.traders set cash=cash+lot.payment+lot.bond,stock[lot.good]=stock[lot.good]-lot.qty
        where room=r.id and merchant=lot.winner;
      update valoria_private.tenders set status='delivered' where room=r.id and day=lot.day;
    else
      held:=coalesce((valoria_private.costs(r.game_days))[t.pending],0);
      if exists(select from valoria_private.campaigns where room=r.id and merchant=lot.winner and day=r.market_day)
        then held:=held+15; end if;
      lot.fine:=5*round(.08*lot.payment/5);
      lot.paid:=least(t.cash-held,lot.fine);
      update valoria_private.traders set cash=cash-lot.paid,crown_debt=crown_debt+lot.fine-lot.paid
        where room=r.id and merchant=lot.winner;
      update valoria_private.tenders set status='defaulted',fine=lot.fine,paid=lot.paid where room=r.id and day=lot.day;
    end if;
  end loop;
  select * into best from valoria_private.quotes where room=r.id and day=r.market_day order by amount,random() limit 1;
  if found then
    held:=5*round(best.amount::numeric/25);
    update valoria_private.tenders set status='active',winner=best.merchant,payment=best.amount,bond=held
      where room=r.id and day=r.market_day and status='open';
    if not found then raise exception 'Tender already settled'; end if;
    update valoria_private.traders set cash=cash-held where room=r.id and merchant=best.merchant;
  else
    update valoria_private.tenders set status='unawarded' where room=r.id and day=r.market_day and status='open';
  end if;
end;
$$;

-- Only the current player can read their own quote. No counts, losing prices
-- or quotes from other merchants are returned, even after the deadline.
create function valoria_private.contracts(r public.valoria_rooms)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'day',c.day,'good',c.good,'qty',c.qty,'cap',c.cap,'due',c.due,
    'status',case when r.abandoned and c.status='active' then 'cancelled' else c.status end,
    'mine',coalesce(c.winner=auth.uid(),false),'winner',m.nickname,'payment',c.payment,
    'bond',c.bond,'fine',c.fine,'paid',case when c.winner=auth.uid() then c.paid end,'quote',q.amount)
    order by c.day desc),'[]'::jsonb)
  from valoria_private.tenders c left join public.valoria_members m on m.room_id=c.room and m.user_id=c.winner
    left join valoria_private.quotes q on q.room=c.room and q.day=c.day and q.merchant=auth.uid()
  where c.room=r.id and c.day<=r.market_day and (not r.abandoned or c.status<>'open');
$$;

create or replace function valoria_private.bid_budget(r public.valoria_rooms,bidder uuid)
returns int language sql stable set search_path='' as $$
  select greatest(0,t.cash-75-coalesce((valoria_private.costs(r.game_days))[t.pending],0)-t.arrears-t.crown_debt
    -coalesce(greatest(0,c.qty-t.stock[c.good])*5*round(r.prices[c.good]*1.20/5),0))::int
    from valoria_private.traders t left join valoria_private.tenders c
      on c.room=t.room and c.winner=t.merchant and c.status='active'
    where t.room=r.id and t.merchant=bidder;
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
  perform valoria_private.settle_crown(r);
  update valoria_private.traders set ready=false,
    score=case when final_day then cash-crown_debt+valoria_private.liquidate(stock,r.benchmark) end where room=r.id;
  update public.valoria_rooms set prices=r.prices, benchmark=r.benchmark,
    market_day=least(game_days,market_day+1),phase=case when final_day then 'results' else 'in_game' end
    where id=r.id;
end;
$$;

create or replace function valoria_private.close_businesses(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  t valoria_private.traders%rowtype;
  prices int[]:=valoria_private.costs(r.game_days);
  base int[]:='{10,15,25,30}';
  after_ref int[]; shifts numeric[]; trend numeric; shock double precision;
  cost int; earned int[]; charge int; payment int; collected int; units int;
begin
  select benchmark into strict after_ref from public.valoria_rooms where id=r.id;
  select array_agg(least(.15,greatest(-.15,after_ref[i]::numeric/r.benchmark[i]-1)) order by i)
    into shifts from generate_series(1,6) i;
  for t in select * from valoria_private.traders where room=r.id and
      (pending is not null or cardinality(holdings)>0 or crown_debt>0) loop
    if t.pending is not null then
      cost:=prices[t.pending];
      t.cash:=t.cash-cost;
      t.holdings:=array_append(t.holdings,t.pending);
      insert into valoria_private.business_log(room,merchant,day,bought,cost)
        values(r.id,t.merchant,r.market_day,t.pending,cost)
        on conflict(room,merchant,day) do update set bought=excluded.bought,cost=excluded.cost;
    end if;
    if r.market_day=r.game_days then
      -- Market settlement has already included pre-purchase cash in the score.
      t.score:=greatest(0,t.score-coalesce(prices[t.pending],0)
        +valoria_private.asset_value(t.holdings,r.game_days)-t.arrears);
    else
      -- Credit the next morning before any new orders. Duplicates share a yield draw.
      earned:='{0,0,0,0}';
      for b in 1..4 loop
        units:=cardinality(array_positions(t.holdings,b));
        if units=0 then continue; end if;
        if b<4 then trend:=shifts[b]; else select avg(x) into trend from unnest(shifts) x; end if;
        shock:=.16*sqrt(-2*ln(1-random()))*cos(2*pi()*random());
        earned[b]:=units*5*round(greatest(0,base[b]*(1+2.1*trend+shock))/5);
        t.cash:=t.cash+earned[b];
      end loop;
      collected:=least(t.cash,t.crown_debt);
      t.cash:=t.cash-collected;
      t.crown_debt:=t.crown_debt-collected;
      charge:=case when (r.market_day+1)%5=0 then valoria_private.levy(t.holdings,r.game_days) else 0 end;
      payment:=least(t.cash,t.arrears+charge);
      t.cash:=t.cash-payment;
      t.arrears:=t.arrears+charge-payment;
      insert into valoria_private.business_log(room,merchant,day,income,due,paid,debt,crown_paid)
        values(r.id,t.merchant,r.market_day+1,earned,charge,payment,t.arrears,collected);
    end if;
    update valoria_private.traders set cash=t.cash,holdings=t.holdings,arrears=t.arrears,
      score=t.score,crown_debt=t.crown_debt,pending=null where room=r.id and merchant=t.merchant;
  end loop;
end;
$$;

create or replace function public.valoria_lock_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int,p_quote int)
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
    reserved:=reserved+valoria_private.reserve_quote(r,me,p_quote);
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


-- Previous clients may still participate without a tender.
create or replace function public.valoria_plan_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int)
returns void language sql security definer set search_path='' as $$
  select public.valoria_lock_day(p_room,p_day,p_orders,p_business,p_campaign,null);
$$;

revoke all on function valoria_private.invite(),valoria_private.reserve_quote(public.valoria_rooms,valoria_private.traders,int),
 valoria_private.settle_crown(public.valoria_rooms),valoria_private.contracts(public.valoria_rooms),
 public.valoria_lock_day(uuid,int,jsonb,int,int,int) from public,anon,authenticated;
grant execute on function public.valoria_lock_day(uuid,int,jsonb,int,int,int) to authenticated;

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
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',day,'prices',prices) order by day)
        from valoria_private.closes where room=r.id),'[]'::jsonb),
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
