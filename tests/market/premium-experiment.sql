-- TEST ONLY. Loaded exclusively by the disposable PGlite comparison.
begin;
-- Pin the rules to the first morning, including lobbies reopened on Day 1.
-- Existing editions get false. New rows default to true.
alter table valoria_private.news add column limited_premium boolean not null default false;
alter table valoria_private.news alter column limited_premium set default true;

create or replace function valoria_private.invite() returns trigger
language plpgsql set search_path='' as $$
declare
  r public.valoria_rooms%rowtype;
  g int; tier int; units int; draw float;
  revised boolean; cost numeric; budget numeric; premium numeric;
begin
  select * into strict r from public.valoria_rooms where id=new.room;
  if new.day>r.game_days-3 or random()>=.42 then return new; end if;
  draw:=random();
  tier:=case when draw<.40 then 1 when draw<.80 then 2 else 3 end;
  g:=1+floor(random()*6)::int;
  units:=2*tier+floor(random()*case when tier=3 then 4 else 3 end)::int;
  -- The independent benchmark cannot be inflated by a player's purchases.
  cost:=units::numeric*r.benchmark[g];
  budget:=5*round((cost*(array[1.42,1.58,1.80])[tier]+10)/5);
  select limited_premium into revised from valoria_private.news
    where room=new.room and day=1;
  if revised and r.game_days=30 then
    -- Preserve small margins. Limit unusually large markups, especially in
    -- long campaigns where the same merchant can win many commissions.
    premium:=greatest(300,5*round(cost*.40/5));
    budget:=least(budget,cost+premium);
  end if;
  insert into valoria_private.tenders(room,day,good,qty,due,cap)
    values(new.room,new.day,g,units,new.day+tier,budget::int);
  return new;
end;
$$;

commit;
