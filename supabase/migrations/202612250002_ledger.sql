begin;
-- A close is recorded by the same transaction that settles the order book.
create table valoria_private.closes(
  room uuid references public.valoria_rooms on delete cascade,
  day int, prices int[] not null, primary key(room,day)
);
create table valoria_private.presence(
  room uuid, merchant uuid, seen timestamptz not null default clock_timestamp(),
  vote boolean not null default false, primary key(room,merchant),
  foreign key(room,merchant) references public.valoria_members on delete cascade
);
alter table valoria_private.closes enable row level security;
alter table valoria_private.presence enable row level security;
alter table public.valoria_rooms add column abandoned boolean not null default false;
-- Only the latest close is verifiable for games started before this update.
insert into valoria_private.closes
select id,case when phase='results' then market_day else market_day-1 end,prices
from public.valoria_rooms where phase='results' or market_day>1;
insert into valoria_private.presence(room,merchant)
select room_id,user_id from public.valoria_members join public.valoria_rooms on id=room_id
where phase='in_game';

create function valoria_private.track_match() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.phase='in_game' and old.phase='lobby' then
    insert into valoria_private.presence(room,merchant)
      select room_id,user_id from public.valoria_members where room_id=new.id
      on conflict(room,merchant) do update set seen=clock_timestamp(),vote=false;
  elsif old.phase='in_game' and new.phase='lobby' then
    delete from valoria_private.presence where room=new.id;
  elsif old.phase='in_game' and not new.abandoned and
        (new.market_day>old.market_day or new.phase='results') then
    insert into valoria_private.closes values(new.id,old.market_day,new.prices);
    update valoria_private.presence set vote=false where room=new.id and vote;
  end if;
  return new;
end;
$$;
create trigger valoria_track_match after update of phase,market_day on public.valoria_rooms
for each row execute function valoria_private.track_match();

-- Serialise presence changes, votes and settlement on the same room lock.
-- 45s permits missed heartbeats. Eligibility starts 600s after last contact.
create function public.valoria_presence(p_room uuid,p_vote boolean default null,p_day integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; t timestamptz; last_seen timestamptz;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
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

-- Preserve the order API, with irreversible confirmation and reconnect handling.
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
  if p_orders is null then raise exception 'Confirmed orders are locked'; end if;
  perform public.valoria_presence(p_room);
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
  update valoria_private.traders set ready=true where room=p_room and merchant=auth.uid();
  if not exists(select from valoria_private.traders where room=p_room and not ready) then
    perform valoria_private.settle(r);
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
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
    'stock',coalesce(me.stock,array[0,0,0,0,0,0]),'ready',coalesce(me.ready,false),
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',day,'prices',prices) order by day)
        from valoria_private.closes where room=r.id),'[]'::jsonb),
    'players',(select jsonb_agg(jsonb_build_object(
       'name',m.nickname,'mine',m.user_id=auth.uid(),'ready',coalesce(t.ready,false),
       'score',t.score,'wealth',coalesce(t.score,t.cash+(select sum(t.stock[i]*r.prices[i]) from generate_series(1,6) i),2000),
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
revoke all on function valoria_private.track_match(),public.valoria_presence(uuid,boolean,integer) from public,anon,authenticated;
grant execute on function public.valoria_presence(uuid,boolean,integer) to authenticated;
commit;
