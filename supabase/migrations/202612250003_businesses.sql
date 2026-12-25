begin;
-- One pending purchase per player. Trading orders retain their four separate slots.
alter table valoria_private.traders
  add column holdings int[] not null default '{}'
    check (cardinality(holdings)<=3 and 1<=all(holdings) and 4>=all(holdings)),
  add column pending int check(pending between 1 and 4),
  add column arrears int not null default 0 check(arrears>=0);

-- Morning receipts and closing purchases share the same day's ledger entry.
create table valoria_private.business_log(
  room uuid, merchant uuid, day int, bought int, cost int not null default 0,
  income int[] not null default '{0,0,0,0}', due int not null default 0,
  paid int not null default 0, debt int not null default 0,
  primary key(room,merchant,day),
  foreign key(room,merchant) references valoria_private.traders on delete cascade
);
alter table valoria_private.business_log enable row level security;
revoke all on valoria_private.business_log from public,anon,authenticated;

-- v33 pricing factors 0.93 / 1 / 1.40 in £5 ticks.
create function valoria_private.costs(days int) returns int[]
language sql immutable set search_path='' as $$
  select case days when 10 then array[370,560,835,1115]
    when 15 then array[400,600,900,1200] when 30 then array[560,840,1260,1680] end;
$$;
create function valoria_private.asset_value(assets int[],days int) returns int
language sql immutable set search_path='' as $$
  select coalesce(5*round(.85*sum((valoria_private.costs(days))[i])/5),0)::int from unnest(assets) i;
$$;
create function valoria_private.levy(assets int[],days int) returns int
language sql immutable set search_path='' as $$
  select case when days=30 then coalesce(sum(5*round((valoria_private.costs(days))[i]*
      (.015+.0075*(cardinality(assets)-1))/5)),0)::int else 0 end from unnest(assets) i;
$$;

-- Called exactly once in the room's locked settlement transaction. Keep the original
-- share allocation and independent inventory liquidation calculation intact.
create function valoria_private.close_businesses(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  t valoria_private.traders%rowtype;
  prices int[]:=valoria_private.costs(r.game_days);
  base int[]:='{10,15,25,30}';
  after_ref int[]; shifts numeric[]; trend numeric; shock double precision;
  cost int; earned int[]; charge int; payment int; units int;
begin
  select benchmark into strict after_ref from public.valoria_rooms where id=r.id;
  select array_agg(least(.15,greatest(-.15,after_ref[i]::numeric/r.benchmark[i]-1)) order by i)
    into shifts from generate_series(1,6) i;
  for t in select * from valoria_private.traders where room=r.id and
      (pending is not null or cardinality(holdings)>0) loop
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
      charge:=case when (r.market_day+1)%5=0 then valoria_private.levy(t.holdings,r.game_days) else 0 end;
      payment:=least(t.cash,t.arrears+charge);
      t.cash:=t.cash-payment;
      t.arrears:=t.arrears+charge-payment;
      insert into valoria_private.business_log(room,merchant,day,income,due,paid,debt)
        values(r.id,t.merchant,r.market_day+1,earned,charge,payment,t.arrears);
    end if;
    update valoria_private.traders set cash=t.cash,holdings=t.holdings,arrears=t.arrears,
      score=t.score,pending=null where room=r.id and merchant=t.merchant;
  end loop;
end;
$$;
create or replace function public.valoria_submit_day(p_room uuid,p_day int,p_orders jsonb,p_business int)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype; reserved bigint;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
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
    if reserved>me.cash then raise exception 'Insufficient cash including fees'; end if;
    if exists(select from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid()
        and side='sell' and qty>me.stock[good]) then raise exception 'Insufficient inventory'; end if;
  update valoria_private.traders set ready=true,pending=p_business where room=p_room and merchant=auth.uid();
  if not exists(select from valoria_private.traders where room=p_room and not ready) then
    perform valoria_private.settle(r);
    perform valoria_private.close_businesses(r);
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
end;
$$;

-- Existing clients may finish a trading-only day.
create or replace function public.valoria_end_day(p_room uuid,p_day int,p_orders jsonb)
returns void language sql security definer set search_path='' as $$
  select public.valoria_submit_day(p_room,p_day,p_orders,null);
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

revoke all on function valoria_private.costs(int),valoria_private.asset_value(int[],int),
  valoria_private.levy(int[],int),valoria_private.close_businesses(public.valoria_rooms),
  public.valoria_submit_day(uuid,int,jsonb,int) from public,anon,authenticated;
grant execute on function public.valoria_submit_day(uuid,int,jsonb,int) to authenticated;
commit;
