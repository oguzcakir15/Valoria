begin;

-- The original result never changes. Leaving the last seat in an empty
-- rematch lobby deletes that room and frees the link for another invitation.
create table valoria_private.rematches (
  previous uuid primary key references public.valoria_rooms(id) on delete cascade,
  following uuid not null unique references public.valoria_rooms(id) on delete cascade,
  check (following <> previous)
);
alter table valoria_private.rematches enable row level security;
revoke all on valoria_private.rematches from public, anon, authenticated;

-- No choice = preview. A duration opens a new lobby. A target UUID joins
-- exactly the lobby the player saw, even if its numeric code gets recycled.
create function public.valoria_rematch(p_room uuid, p_days integer, p_join uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  before_game public.valoria_rooms%rowtype;
  next_game public.valoria_rooms%rowtype;
  alias_name text;
  destination uuid;
  seated boolean := false;
  stock_value integer;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  if p_days is not null and (p_join is not null or p_days not in (10,15,30)) then
    raise exception 'Choose one valid campaign length';
  end if;
  -- Serialize invitations from different players without locking for previews.
  if p_days is not null or p_join is not null then
    perform 1 from public.valoria_rooms where id=p_room for update;
  end if;
  select * into strict before_game from public.valoria_rooms where id=p_room;
  if before_game.phase <> 'results' then raise exception 'Finish this match first'; end if;
  select nickname into strict alias_name from public.valoria_members
    where room_id=p_room and user_id=auth.uid();

  select following into destination from valoria_private.rematches where previous=p_room;
  if p_days is not null and destination is null then
    destination := public.valoria_create_room(alias_name,p_days);
    insert into valoria_private.rematches values(p_room,destination);
  end if;
  if p_join is not null and p_join is distinct from destination then
    raise exception 'That invitation has expired. Refresh the rematch.';
  end if;
  if destination is not null then
    if p_join is not null then
      perform 1 from public.valoria_rooms where id=destination for update;
    end if;
    select * into next_game from public.valoria_rooms where id=destination;
    if next_game.id is not null then
      seated := public.valoria_is_member(destination);
      if p_join is not null and not seated then
        if next_game.phase <> 'lobby' then raise exception 'That rematch has already started'; end if;
        if public.valoria_join_room(next_game.code,alias_name) is distinct from destination then
          raise exception 'Room full or name already in use';
        end if;
        seated := true;
      end if;
    elsif p_join is not null then
      raise exception 'That lobby closed. Refresh the rematch.';
    end if;
  end if;

  -- Reuse the final liquidation formula without exposing the price path.
  if not before_game.abandoned then
    select valoria_private.liquidate(t.stock,before_game.benchmark) into stock_value
      from valoria_private.traders t where t.room=p_room and t.merchant=auth.uid();
  end if;
  return jsonb_build_object('liquidation',stock_value,'target',next_game.id,
    'days',next_game.game_days,'phase',next_game.phase,'seated',seated,
    'count',(select count(*) from public.valoria_members where room_id=next_game.id));
end;
$$;

revoke all on function public.valoria_rematch(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.valoria_rematch(uuid,integer,uuid) to authenticated;
commit;
