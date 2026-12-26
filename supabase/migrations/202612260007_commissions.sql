begin;

-- A room keeps the schedule from its first edition, even across lobby restarts.
alter table valoria_private.news add column revised_commissions boolean not null default false;
alter table valoria_private.news alter column revised_commissions set default true;

create or replace function valoria_private.invite() returns trigger
language plpgsql set search_path='' as $$
declare
  r public.valoria_rooms%rowtype;
  g int; tier int; units int; draw float;
  rates numeric[]:=array[1.42,1.58,1.80];
begin
  select * into strict r from public.valoria_rooms where id=new.room;
  if new.day>r.game_days-3 or random()>=.42 then return new; end if;
  draw:=random();
  tier:=case when draw<.40 then 1 when draw<.80 then 2 else 3 end;
  g:=1+floor(random()*6)::int;
  units:=2*tier+floor(random()*case when tier=3 then 4 else 3 end)::int;
  if r.game_days=30 and exists(select from valoria_private.news
      where room=new.room and day=1 and revised_commissions) then
    rates:=array[1.42,1.52,1.60];
  end if;
  insert into valoria_private.tenders(room,day,good,qty,due,cap)
    values(new.room,new.day,g,units,new.day+tier,
      5*round((units*r.benchmark[g]*rates[tier]+10)/5));
  return new;
end;
$$;
revoke all on function valoria_private.invite() from public,anon,authenticated;

commit;
