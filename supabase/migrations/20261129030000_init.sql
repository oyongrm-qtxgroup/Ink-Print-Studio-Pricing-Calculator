-- Ink Print Studio Pricing Calculator: initial schema.
-- Every table is owned by one auth user and protected by row level security.
-- Money is stored as numeric; all profit math happens in application code.

-- ---------------------------------------------------------------------------
-- One account only. The app is for a single shop owner, so a second sign-up
-- is refused at the database level.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_single_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ink_print_single_account'));
  if exists (select 1 from auth.users) then
    raise exception 'This app already has its account. Sign in instead.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_single_account() from public, anon, authenticated;

drop trigger if exists enforce_single_account on auth.users;
create trigger enforce_single_account
  before insert on auth.users
  for each row execute function public.enforce_single_account();

-- ---------------------------------------------------------------------------
-- Shop settings: hour value, overhead, target margin, delivery fuel.
-- ---------------------------------------------------------------------------
create table public.settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  hour_value       numeric(12, 2) check (hour_value >= 0),
  monthly_overhead numeric(12, 2) check (monthly_overhead >= 0),
  hours_per_month  numeric(8, 2)  check (hours_per_month > 0),
  target_margin    numeric(5, 4)  not null default 0.30 check (target_margin >= 0 and target_margin < 1),
  delivery_fuel    numeric(12, 2) check (delivery_fuel >= 0),
  setup_done       boolean not null default false,
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Materials, entered the way they are bought: pack price and pack size.
-- ---------------------------------------------------------------------------
create table public.materials (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 120),
  category   text not null check (category in ('paper', 'binding', 'extra', 'packaging')),
  pack_price numeric(12, 2) not null check (pack_price >= 0),
  pack_size  numeric(12, 3) not null check (pack_size > 0),
  paper_size text check (paper_size is null or length(btrim(paper_size)) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (category <> 'paper' or paper_size is not null)
);
create unique index materials_user_name_key on public.materials (user_id, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Printers: wear per printed side, entered directly or as price / lifetime.
-- ---------------------------------------------------------------------------
create table public.printers (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (length(btrim(name)) between 1 and 120),
  wear_mode      text not null default 'direct' check (wear_mode in ('direct', 'lifetime')),
  wear_per_side  numeric(12, 4) check (wear_per_side >= 0),
  printer_price  numeric(12, 2) check (printer_price >= 0),
  lifetime_pages numeric(12, 0) check (lifetime_pages > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  check (
    (wear_mode = 'direct' and wear_per_side is not null)
    or (wear_mode = 'lifetime' and printer_price is not null and lifetime_pages is not null)
  )
);
create unique index printers_user_name_key on public.printers (user_id, lower(btrim(name)));

-- Ink cost per printed side depends on printer, paper size and color mode.
create table public.ink_rates (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  printer_id    uuid not null,
  paper_size    text not null check (length(btrim(paper_size)) between 1 and 20),
  color_mode    text not null check (color_mode in ('color', 'bw')),
  cost_per_side numeric(12, 4) not null check (cost_per_side >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (printer_id, user_id) references public.printers (id, user_id) on delete cascade,
  unique (printer_id, paper_size, color_mode)
);
create index ink_rates_user_idx on public.ink_rates (user_id);

-- ---------------------------------------------------------------------------
-- Products are a list of parts. A template is a product marked reusable.
-- ---------------------------------------------------------------------------
create table public.products (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (length(btrim(name)) between 1 and 120),
  product_type      text check (product_type is null or length(product_type) <= 60),
  size              text check (size is null or length(size) <= 20),
  printer_id        uuid,
  minutes_per_piece numeric(8, 2) check (minutes_per_piece >= 0),
  selling_price     numeric(12, 2) check (selling_price >= 0),
  is_template       boolean not null default false,
  from_template_id  uuid,
  order_pieces      integer check (order_pieces is null or order_pieces > 0),
  delivery          text not null default 'customer' check (delivery in ('customer', 'we_deliver')),
  ai_fields         text[] not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, user_id),
  foreign key (printer_id, user_id) references public.printers (id, user_id) on delete set null (printer_id),
  foreign key (from_template_id, user_id) references public.products (id, user_id) on delete set null (from_template_id)
);
create index products_user_idx on public.products (user_id, updated_at desc);

create table public.product_parts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id  uuid not null,
  position    integer not null check (position >= 0),
  kind        text not null check (kind in ('printed', 'component')),
  label       text not null check (length(btrim(label)) between 1 and 80),
  material_id uuid,
  sheets      numeric(10, 2) check (sheets >= 0),
  spoilage    numeric(10, 2) not null default 0 check (spoilage >= 0),
  sides       smallint check (sides in (1, 2)),
  color_mode  text check (color_mode in ('color', 'bw')),
  quantity    numeric(10, 2) check (quantity >= 0),
  ai_fields   text[] not null default '{}',
  foreign key (product_id, user_id) references public.products (id, user_id) on delete cascade,
  foreign key (material_id, user_id) references public.materials (id, user_id) on delete set null (material_id)
);
create index product_parts_product_idx on public.product_parts (product_id, position);
create index product_parts_user_idx on public.product_parts (user_id);
create index product_parts_material_idx on public.product_parts (material_id);

create table public.product_photos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id uuid not null,
  path       text not null,
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products (id, user_id) on delete cascade,
  unique (product_id, path)
);
create index product_photos_user_idx on public.product_photos (user_id);

-- Indexes for the foreign keys used by "on delete" actions.
create index products_printer_idx on public.products (printer_id);
create index products_template_idx on public.products (from_template_id);

-- ---------------------------------------------------------------------------
-- Row level security: each user sees and changes only their own rows.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['settings', 'materials', 'printers', 'ink_rates', 'products', 'product_parts', 'product_photos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t
    );
  end loop;
end;
$$;

-- Keep updated_at fresh.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['settings', 'materials', 'printers', 'ink_rates', 'products']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Save a product with its parts and photos in one transaction.
-- Runs as the caller, so row level security still applies.
-- ---------------------------------------------------------------------------
create or replace function public.save_product(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  pid uuid := (p ->> 'id')::uuid;
begin
  insert into public.products as pr (
    id, name, product_type, size, printer_id, minutes_per_piece, selling_price,
    is_template, from_template_id, order_pieces, delivery, ai_fields
  ) values (
    pid,
    p ->> 'name',
    nullif(p ->> 'product_type', ''),
    nullif(p ->> 'size', ''),
    nullif(p ->> 'printer_id', '')::uuid,
    (p ->> 'minutes_per_piece')::numeric,
    (p ->> 'selling_price')::numeric,
    coalesce((p ->> 'is_template')::boolean, false),
    nullif(p ->> 'from_template_id', '')::uuid,
    (p ->> 'order_pieces')::integer,
    coalesce(p ->> 'delivery', 'customer'),
    coalesce(array(select jsonb_array_elements_text(p -> 'ai_fields')), '{}')
  )
  on conflict (id) do update set
    name = excluded.name,
    product_type = excluded.product_type,
    size = excluded.size,
    printer_id = excluded.printer_id,
    minutes_per_piece = excluded.minutes_per_piece,
    selling_price = excluded.selling_price,
    is_template = excluded.is_template,
    from_template_id = excluded.from_template_id,
    order_pieces = excluded.order_pieces,
    delivery = excluded.delivery,
    ai_fields = excluded.ai_fields;

  delete from public.product_parts where product_id = pid;

  insert into public.product_parts (
    product_id, position, kind, label, material_id, sheets, spoilage, sides, color_mode, quantity, ai_fields
  )
  select
    pid,
    (x.ord - 1)::integer,
    x.v ->> 'kind',
    x.v ->> 'label',
    nullif(x.v ->> 'material_id', '')::uuid,
    (x.v ->> 'sheets')::numeric,
    coalesce((x.v ->> 'spoilage')::numeric, 0),
    (x.v ->> 'sides')::smallint,
    nullif(x.v ->> 'color_mode', ''),
    (x.v ->> 'quantity')::numeric,
    coalesce(array(select jsonb_array_elements_text(x.v -> 'ai_fields')), '{}')
  from jsonb_array_elements(coalesce(p -> 'parts', '[]'::jsonb)) with ordinality as x(v, ord);

  delete from public.product_photos
  where product_id = pid
    and not (path = any (coalesce(array(select jsonb_array_elements_text(p -> 'photos')), '{}')));

  insert into public.product_photos (product_id, path, position)
  select pid, x.v, (x.ord - 1)::integer
  from jsonb_array_elements_text(coalesce(p -> 'photos', '[]'::jsonb)) with ordinality as x(v, ord)
  on conflict (product_id, path) do update set position = excluded.position;

  return pid;
end;
$$;

revoke all on function public.save_product(jsonb) from public, anon;
grant execute on function public.save_product(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Private photo bucket. Files live under "<user id>/<product id>/...".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "product photos: owner reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product photos: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product photos: owner updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "product photos: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
