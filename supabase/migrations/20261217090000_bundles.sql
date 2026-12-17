-- Bundles: a set of her products sold together at one price.
--
-- Her candle price list sells "Standard: 20 regular candles and 1 big main
-- candle, ₱1,150, save ₱55". A product is one recipe at one price; a bundle is
-- several products, each with how many of it, at a price of its own.
--
-- * bundles: the name and the bundle price. What it saves is not stored: the app
--   works it out from her products' prices (bought separately, less the bundle
--   price), so it is always right after a product's price changes.
-- * bundle_items: one row per product in the bundle, with how many of it. Only
--   products: every item needs a selling price for the savings, and a recipe for
--   the cost. A product that is in a bundle cannot be deleted (the app says which
--   bundles first); the check is NO ACTION, so deleting the whole account, which
--   removes the products and the bundles together, still works.
-- * order_items.bundle_id: an order line that sold a bundle (product_id is then
--   empty). A deleted bundle leaves its sales in place, under its name.
-- * order_items.bundle_pieces: the pieces in one bundle on the day it was logged
--   (20 + 1 = 21), so the design fee rule and pieces sold count what is inside,
--   and a later change to the bundle never rewrites past sales. Set on every
--   bundle line, and only on those, so a line whose bundle was deleted is still
--   known to be one.
-- * save_bundle: the bundle and its items in one transaction.
-- * save_order: same as before, plus bundle_id and bundle_pieces. An app still
--   cached on a phone, which sends neither, keeps them on the lines it sends back
--   (matched by name, nearest position first).
--
-- Additive: the app before this change never reads any of it, and the app after
-- it offers bundles only once it can read the bundles table, so the two can go
-- live in either order. Running it again changes nothing.

create table if not exists public.bundles (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (length(btrim(name)) between 1 and 120),
  selling_price numeric(12, 2) not null check (selling_price >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists bundles_user_idx on public.bundles (user_id, updated_at desc);

create table if not exists public.bundle_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bundle_id  uuid not null,
  position   integer not null default 0 check (position >= 0),
  product_id uuid not null,
  quantity   integer not null check (quantity between 1 and 100000),
  unique (bundle_id, product_id),
  foreign key (bundle_id, user_id) references public.bundles (id, user_id) on delete cascade,
  -- NO ACTION, not RESTRICT: checked at the end of the statement, so a cascade that
  -- removes the bundle items too (the account deleted) goes through.
  foreign key (product_id, user_id) references public.products (id, user_id) on delete no action
);
create index if not exists bundle_items_bundle_user_idx on public.bundle_items (bundle_id, user_id, position);
create index if not exists bundle_items_product_user_idx on public.bundle_items (product_id, user_id);
create index if not exists bundle_items_user_idx on public.bundle_items (user_id);

alter table public.bundles enable row level security;
alter table public.bundle_items enable row level security;
revoke all on public.bundles from anon;
revoke all on public.bundle_items from anon;
grant select, insert, update, delete on public.bundles to authenticated;
grant select, insert, update, delete on public.bundle_items to authenticated;
drop policy if exists bundles_owner on public.bundles;
create policy bundles_owner on public.bundles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists bundle_items_owner on public.bundle_items;
create policy bundle_items_owner on public.bundle_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists bundles_touch on public.bundles;
create trigger bundles_touch before update on public.bundles
  for each row execute function public.touch_updated_at();

-- Order lines that sold a bundle.
alter table public.order_items add column if not exists bundle_id uuid;
alter table public.order_items add column if not exists bundle_pieces integer;

alter table public.order_items drop constraint if exists order_items_bundle_fkey;
alter table public.order_items add constraint order_items_bundle_fkey
  foreign key (bundle_id, user_id) references public.bundles (id, user_id) on delete set null (bundle_id);

alter table public.order_items drop constraint if exists order_items_bundle_pieces_check;
alter table public.order_items add constraint order_items_bundle_pieces_check
  check (bundle_pieces is null or bundle_pieces between 1 and 10000000);

-- A line is a product or a bundle, never both; a bundle line always knows its pieces.
alter table public.order_items drop constraint if exists order_items_product_or_bundle_check;
alter table public.order_items add constraint order_items_product_or_bundle_check
  check ((bundle_pieces is null or product_id is null) and (bundle_id is null or bundle_pieces is not null));

create index if not exists order_items_bundle_user_idx on public.order_items (bundle_id, user_id);

-- ---------------------------------------------------------------------------
-- save_bundle: the bundle and all its items in one transaction.
-- Runs as the caller, so row level security still applies.
-- ---------------------------------------------------------------------------
create or replace function public.save_bundle(b jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  bid uuid := (b ->> 'id')::uuid;
begin
  if jsonb_array_length(coalesce(b -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'A bundle needs at least one product' using errcode = '22023';
  end if;

  insert into public.bundles as bu (id, name, selling_price)
  values (bid, btrim(coalesce(b ->> 'name', '')), (b ->> 'selling_price')::numeric)
  on conflict (id) do update set
    name = excluded.name,
    selling_price = excluded.selling_price;

  delete from public.bundle_items where bundle_id = bid;

  insert into public.bundle_items (bundle_id, position, product_id, quantity)
  select
    bid,
    (x.ord - 1)::integer,
    (x.v ->> 'product_id')::uuid,
    (x.v ->> 'quantity')::integer
  from jsonb_array_elements(b -> 'items') with ordinality as x(v, ord);

  return bid;
end;
$$;

revoke all on function public.save_bundle(jsonb) from public, anon;
grant execute on function public.save_bundle(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- save_order: as in 20261204150000_design_fee.sql, plus each line's bundle.
-- ---------------------------------------------------------------------------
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
  -- The bundle lines as saved, for callers that do not send bundle fields.
  old_bundles jsonb;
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

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'position', oi.position,
      'product_name', oi.product_name,
      'bundle_id', oi.bundle_id,
      'bundle_pieces', oi.bundle_pieces
    )),
    '[]'::jsonb
  )
  into old_bundles
  from public.order_items oi
  where oi.order_id = oid and oi.bundle_pieces is not null;

  delete from public.order_items where order_id = oid;

  insert into public.order_items (
    order_id, position, product_id, product_name, quantity, unit_price, unit_cost, bundle_id, bundle_pieces
  )
  select
    oid,
    (x.ord - 1)::integer,
    nullif(x.v ->> 'product_id', '')::uuid,
    btrim(x.v ->> 'product_name'),
    (x.v ->> 'quantity')::integer,
    (x.v ->> 'unit_price')::numeric,
    (x.v ->> 'unit_cost')::numeric,
    case when x.v ? 'bundle_pieces' then nullif(x.v ->> 'bundle_id', '')::uuid else prev.bundle_id end,
    case when x.v ? 'bundle_pieces' then (x.v ->> 'bundle_pieces')::integer else prev.bundle_pieces end
  from jsonb_array_elements(coalesce(o -> 'items', '[]'::jsonb)) with ordinality as x(v, ord)
  -- Sent without bundle fields (an app from before bundles): the saved bundle line
  -- of the same name, nearest position first. It only sends what it loaded, so a
  -- line with no product and a bundle line's name is that bundle line.
  left join lateral (
    select
      nullif(e ->> 'bundle_id', '')::uuid as bundle_id,
      (e ->> 'bundle_pieces')::integer as bundle_pieces
    from jsonb_array_elements(old_bundles) as e
    where not (x.v ? 'bundle_pieces')
      and nullif(x.v ->> 'product_id', '') is null
      and e ->> 'product_name' = btrim(x.v ->> 'product_name')
    order by abs((e ->> 'position')::integer - (x.ord - 1)::integer)
    limit 1
  ) as prev on true;

  return oid;
end;
$$;

revoke all on function public.save_order(jsonb) from public, anon;
grant execute on function public.save_order(jsonb) to authenticated;
