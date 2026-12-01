-- A printer per printed part.
--
-- * Each printed part names the printer it is printed on (product_parts.printer_id),
--   so one product can print its parts on different printers. The printing time
--   for one piece is kept in product_parts.minutes, for the printer's electricity.
-- * Printers are no longer listed among the machines a product uses: a machine
--   part that points at a printer becomes the printing time of a printed part,
--   so a printer is chosen in one place and its power is counted once.
-- * products.printer_id stays. The app writes the first printed part's printer
--   there, and save_product falls back to it for callers that do not send a
--   printer per part at all, so an app still cached on a phone keeps working.
--
-- Everything here is additive.

-- ---------------------------------------------------------------------------
-- The printer of each printed part. Deleting a printer leaves the part in place
-- with no printer, so the app asks for one again.
-- ---------------------------------------------------------------------------
alter table public.product_parts
  add column printer_id uuid,
  add constraint product_parts_printer_fkey
    foreign key (printer_id, user_id) references public.printers (id, user_id) on delete set null (printer_id),
  add constraint product_parts_printer_check
    check (kind = 'printed' or printer_id is null);

create index product_parts_printer_user_idx on public.product_parts (printer_id, user_id);

-- Printed parts take the product's printer.
update public.product_parts pp
set printer_id = pr.printer_id
from public.products pr
where pp.product_id = pr.id
  and pp.kind = 'printed'
  and pp.printer_id is null
  and pr.printer_id is not null;

-- A machine part on a printer becomes printing time: it goes to the first
-- printed part on that printer, or else to the first printed part with no
-- printer, which then takes that printer. Its minutes fill the part's printing
-- time when that is not set yet. The machine part is then removed.
do $$
declare
  s record;
  target uuid;
begin
  for s in
    select mp.id, mp.product_id, mp.machine_id, mp.minutes
    from public.product_parts mp
    join public.printers m on m.id = mp.machine_id and m.kind = 'printer'
    where mp.kind = 'machine'
    order by mp.product_id, mp.position
  loop
    select pp.id into target
    from public.product_parts pp
    where pp.product_id = s.product_id
      and pp.kind = 'printed'
      and (pp.printer_id = s.machine_id or pp.printer_id is null)
    order by (pp.printer_id is null), pp.position
    limit 1;

    if target is not null then
      update public.product_parts
      set printer_id = s.machine_id,
          minutes = coalesce(minutes, s.minutes)
      where id = target;
    end if;

    delete from public.product_parts where id = s.id;
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- save_product: same as before, plus the printer of each printed part.
-- A printed part sent without the printer_id field at all (an older app) takes
-- the product's printer; one sent with it empty stays empty, so it is asked.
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
    coverage, machine_id, printer_id, minutes, ai_fields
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
