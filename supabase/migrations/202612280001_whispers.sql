begin;
-- A story changes the wording only. Fees, cooldowns and daily settlement are shared.
alter table valoria_private.campaigns add column if not exists story int check(story between 1 and 8);

create or replace function public.valoria_lock_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int,p_quote int,p_story int)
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
    if p_story is not null and (p_campaign is null or p_story not between 1 and 8)
      then raise exception 'Invalid rumour template'; end if;
    if p_campaign is not null then
      if p_campaign not between 1 and 6 then raise exception 'Unknown commodity'; end if;
      if p_day>r.game_days-2 then raise exception 'No campaigns in the last two days'; end if;
      if exists(select from valoria_private.campaigns where room=p_room and merchant=auth.uid() and day>p_day-5)
        then raise exception 'Wait five days between campaigns'; end if;
      insert into valoria_private.campaigns(room,merchant,day,good,story) values(p_room,auth.uid(),p_day,p_campaign,p_story);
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

revoke all on function public.valoria_lock_day(uuid,int,jsonb,int,int,int,int) from public,anon,authenticated;
grant execute on function public.valoria_lock_day(uuid,int,jsonb,int,int,int,int) to authenticated;

-- Keep existing clients and valoria_plan_day on the same validation path.
create or replace function public.valoria_lock_day(p_room uuid,p_day int,p_orders jsonb,p_business int,p_campaign int,p_quote int)
returns void language sql security invoker set search_path='' as $$
  select public.valoria_lock_day(p_room,p_day,p_orders,p_business,p_campaign,p_quote,null);
$$;

create or replace function valoria_private.run_press(r public.valoria_rooms) returns void
language plpgsql set search_path='' as $$
declare
  variants int[]:=array[null,null,null,null,null,null]::int[];
  item record; roll float; result text; penalty int;
  reach numeric[]:=array[0,0,0,0,0,0]; trends numeric[]; stories jsonb:='[]';
begin
  if r.market_day>=r.game_days then return; end if;
  select trend into strict trends from valoria_private.news where room=r.id and day=r.market_day+1;
  for item in select c.merchant,c.good,c.story,t.cash,t.pending from valoria_private.campaigns c
    join valoria_private.traders t using(room,merchant)
    where c.room=r.id and c.day=r.market_day and c.outcome is null order by c.merchant loop
    roll:=random(); penalty:=0;
    if roll<.66 then
      result:='published';
      -- Keep one headline per good, even if several players paid for the same topic.
      if item.story is not null and (variants[item.good] is null or
          valoria_private.reputation(r.id,item.merchant)>reach[item.good]) then
        variants[item.good]:=item.story;
      end if;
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
      stories:=stories||jsonb_build_array(jsonb_build_object('good',i,
        -- Give organic gossip the same possible wording as paid stories.
        'story',coalesce(variants[i],1+floor(random()*8)::int),'wide',
        random()<greatest(.15,least(.85,(.55+2*trends[i])*reach[i]))));
    end if;
  end loop;
  update valoria_private.news set tips=stories where room=r.id and day=r.market_day+1;
end;
$$;
revoke all on function valoria_private.run_press(public.valoria_rooms) from public,anon,authenticated;
commit;
