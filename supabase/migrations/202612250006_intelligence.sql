begin;
-- Requests are private. Only the unsigned, blended tips belong to the Gazette.
create table valoria_private.surveys(
 room uuid, merchant uuid, day int, good int not null check(good between 1 and 6),
 supply text not null check(supply in ('tight','ample','uncertain')), flagged boolean not null,
 primary key(room,merchant,day),
 foreign key(room,merchant) references valoria_private.traders on delete cascade
);
create table valoria_private.campaigns(
 room uuid, merchant uuid, day int, good int not null check(good between 1 and 6),
 outcome text check(outcome in ('published','disputed','exposed')),
 fine int not null default 0 check(fine between 0 and 25),
 primary key(room,merchant,day),
 foreign key(room,merchant) references valoria_private.traders on delete cascade
);
alter table valoria_private.surveys enable row level security;
alter table valoria_private.campaigns enable row level security;
revoke all on valoria_private.surveys,valoria_private.campaigns from public,anon,authenticated;
alter table valoria_private.news add column tips jsonb not null default '[]';

create function valoria_private.reputation(rid uuid,uid uuid) returns numeric
language sql stable set search_path='' as $$
  select greatest(.25,power(.65::numeric,count(*)::numeric))
  from valoria_private.campaigns where room=rid and merchant=uid and outcome='exposed';
$$;

create function public.valoria_investigate(p_room uuid,p_day int,p_good int)
returns void language plpgsql security definer set search_path='' as $$
declare
  r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
  signal numeric; detected boolean; prior int;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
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

-- The auction has cleared. Protect business reservations and resolve before morning income.
create function valoria_private.run_press(r public.valoria_rooms) returns void
language plpgsql set search_path='' as $$
declare
  item record; roll float; result text; penalty int;
  reach numeric[]:=array[0,0,0,0,0,0]; trends numeric[]; stories jsonb:='[]';
begin
  if r.market_day>=r.game_days then return; end if;
  select trend into strict trends from valoria_private.news where room=r.id and day=r.market_day+1;
  for item in select c.merchant,c.good,t.cash,t.pending from valoria_private.campaigns c
    join valoria_private.traders t using(room,merchant)
    where c.room=r.id and c.day=r.market_day and c.outcome is null order by c.merchant loop
    roll:=random(); penalty:=0;
    if roll<.66 then
      result:='published';
      reach[item.good]:=greatest(reach[item.good],valoria_private.reputation(r.id,item.merchant));
    elsif roll<.84 then result:='disputed';
    else
      result:='exposed';
      penalty:=least(25,item.cash-15-coalesce((valoria_private.costs(r.game_days))[item.pending],0));
    end if;
    update valoria_private.campaigns set outcome=result,fine=penalty
      where room=r.id and merchant=item.merchant and day=r.market_day;
    update valoria_private.traders set cash=cash-15-penalty where room=r.id and merchant=item.merchant;
  end loop;
  -- Ordinary shortage gossip gives paid tips cover. Merge duplicate claims by good.
  for i in 1..6 loop
    if random()<.16+.5*trends[i] then reach[i]:=1; end if;
    if reach[i]>0 then
      stories:=stories||jsonb_build_array(jsonb_build_object('good',i,'wide',
        random()<greatest(.15,least(.85,(.55+2*trends[i])*reach[i]))));
    end if;
  end loop;
  update valoria_private.news set tips=stories where room=r.id and day=r.market_day+1;
end;
$$;

create or replace function public.valoria_plan_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int)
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
    perform valoria_private.close_businesses(r);
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=p_room;
end;
$$;

create or replace function public.valoria_submit_day(p_room uuid,p_day int,p_orders jsonb,p_business int)
returns void language sql security definer set search_path='' as $$
  select public.valoria_plan_day(p_room,p_day,p_orders,p_business,null);
$$;
revoke all on function valoria_private.reputation(uuid,uuid),valoria_private.run_press(public.valoria_rooms),
 public.valoria_plan_day(uuid,int,jsonb,int,int),public.valoria_investigate(uuid,int,int) from public,anon,authenticated;
grant execute on function public.valoria_plan_day(uuid,int,jsonb,int,int),public.valoria_investigate(uuid,int,int) to authenticated;

create or replace function public.valoria_market(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room and phase<>'lobby';
  select * into me from valoria_private.traders where room=p_room and merchant=auth.uid();
  return jsonb_build_object('day',r.market_day,'prices',r.prices,'phase',r.phase,
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),'abandoned',r.abandoned,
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
