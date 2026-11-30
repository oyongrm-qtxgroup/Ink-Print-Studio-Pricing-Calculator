-- Machines, ink bottles and electricity.
--
-- * The printers table now holds every machine: printers, laminators, cutting
--   machines, heat presses and others (column "kind"). The table keeps its
--   name so the app already in production keeps working until it is replaced.
-- * Wear can be spread over the years she expects to use a machine
--   (wear_mode 'years'), so nobody has to guess how many pages it will print.
-- * A printer can price its ink from its bottles (ink_mode 'bottles'): one row
--   per ink in the new inks table, with the bottle price and its size in ml.
-- * Electricity: a rate per kWh in settings, power in watts per machine, and
--   minutes per piece on the machines a product uses (product_parts kind
--   'machine').
--
-- Everything here is additive: existing rows keep their meaning and the
-- current app reads and writes them as before.

-- ---------------------------------------------------------------------------
-- Machines
-- ---------------------------------------------------------------------------
alter table public.printers
  add column kind     text not null default 'printer'
    check (kind in ('printer', 'laminator', 'cutter', 'heat_press', 'other')),
  add column years    numeric(5, 2) check (years > 0 and years <= 50),
  add column watts    numeric(8, 1) check (watts >= 0 and watts <= 20000),
  add column ink_mode text not null default 'per_side'
    check (ink_mode in ('per_side', 'bottles'));

alter table public.printers drop constraint printers_wear_mode_check;
alter table public.printers add constraint printers_wear_mode_check
  check (wear_mode in ('direct', 'lifetime', 'years'));

alter table public.printers drop constraint printers_check;
alter table public.printers add constraint printers_wear_check check (
  (wear_mode = 'direct' and wear_per_side is not null)
  or (wear_mode = 'lifetime' and printer_price is not null and lifetime_pages is not null)
  or (wear_mode = 'years' and printer_price is not null and years is not null)
);

-- Only printers print sides, so only printers can have wear per side.
alter table public.printers add constraint printers_kind_wear_check
  check (kind = 'printer' or wear_mode = 'years');

-- ---------------------------------------------------------------------------
-- Ink bottles, one row per ink a printer takes (4, 5, 6 or more).
-- ---------------------------------------------------------------------------
create table public.inks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  printer_id   uuid not null,
  position     integer not null default 0 check (position >= 0),
  name         text not null check (length(btrim(name)) between 1 and 40),
  bottle_price numeric(12, 2) not null check (bottle_price >= 0),
  bottle_ml    numeric(8, 2) not null check (bottle_ml > 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (printer_id, user_id) references public.printers (id, user_id) on delete cascade
);
create index inks_printer_user_idx on public.inks (printer_id, user_id, position);
create index inks_user_idx on public.inks (user_id);

alter table public.inks enable row level security;
revoke all on public.inks from anon;
grant select, insert, update, delete on public.inks to authenticated;
create policy inks_owner on public.inks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger inks_touch before update on public.inks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Settings: electricity rate from the latest bill, and how much ink a
-- full-page A4 photo takes (an estimate she can adjust).
-- ---------------------------------------------------------------------------
alter table public.settings
  add column electricity_rate numeric(8, 4) check (electricity_rate >= 0),
  add column ink_ml_full      numeric(6, 3) not null default 0.8
    check (ink_ml_full > 0 and ink_ml_full <= 20);

-- ---------------------------------------------------------------------------
-- Product parts: ink coverage on printed parts, and machine parts.
-- ---------------------------------------------------------------------------
alter table public.product_parts drop constraint product_parts_kind_check;
alter table public.product_parts add constraint product_parts_kind_check
  check (kind in ('printed', 'component', 'machine'));

alter table public.product_parts
  add column coverage   text check (coverage in ('light', 'half', 'full')),
  add column machine_id uuid,
  add column minutes    numeric(8, 2) check (minutes >= 0),
  -- A machine that is deleted is taken off the products that used it.
  add constraint product_parts_machine_fkey
    foreign key (machine_id, user_id) references public.printers (id, user_id) on delete cascade,
  add constraint product_parts_machine_check
    check (kind <> 'machine' or machine_id is not null);

create index product_parts_machine_user_idx on public.product_parts (machine_id, user_id);

-- ---------------------------------------------------------------------------
-- save_product: same as before, plus coverage, machine_id and minutes.
-- Older callers that do not send the new fields get nulls, as before.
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
    product_id, position, kind, label, material_id, sheets, spoilage, sides, color_mode, quantity,
    coverage, machine_id, minutes, ai_fields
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
    nullif(x.v ->> 'coverage', ''),
    nullif(x.v ->> 'machine_id', '')::uuid,
    (x.v ->> 'minutes')::numeric,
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
-- save_inks: replace one printer's inks in one transaction.
-- Runs as the caller, so row level security still applies.
-- ---------------------------------------------------------------------------
create or replace function public.save_inks(printer uuid, inks jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.printers where id = printer and kind = 'printer') then
    raise exception 'Printer not found' using errcode = 'P0002';
  end if;

  delete from public.inks where printer_id = printer;

  insert into public.inks (printer_id, position, name, bottle_price, bottle_ml)
  select
    printer,
    (x.ord - 1)::integer,
    btrim(x.v ->> 'name'),
    (x.v ->> 'bottle_price')::numeric,
    (x.v ->> 'bottle_ml')::numeric
  from jsonb_array_elements(coalesce(inks, '[]'::jsonb)) with ordinality as x(v, ord);
end;
$$;

revoke all on function public.save_inks(uuid, jsonb) from public, anon;
grant execute on function public.save_inks(uuid, jsonb) to authenticated;
