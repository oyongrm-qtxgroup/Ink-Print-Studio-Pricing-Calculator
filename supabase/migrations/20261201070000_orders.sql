-- Orders: what she sold, when, to whom, and for how much.
--
-- * orders: the date it was ordered and, optionally, the customer's name.
-- * order_items: one row per product in the order, with how many pieces and
--   the price per piece the customer paid (it starts at the product's price
--   and can be changed for a discount or a bulk deal).
-- * Each item keeps the product's name and its cost per piece from the day
--   it was logged, so a later price change or a deleted product never rewrites
--   past sales or profit. unit_cost is empty when the product could not be
--   costed yet (answers still missing); it is filled in when the order is
--   next saved.
--
-- Everything here is additive.

create table public.orders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ordered_on date not null default current_date,
  customer   text check (customer is null or length(btrim(customer)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index orders_user_date_idx on public.orders (user_id, ordered_on desc);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  order_id     uuid not null,
  position     integer not null default 0 check (position >= 0),
  -- A deleted product leaves its sales in place, under the name it had.
  product_id   uuid,
  product_name text not null check (length(btrim(product_name)) between 1 and 120),
  quantity     integer not null check (quantity between 1 and 100000),
  unit_price   numeric(12, 2) not null check (unit_price >= 0),
  unit_cost    numeric(12, 2) check (unit_cost >= 0),
  foreign key (order_id, user_id) references public.orders (id, user_id) on delete cascade,
  foreign key (product_id, user_id) references public.products (id, user_id) on delete set null (product_id)
);
create index order_items_order_idx on public.order_items (order_id, position);
create index order_items_product_user_idx on public.order_items (product_id, user_id);
create index order_items_user_idx on public.order_items (user_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.orders from anon;
revoke all on public.order_items from anon;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
create policy orders_owner on public.orders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy order_items_owner on public.order_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- save_order: the order and all its items in one transaction.
-- Runs as the caller, so row level security still applies.
-- ---------------------------------------------------------------------------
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

  insert into public.orders as ord (id, ordered_on, customer)
  values (
    oid,
    coalesce((o ->> 'ordered_on')::date, current_date),
    nullif(btrim(coalesce(o ->> 'customer', '')), '')
  )
  on conflict (id) do update set
    ordered_on = excluded.ordered_on,
    customer = excluded.customer;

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
