-- Apply once after Milestone 1. No changes to existing invites, chat or memberships.
begin;
create schema if not exists valoria_private;
revoke all on schema valoria_private from public, anon, authenticated;
alter table public.valoria_rooms drop constraint if exists valoria_rooms_code_check,
  drop constraint if exists valoria_rooms_code_key;
alter table public.valoria_rooms add constraint valoria_rooms_code_check
  check(code ~ '^([0-9]{4}|[0-9A-F]{10})$');
-- Active games restore by UUID. Only lobbies occupy invitation numbers.
create unique index if not exists valoria_lobby_code on public.valoria_rooms(code) where phase='lobby';
create table if not exists valoria_private.attempts(
  uid uuid references auth.users on delete cascade, action text,
  since timestamptz not null, n int not null, primary key(uid,action)
);
create or replace function valoria_private.allowed(kind text, maximum int)
returns boolean language plpgsql set search_path='' as $$
declare total int;
begin
  insert into valoria_private.attempts as a values(auth.uid(),kind,now(),1)
    on conflict(uid,action) do update set
      n=case when a.since<=now()-interval '1 minute' then 1 else a.n+1 end,
      since=case when a.since<=now()-interval '1 minute' then now() else a.since end
    returning n into total;
  return total<=maximum;
end;
$$;

create or replace function public.valoria_create_room(p_nickname text, p_days integer default 10)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_code text; v_start int;
begin
  if auth.uid() is null then raise exception 'Sign in as a guest first'; end if;
  p_nickname := btrim(p_nickname);
  if char_length(p_nickname) < 2 or char_length(p_nickname) > 24 or
     p_nickname !~ '^[[:alnum:]_ .''-]+$' then
    raise exception 'Nickname must be 2–24 letters, numbers, or simple punctuation';
  end if;
  if p_days not in (10,15,30) then raise exception 'Invalid match length'; end if;
  if not valoria_private.allowed('create', 5) then
    raise exception 'Please wait a minute before creating another room';
  end if;
  -- Circular scan from a random starting point. The unique index arbitrates races.
  v_start := ('x' || left(gen_random_uuid()::text, 7))::bit(28)::integer % 10000;
  for i in 0..9999 loop
    v_code := lpad(((v_start+i)%10000)::text,4,'0');
    insert into public.valoria_rooms(code,host_id,game_days)
      values(v_code,auth.uid(),p_days) on conflict do nothing returning id into v_room;
    exit when found;
  end loop;
  if v_room is null then raise exception 'All invitation codes are in use'; end if;
  insert into public.valoria_members(room_id,user_id,nickname)
  values(v_room,auth.uid(),p_nickname);
  return v_room;
end;
$$;

create or replace function public.valoria_join_room(p_code text,p_nickname text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room public.valoria_rooms%rowtype; v_existing text;
begin
  if auth.uid() is null then raise exception 'Sign in as a guest first'; end if;
  p_code := upper(btrim(p_code));
  p_nickname := btrim(p_nickname);
  if p_code is null or p_code !~ '^([0-9]{4}|[0-9A-F]{10})$' then
    raise exception 'Invalid room code';
  end if;
  if char_length(p_nickname) < 2 or char_length(p_nickname) > 24 or
     p_nickname !~ '^[[:alnum:]_ .''-]+$' then
    raise exception 'Nickname must be 2–24 letters, numbers, or simple punctuation';
  end if;
  if not valoria_private.allowed('join', 8) then
    raise exception 'Too many attempts. Try again in a minute';
  end if;
  select * into v_room from public.valoria_rooms where code=p_code and phase='lobby' for update;
  if not found then return null; -- keep failed guesses in the rate counter
  end if;
  select nickname into v_existing from public.valoria_members
    where room_id=v_room.id and user_id=auth.uid();
  if found then return v_room.id; end if; -- safe reconnection with original name
  if v_room.phase <> 'lobby' then raise exception 'This match has already started'; end if;
  if (select count(*) from public.valoria_members where room_id=v_room.id)>=4 then
    return null;
  end if;
  if exists(select 1 from public.valoria_members where room_id=v_room.id and lower(nickname)=lower(p_nickname)) then
    return null;
  end if;
  insert into public.valoria_members(room_id,user_id,nickname)
    values(v_room.id,auth.uid(),p_nickname);
  return v_room.id;
end;
$$;

-- Only shared state goes in the realtime room. Never broadcast private orders.
alter table public.valoria_rooms
  add column if not exists market_day integer not null default 1,
  add column if not exists market_revision integer not null default 0,
  add column if not exists prices integer[] not null default '{20,40,80,100,60,150}',
  add column if not exists benchmark integer[] not null default '{20,40,80,100,60,150}';

create table if not exists valoria_private.traders(
  room uuid, merchant uuid, cash int not null default 2000 check(cash>=0),
  stock int[] not null default '{0,0,0,0,0,0}' check(0<=all(stock)),
  ready boolean not null default false, score int,
  primary key(room,merchant),
  foreign key(room,merchant) references public.valoria_members(room_id,user_id) on delete cascade
);
create table if not exists valoria_private.orders(
  room uuid, merchant uuid, day int, good int check(good between 1 and 6),
  side text not null check(side in ('buy','sell')), qty int not null check(qty between 1 and 1000),
  price_limit int not null check(price_limit between 5 and 100000 and price_limit%5=0),
  filled int, price int, fee int,
  primary key(room,merchant,day,good),
  foreign key(room,merchant) references valoria_private.traders on delete cascade
);
create or replace function valoria_private.fee(value int)
returns int language sql immutable set search_path='' as $$
  select ((value+500)/1000)*5;
$$;

-- Closing value uses independent prices and diminishing depth for larger lots.
create or replace function valoria_private.liquidate(stock int[], benchmark int[])
returns int language sql immutable set search_path='' as $$
  select coalesce(sum(value),0)::int from (
    select g, 5*round(sum(greatest(5,benchmark[g]*(1-least(.42,.012+.09*i/
      (array[18,16,14,12,14,10])[g]))))/5) as value
    from generate_series(1,6) g cross join lateral generate_series(0,stock[g]-1) i group by g
  ) lots;
$$;

-- Caller holds the room lock. Clear all orders once, then settle all merchants.
create or replace function valoria_private.settle(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  base int[] := '{20,40,80,100,60,150}';
  depth int[] := '{18,16,14,12,14,10}';
  shock numeric; ref int; lo int; hi int; closing int; npc_bid int; npc_ask int; volume int;
  final_day boolean := r.market_day=r.game_days;
  tie_seed uuid := gen_random_uuid();
begin
  for g in 1..6 loop
    -- Prototype market news: one independent shift per good, shared by both paths.
    shock := (floor(random()*31)-15)/100;
    ref := greatest(5,5*round((r.prices[g]*(.94+shock)+.06*base[g])/5));
    r.benchmark[g] := greatest(5,5*round((r.benchmark[g]*(.94+shock)+.06*base[g])/5));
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
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),
    'stock',coalesce(me.stock,array[0,0,0,0,0,0]),'ready',coalesce(me.ready,false),
    'players',(select jsonb_agg(jsonb_build_object('name',m.nickname,'ready',coalesce(t.ready,false),
       'score',t.score) order by t.score desc,m.joined_at)
       from public.valoria_members m left join valoria_private.traders t on t.room=m.room_id and t.merchant=m.user_id
       where m.room_id=p_room),
    'orders',coalesce((select jsonb_agg(to_jsonb(o)-'room'-'merchant' order by day desc,good)
       from valoria_private.orders o where room=p_room and merchant=auth.uid()
       and day>=r.market_day-case when r.phase='results' then 0 else 1 end),'[]'::jsonb));
end;
$$;

-- NULL reopens an unprocessed sheet. An empty array commits a day without trading.
create or replace function public.valoria_end_day(p_room uuid,p_day int,p_orders jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype; reserved bigint;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  if r.phase<>'in_game' or p_day is distinct from r.market_day then raise exception 'This day is closed'; end if;
  insert into valoria_private.traders(room,merchant)
    select p_room,user_id from public.valoria_members where room_id=p_room on conflict do nothing;
  select * into strict me from valoria_private.traders where room=p_room and merchant=auth.uid();
  if p_orders is null then
    if not me.ready then raise exception 'Already open'; end if;
    delete from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid();
  else
    if me.ready then raise exception 'Orders already locked'; end if;
    if jsonb_typeof(p_orders)<>'array' or jsonb_array_length(p_orders)>4 then raise exception 'At most four orders'; end if;
    insert into valoria_private.orders(room,merchant,day,good,side,qty,price_limit)
      select p_room,auth.uid(),p_day,good,side,qty,price_limit from jsonb_to_recordset(p_orders)
        as x(good int,side text,qty int,price_limit int);
    select coalesce(sum(qty*price_limit+valoria_private.fee(qty*price_limit)),0)
      into reserved from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid() and side='buy';
    if reserved>me.cash then raise exception 'Insufficient cash including fees'; end if;
    if exists(select from valoria_private.orders where room=p_room and day=p_day and merchant=auth.uid()
        and side='sell' and qty>me.stock[good]) then raise exception 'Insufficient inventory'; end if;
  end if;
  update valoria_private.traders set ready=(p_orders is not null) where room=p_room and merchant=auth.uid();
  if not exists(select from valoria_private.traders where room=p_room and not ready) then
    perform valoria_private.settle(r);
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
end;
$$;
revoke all on all functions in schema valoria_private from public,anon,authenticated;
revoke all on function public.valoria_market(uuid), public.valoria_end_day(uuid,int,jsonb) from public,anon;
grant execute on function public.valoria_market(uuid), public.valoria_end_day(uuid,int,jsonb) to authenticated;
alter table valoria_private.traders enable row level security;
alter table valoria_private.orders enable row level security;
alter table valoria_private.attempts enable row level security;
-- Preserve the host's pre-trading reset without allowing a match to reopen mid-trade.
create or replace function public.valoria_end_test_match(p_room uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; v_start int;
begin
  select * into strict r from public.valoria_rooms where id=p_room for update;
  if r.host_id is distinct from auth.uid() or not public.valoria_is_member(p_room) then
    raise exception 'Only the host can return to the lobby';
  end if;
  if r.phase<>'in_game' or r.market_revision<>0 then raise exception 'Trading has already started'; end if;
  v_start := ('x' || left(gen_random_uuid()::text,7))::bit(28)::integer % 10000;
  for i in 0..9999 loop
    begin
      update public.valoria_rooms set phase='lobby',code=lpad(((v_start+i)%10000)::text,4,'0')
        where id=p_room;
      return;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'All invitation codes are in use';
end;
$$;
revoke all on function public.valoria_end_test_match(uuid) from public,anon;
grant execute on function public.valoria_end_test_match(uuid) to authenticated;
commit;
