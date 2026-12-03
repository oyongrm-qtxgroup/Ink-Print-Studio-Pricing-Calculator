-- Paid or not paid yet, for each order.
--
-- * orders.paid: whether the customer has paid for the order. Orders logged
--   before this existed count as paid. The app starts a new order as not paid
--   yet, so an order nobody marked is never missing from what is still owed.
-- * save_order: same as before, plus paid. An order sent without the field at
--   all (an app still cached on a phone) keeps what it had, and a new one
--   counts as paid, as orders did before.
--
-- Everything here is additive.

alter table public.orders add column paid boolean not null default true;

create or replace function public.save_order(o jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  oid uuid := (o ->> 'id')::uuid;
begin
  if jsonb_array_length(coalesce(o -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'An order needs at least one product' using errcode = '22023';
  end if;

  insert into public.orders as ord (id, ordered_on, customer, paid)
  values (
    oid,
    coalesce((o ->> 'ordered_on')::date, current_date),
    nullif(btrim(coalesce(o ->> 'customer', '')), ''),
    coalesce((o ->> 'paid')::boolean, true)
  )
  on conflict (id) do update set
    ordered_on = excluded.ordered_on,
    customer = excluded.customer,
    paid = case when o ? 'paid' then excluded.paid else ord.paid end;

  delete from public.order_items where order_id = oid;

  insert into public.order_items (order_id, position, product_id, product_name, quantity, unit_price, unit_cost)
  select
    oid,
    (x.ord - 1)::integer,
    nullif(x.v ->> 'product_id', '')::uuid,
    btrim(x.v ->> 'product_name'),
    (x.v ->> 'quantity')::integer,
    (x.v ->> 'unit_price')::numeric,
    (x.v ->> 'unit_cost')::numeric
  from jsonb_array_elements(o -> 'items') with ordinality as x(v, ord);

  return oid;
end;
$$;

revoke all on function public.save_order(jsonb) from public, anon;
grant execute on function public.save_order(jsonb) to authenticated;
