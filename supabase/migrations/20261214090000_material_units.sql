-- Materials bought by length, volume or weight, not only by the piece.
--
-- Her jute burlap comes as a 2 m roll, Photo Top as a 164 ft roll and jute rope
-- as a 200 m spool: a product uses 25 cm or 11 in of them, not "1 piece".
--
-- * materials.unit: what the pack is counted in. 'piece' (the default, and what
--   every material so far is), a length (mm, cm, m, in, ft, yd), a volume (ml, l)
--   or a weight (g, kg). pack_size is in that unit. A sheet that goes through the
--   printer (any paper, or a specialty sheet with a sheet size) is always 'piece':
--   it is counted in sheets.
-- * product_parts.unit: for a component part, the unit its quantity is in (25 cm
--   of a roll bought by the meter); null on every other part. It may differ from
--   its material's unit within the same measure. Every component part saved so
--   far counted pieces of a material counted in pieces, so each gets 'piece'.
-- * save_product: same as before, plus unit. A component part sent without one
--   (an app still cached on a phone, which only knew pieces) takes its
--   material's unit, which is exactly how that app priced it.
--
-- Additive: the app before this change never reads either column, and the app
-- after it offers units only once it sees materials.unit, so the two can go live
-- in either order. Running it again changes nothing.

alter table public.materials
  add column if not exists unit text not null default 'piece';

alter table public.materials drop constraint if exists materials_unit_check;
alter table public.materials add constraint materials_unit_check
  check (unit in ('piece', 'mm', 'cm', 'm', 'in', 'ft', 'yd', 'ml', 'l', 'g', 'kg'));

-- Sheets that go through the printer are counted in sheets.
alter table public.materials drop constraint if exists materials_sheet_unit_check;
alter table public.materials add constraint materials_sheet_unit_check
  check (unit = 'piece' or (category <> 'paper' and paper_size is null));

alter table public.product_parts
  add column if not exists unit text;

alter table public.product_parts drop constraint if exists product_parts_unit_check;
alter table public.product_parts add constraint product_parts_unit_check
  check (
    (unit is null or unit in ('piece', 'mm', 'cm', 'm', 'in', 'ft', 'yd', 'ml', 'l', 'g', 'kg'))
    and (kind = 'component' or unit is null)
  );

-- Every component part so far: pieces of a material counted in pieces.
update public.product_parts set unit = 'piece' where kind = 'component' and unit is null;

create or replace function public.save_product(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  pid uuid := (p ->> 'id')::uuid;
  -- Pieces per sheet of the saved printed parts, by position, for callers that do not send it.
  old_per jsonb;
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

  select coalesce(jsonb_object_agg(pp.position::text, pp.pieces_per_sheet), '{}'::jsonb)
  into old_per
  from public.product_parts pp
  where pp.product_id = pid and pp.kind = 'printed';

  delete from public.product_parts where product_id = pid;

  insert into public.product_parts (
    product_id, position, kind, label, material_id, sheets, spoilage, sides, color_mode, quantity,
    unit, coverage, machine_id, printer_id, minutes, pieces_per_sheet, ai_fields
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
    -- The unit a component's quantity is in; sent without one, its material's unit.
    case
      when x.v ->> 'kind' <> 'component' then null
      else coalesce(
        nullif(x.v ->> 'unit', ''),
        (select m.unit from public.materials m where m.id = nullif(x.v ->> 'material_id', '')::uuid)
      )
    end,
    nullif(x.v ->> 'coverage', ''),
    nullif(x.v ->> 'machine_id', '')::uuid,
    case
      when x.v ->> 'kind' <> 'printed' then null
      when x.v ? 'printer_id' then nullif(x.v ->> 'printer_id', '')::uuid
      else nullif(p ->> 'printer_id', '')::uuid
    end,
    (x.v ->> 'minutes')::numeric,
    case
      when x.v ->> 'kind' <> 'printed' then 1
      when x.v ? 'pieces_per_sheet' then coalesce((x.v ->> 'pieces_per_sheet')::integer, 1)
      else coalesce((old_per ->> (x.ord - 1)::text)::integer, 1)
    end,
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
