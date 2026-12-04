-- Design fees: one charge for the whole order, for laying out or designing it.
--
-- * orders.design_fee: what the customer pays for the design, on top of the
--   products. Null when the order has none. It is all profit (her design time is
--   not counted as a cost), and it counts in sales, collected and still owed.
-- * settings.design_fee and settings.design_free_from: her rule. An order of
--   fewer pieces than design_free_from (every product in it added up) pays
--   design_fee (₱125 under 10 pieces to start); from that many pieces, design is
--   free. The app only uses the rule to fill in a new order: she can switch the
--   fee on or off, or change it, on any order. No fee set: the app never adds
--   one by itself. No piece count set: every order pays it.
-- * save_order: same as before, plus design_fee. An order can now be design only
--   (a layout with no printing): no products, just the fee. An order sent
--   without the field at all (an app still cached on a phone) keeps the fee it
--   had.
--
-- Everything here is additive.

alter table public.orders add column if not exists design_fee numeric(12, 2);
alter table public.orders drop constraint if exists orders_design_fee_check;
alter table public.orders add constraint orders_design_fee_check check (design_fee is null or design_fee > 0);

alter table public.settings add column if not exists design_fee numeric(12, 2) default 125;
alter table public.settings drop constraint if exists settings_design_fee_check;
alter table public.settings add constraint settings_design_fee_check check (design_fee is null or design_fee >= 0);

alter table public.settings add column if not exists design_free_from integer default 10;
alter table public.settings drop constraint if exists settings_design_free_from_check;
alter table public.settings add constraint settings_design_free_from_check
  check (design_free_from is null or design_free_from between 1 and 100000);

create or replace function public.save_order(o jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  oid uuid := (o ->> 'id')::uuid;
  is_paid boolean := coalesce((o ->> 'paid')::boolean, true);
  fee numeric := nullif((o ->> 'design_fee')::numeric, 0);
  has_fee boolean;
begin
  has_fee := case
    when o ? 'design_fee' then fee is not null
    else exists (select 1 from public.orders where id = oid and design_fee is not null)
  end;
  if jsonb_array_length(coalesce(o -> 'items', '[]'::jsonb)) = 0 and not has_fee then
    raise exception 'An order needs a product or a design fee' using errcode = '22023';
  end if;

  insert into public.orders as ord (id, ordered_on, customer, paid, down_payment, design_fee)
  values (
    oid,
    coalesce((o ->> 'ordered_on')::date, current_date),
    nullif(btrim(coalesce(o ->> 'customer', '')), ''),
    is_paid,
    case when is_paid then null else nullif((o ->> 'down_payment')::numeric, 0) end,
    fee
  )
  on conflict (id) do update set
    ordered_on = excluded.ordered_on,
    customer = excluded.customer,
    paid = case when o ? 'paid' then excluded.paid else ord.paid end,
    down_payment = case
      when (case when o ? 'paid' then excluded.paid else ord.paid end) then null
      when o ? 'down_payment' then excluded.down_payment
      else ord.down_payment
    end,
    design_fee = case when o ? 'design_fee' then excluded.design_fee else ord.design_fee end;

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
  from jsonb_array_elements(coalesce(o -> 'items', '[]'::jsonb)) with ordinality as x(v, ord);

  return oid;
end;
$$;

revoke all on function public.save_order(jsonb) from public, anon;
grant execute on function public.save_order(jsonb) to authenticated;
