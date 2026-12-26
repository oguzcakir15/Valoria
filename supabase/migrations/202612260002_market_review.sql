begin;
-- Keep the deposit meaningful across lot sizes. The tender budget uses the
-- independent benchmark. Previously sealed quotes and awards are unchanged.
create or replace function valoria_private.reserve_quote(r public.valoria_rooms,t valoria_private.traders,amount int)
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
  if amount<5*ceil(lot.cap::numeric/10) or amount>lot.cap or amount%5<>0 then raise exception 'Quote in £5 steps between half and all of the Crown budget'; end if;
  select coalesce(sum(qty) filter(where side='sell'),0),
         coalesce(sum(qty*price_limit) filter(where side='buy'),0)
    into sale,purchase from valoria_private.orders where room=r.id and merchant=t.merchant and day=r.market_day and good=lot.good;
  cover:=greatest(0,lot.qty-t.stock[lot.good]+sale)*5*round(r.prices[lot.good]*1.20/5);
  insert into valoria_private.quotes values(r.id,r.market_day,t.merchant,amount);
  return 5*round(amount::numeric/25)+greatest(0,cover-purchase);
end;
$$;
commit;
