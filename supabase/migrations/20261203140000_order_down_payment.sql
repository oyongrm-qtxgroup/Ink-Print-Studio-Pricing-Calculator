-- Down payments: an order can be partly paid.
--
-- * orders.down_payment: what the customer has paid so far on an order that is
--   not paid in full (the down payment, plus anything paid since). Null when
--   nothing has been paid, and always null once the order is paid. What is
--   still owed is the order's total less this; the app keeps it below the total.
-- * save_order: same as before, plus down_payment. Marking an order paid clears
--   it. An order sent without the field at all (an app still cached on a phone)
--   keeps what it had.
--
-- Everything here is additive.

alter table public.orders
  add column down_payment numeric(12, 2),
  add constraint orders_down_payment_check check (down_payment is null or (down_payment > 0 and not paid));

create or replace function public.save_order(o jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  oid uuid := (o ->> 'id')::uuid;
  is_paid boolean := coalesce((o ->> 'paid')::boolean, true);
begin
  if jsonb_array_length(coalesce(o -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'An order needs at least one product' using errcode = '22023';
  end if;

  insert into public.orders as ord (id, ordered_on, customer, paid, down_payment)
  values (
    oid,
    coalesce((o ->> 'ordered_on')::date, current_date),
    nullif(btrim(coalesce(o ->> 'customer', '')), ''),
    is_paid,
    case when is_paid then null else nullif((o ->> 'down_payment')::numeric, 0) end
  )
  on conflict (id) do update set
    ordered_on = excluded.ordered_on,
    customer = excluded.customer,
    paid = case when o ? 'paid' then excluded.paid else ord.paid end,
    down_payment = case
      when (case when o ? 'paid' then excluded.paid else ord.paid end) then null
      when o ? 'down_payment' then excluded.down_payment
      else ord.down_payment
    end;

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
