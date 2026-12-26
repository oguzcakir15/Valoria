begin;
-- One event per match. The map key and the solutions never reach clients
-- during play. Only the merchant's own progress can be read through the RPC.
create table valoria_private.hunts (
  room uuid primary key references public.valoria_rooms on delete cascade,
  day int not null check(day in (5,8,15)), prize int not null check(prize>0 and prize%60=0),
  deadline timestamptz not null, site int not null check(site between 1 and 8),
  puzzles jsonb not null check(jsonb_array_length(puzzles)=3),
  clues text[] not null check(cardinality(clues)=3), closed boolean not null default false
);
create table valoria_private.hunters (
  room uuid references valoria_private.hunts on delete cascade,
  merchant uuid, primary key(room,merchant),
  foreign key(room,merchant) references valoria_private.traders on delete cascade,
  turn int not null default 0, stage int not null default 1 check(stage between 1 and 4),
  wrong int[] not null default '{}', mistakes int not null default 0 check(mistakes between 0 and 9),
  searches int[] not null default '{}' check(cardinality(searches)<=3),
  eligible boolean not null default true,
  status text not null default 'playing' check(status in ('playing','found','missed','left','expired')),
  award int not null default 0 check(award>=0)
);
alter table valoria_private.hunts enable row level security;
alter table valoria_private.hunters enable row level security;
revoke all on valoria_private.hunts,valoria_private.hunters from public,anon,authenticated;

-- Take the first entry as the solution, then shuffle once for the room.
create function valoria_private.question(prompt text,items text[])
returns jsonb language sql volatile set search_path='' as $$
  select jsonb_build_object('prompt',prompt,'options',choices,'answer',array_position(choices,items[1]))
  from (select array_agg(item order by random()) choices from unnest(items) item) x;
$$;

create function valoria_private.hunt_puzzles()
returns jsonb language plpgsql set search_path='' as $$
declare
  riddle jsonb; sums jsonb; logic jsonb; coins int:=3+floor(random()*6)::int;
  carts int:=3+floor(random()*5)::int; toll int:=2+floor(random()*5)::int;
  answer int; prompt text; names text[]; labels text[];
begin
  select valoria_private.question(q,options) into riddle from (values
    ('I have a face and hands, but no arms. I tell the whole town when to wake.',array['Clock','Bell','Rooster','Sun','Guard','Crown']),
    ('I run without legs, have a bed but never sleep, and a mouth that cannot speak.',array['River','Road','Wind','Horse','Mill','Cave']),
    ('I carry many teeth yet never bite. Draw me through a tangled mane.',array['Comb','Saw','Rake','Crown','Brush','Reins']),
    ('Cut me from a tree, give me a black heart, and I leave a trail of words.',array['Pencil','Quill','Scroll','Inkpot','Stamp','Seal']),
    ('I grow shorter while I work. Feed me a spark and I will light your way.',array['Candle','Lantern','Mirror','Flint','Oil','Star']),
    ('I show roads without dust, rivers without water and towns without people.',array['Map','Compass','Ledger','Signpost','Telescope','Mirror']),
    ('My eye cannot see. Pull a thread through it and I can mend a torn sail.',array['Needle','Anchor','Hook','Loom','Knot','Spindle']),
    ('I belong to you, yet others say me more often than you do.',array['Your name','Your oath','Your secret','Your debt','Your story','Your prayer'])
  ) as riddles(q,options) order by random() limit 1;
  case floor(random()*3)::int
    when 0 then
      prompt:=format('You sell %s bolts of silk for %s crowns each. The guild takes %s crowns in total. How many do you keep?',carts,coins,toll);
      answer:=carts*coins-toll;
    when 1 then
      prompt:=format('A cart carries %s full sacks and %s loose apples. Each sack holds %s apples. How many apples in all?',carts,toll,coins);
      answer:=carts*coins+toll;
    else
      prompt:=format('%s wagons each carry %s crates of tea and %s of salt. How many crates are on the road?',carts,coins,toll);
      answer:=carts*(coins+toll);
  end case;
  sums:=valoria_private.question(prompt,array[answer,answer+1,answer-2,answer+3,answer-1,answer+2]::text[]);
  -- Randomised, location-independent deduction. Each ordering is unique.
  select array_agg(n order by random()) into names from unnest(array['Ruby','Jade','Pearl','Amber','Onyx','Opal']) n;
  case floor(random()*3)::int
    when 0 then
      prompt:=format('Six gems lie in a row. %s is immediately after %s. %s is immediately before %s. Which gem lies between %s and %s?',
        names[3],names[2],names[1],names[2],names[1],names[3]);
      labels:=array[names[2],names[1],names[3],names[4],names[5],names[6]];
    when 1 then
      prompt:=format('Six jewels have different weights. %s outweighs %s. %s is lighter than %s. Every other jewel is lighter than %s. Which is heaviest?',
        names[1],names[2],names[3],names[2],names[3]);
      labels:=names;
    else
      prompt:=format('Six gems are sold one at a time. %s sells before %s but after %s. The other three sell later than all three. Which sells second?',
        names[2],names[3],names[1]);
      labels:=array[names[2],names[1],names[3],names[4],names[5],names[6]];
  end case;
  logic:=valoria_private.question(prompt,labels);
  return jsonb_build_array(riddle,sums,logic);
end;
$$;

-- The existing business close is the common path after either ordinary
-- trading or a special auction. Never start a hunt before the auction closes.
create or replace function valoria_private.close_businesses(r public.valoria_rooms)
returns void language plpgsql set search_path='' as $$
declare
  target int; hints text[];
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
  if r.market_day<>(case r.game_days when 10 then 5 when 15 then 8 else 15 end) then return; end if;
  target:=1+floor(random()*8)::int;
  -- Two rows of four, west to east. The sun and moon alternate in each pair.
  hints:=array[
    case when target<=4 then 'Stay north of the river.' else 'Stay south of the river.' end,
    case when (target-1)%4<2 then 'Look west of the king’s road.' else 'Look east of the king’s road.' end,
    case when target%2=1 then 'Seek the seal of the sun.' else 'Seek the seal of the moon.' end];
  insert into valoria_private.hunts(room,day,prize,deadline,site,puzzles,clues)
    values(r.id,r.market_day,case when r.game_days=30 then 120 else 60 end,
      clock_timestamp()+interval '3 minutes',target,valoria_private.hunt_puzzles(),hints);
  insert into valoria_private.hunters(room,merchant)
    select room,merchant from valoria_private.traders where room=r.id;
end;
$$;

create or replace function valoria_private.check_trading(rid uuid)
returns void language plpgsql set search_path='' as $$
begin
  if exists(select from valoria_private.auctions where room=rid and not closed) then
    raise exception 'An auction is in progress. Refresh to join it.';
  end if;
  if exists(select from valoria_private.hunts where room=rid and not closed) then
    raise exception 'The treasure hunt is in progress. Refresh to join it.';
  end if;
end;
$$;

-- Call while holding the room lock. Neither speed nor seat order breaks a tie.
create function valoria_private.finish_hunt(rid uuid)
returns void language plpgsql set search_path='' as $$
declare pot int; best int; tries int; winners int;
begin
  update valoria_private.hunts set closed=true where room=rid and not closed returning prize into pot;
  if not found then return; end if;
  update valoria_private.hunters set status='expired' where room=rid and status='playing';
  select mistakes,cardinality(searches) into best,tries from valoria_private.hunters
    where room=rid and eligible and status='found' order by 1,2 limit 1;
  if found then
    select count(*) into winners from valoria_private.hunters where room=rid and eligible
      and status='found' and mistakes=best and cardinality(searches)=tries;
    if pot%(5*winners)<>0 then raise exception 'Invalid prize split'; end if;
    update valoria_private.hunters set award=pot/winners where room=rid and eligible
      and status='found' and mistakes=best and cardinality(searches)=tries;
    update valoria_private.traders t set cash=t.cash+h.award from valoria_private.hunters h
      where h.room=rid and h.room=t.room and h.merchant=t.merchant and h.award>0;
  end if;
  update public.valoria_rooms set market_revision=market_revision+1 where id=rid;
end;
$$;

create function public.valoria_hunt(p_room uuid,p_turn int,p_action text,p_choice int)
returns void language plpgsql security definer set search_path='' as $$
declare r public.valoria_rooms%rowtype; h valoria_private.hunts%rowtype; me valoria_private.hunters%rowtype;
begin
  if not public.valoria_is_member(p_room) then raise exception 'Not a member'; end if;
  select * into strict r from public.valoria_rooms where id=p_room for update;
  select * into h from valoria_private.hunts where room=p_room and not closed;
  if not found or r.phase<>'in_game' then raise exception 'This hunt has ended'; end if;
  if clock_timestamp()>=h.deadline then perform valoria_private.finish_hunt(p_room); return; end if;
  select * into strict me from valoria_private.hunters where room=p_room and merchant=auth.uid();
  if me.status<>'playing' or me.turn is distinct from p_turn then raise exception 'Your hunt has changed. Refresh and try again.'; end if;
  if p_action='leave' and p_choice is null then
    me.status:='left';
  elsif p_action='answer' and me.stage<=3 and p_choice between 1 and 6 then
    if p_choice=any(me.wrong) then raise exception 'Already tried that answer'; end if;
    if p_choice=(h.puzzles->(me.stage-1)->>'answer')::int then
      me.stage:=me.stage+1; me.wrong:='{}';
    else
      me.mistakes:=me.mistakes+1;
      me.wrong:=array_append(me.wrong,p_choice);
      if cardinality(me.wrong)=3 then
        me.eligible:=false; me.stage:=me.stage+1; me.wrong:='{}';
      end if;
    end if;
  elsif p_action='search' and me.stage=4 and p_choice between 1 and 8 then
    if p_choice=any(me.searches) then raise exception 'Already searched here'; end if;
    me.searches:=array_append(me.searches,p_choice);
    if p_choice=h.site then me.status:='found';
    elsif cardinality(me.searches)=3 then me.status:='missed'; end if;
  else raise exception 'Invalid hunt action'; end if;
  update valoria_private.hunters set turn=turn+1,stage=me.stage,wrong=me.wrong,
    mistakes=me.mistakes,searches=me.searches,eligible=me.eligible,status=me.status
    where room=p_room and merchant=me.merchant;
  if not exists(select from valoria_private.hunters where room=p_room and status='playing') then
    perform valoria_private.finish_hunt(p_room);
  end if;
end;
$$;

revoke all on function valoria_private.question(text,text[]),valoria_private.hunt_puzzles(),
 valoria_private.close_businesses(public.valoria_rooms),valoria_private.finish_hunt(uuid),
 public.valoria_hunt(uuid,int,text,int) from public,anon,authenticated;
grant execute on function public.valoria_hunt(uuid,int,text,int) to authenticated;

create or replace function public.valoria_market(p_room uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare hunt valoria_private.hunts%rowtype; player valoria_private.hunters%rowtype;
  lot valoria_private.auctions%rowtype; r public.valoria_rooms%rowtype; me valoria_private.traders%rowtype;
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
  select * into hunt from valoria_private.hunts where room=p_room;
  if found and not hunt.closed then
    if clock_timestamp()>=hunt.deadline then
      perform valoria_private.finish_hunt(p_room);
      select * into strict r from public.valoria_rooms where id=p_room;
    else
      select * into strict player from valoria_private.hunters where room=p_room and merchant=auth.uid();
      return jsonb_build_object('day',hunt.day,'phase','hunt','revision',r.market_revision,
        'hunt',jsonb_build_object('day',hunt.day,'prize',hunt.prize,'name',
          (select nickname from public.valoria_members where room_id=p_room and user_id=auth.uid()),
          'remaining',greatest(0,round(1000*extract(epoch from hunt.deadline-clock_timestamp()))),
          'turn',player.turn,'stage',player.stage,'mistakes',player.mistakes,'wrong',player.wrong,
          'searches',player.searches,'status',player.status,'eligible',player.eligible,
          'clues',hunt.clues[1:player.stage-1],
          'puzzle',case when player.stage<=3 and player.status='playing'
            then (hunt.puzzles->(player.stage-1))-'answer' end));
    end if;
  end if;
  select * into me from valoria_private.traders where room=p_room and merchant=auth.uid();
  return jsonb_build_object('day',r.market_day,'prices',r.prices,'phase',r.phase,
    'revision',r.market_revision,'cash',coalesce(me.cash,2000),'abandoned',r.abandoned,
    'treasure',(select jsonb_build_object('day',h.day,'site',h.site,'prize',h.prize,
        'award',p.award,'status',p.status,'mistakes',p.mistakes,'eligible',p.eligible,
        'misses',cardinality(p.searches)-case when p.status='found' then 1 else 0 end,
        'winners',coalesce((select jsonb_agg(m.nickname order by m.joined_at)
          from valoria_private.hunters w join public.valoria_members m
            on m.room_id=w.room and m.user_id=w.merchant
          where w.room=p_room and w.award>0),'[]'::jsonb))
      from valoria_private.hunts h join valoria_private.hunters p using(room)
      where h.room=p_room and p.merchant=auth.uid() and h.closed),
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
