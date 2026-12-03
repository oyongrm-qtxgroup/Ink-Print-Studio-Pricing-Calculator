-- Several pieces printed on one sheet.
--
-- * product_parts.pieces_per_sheet: how many pieces come out of one sheet of a
--   printed part (gift tags four to an A4, business cards ten to a sheet).
--   1, the default, is how every part worked so far: one piece uses whole
--   sheets. Above 1, the part's sheets, spoiled sheets, sides and printing
--   minutes are for one whole sheet, and the app shares them across its pieces.
-- * When every printed part of a product makes the same number of pieces from
--   a sheet, products.minutes_per_piece and the minutes of its other machines
--   are for one whole sheet as well, and the app divides them. The columns keep
--   their names.
-- * save_product: same as before, plus pieces_per_sheet. A printed part sent
--   without the field at all (an app still cached on a phone) keeps what the
--   printed part at the same position had, so saving from an older app never
--   undoes it.
--
-- Everything here is additive.

alter table public.product_parts
  add column pieces_per_sheet integer not null default 1,
  add constraint product_parts_pieces_per_sheet_check
    check (pieces_per_sheet between 1 and 500 and (kind = 'printed' or pieces_per_sheet = 1));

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
    coverage, machine_id, printer_id, minutes, pieces_per_sheet, ai_fields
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
