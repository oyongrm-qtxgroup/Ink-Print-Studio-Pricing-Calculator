-- Checks for 20261214090000_material_units.sql: the constraints, and what
-- save_product stores for a part's unit, sent with one or without one.
--
-- Run it against a LOCAL database that has every migration, never production:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/material_units.sql
-- It runs in one transaction and rolls everything back. It uses the app's one
-- account if there is one (or makes one), as that account, so row security
-- applies. Any failed check stops it with "FAILED: ...".

begin;

-- The app has one account; make a throwaway one only when there is none.
insert into auth.users (id, instance_id, aud, role, email)
select '00000000-0000-4000-8000-0000000000aa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'units-test@example.test'
where not exists (select 1 from auth.users);

select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) is not null as signed_in
from auth.users order by created_at limit 1;

set local role authenticated;

do $$
declare
  burlap uuid;
  film uuid;
  bag uuid;
  paper uuid;
  pid uuid := '00000000-0000-4000-8000-0000000000b1';
  got text;
  failed boolean;
begin
  -- Materials: a roll by the meter, one by the foot, a bag by the piece, a paper.
  insert into public.materials (name, category, pack_price, pack_size, paper_size, unit)
  values ('units-test Jute burlap 5 cm', 'extra', 58, 2, null, 'm') returning id into burlap;
  insert into public.materials (name, category, pack_price, pack_size, paper_size, unit)
  values ('units-test Photo Top 8.5 in', 'lamination', 519, 164, null, 'ft') returning id into film;
  insert into public.materials (name, category, pack_price, pack_size, paper_size)
  values ('units-test OPP bag', 'packaging', 100, 100, null) returning id into bag;
  insert into public.materials (name, category, pack_price, pack_size, paper_size)
  values ('units-test Cardstock A4', 'paper', 300, 50, 'A4') returning id into paper;

  -- A material saved without a unit (an app from before units) counts pieces.
  select unit into got from public.materials where id = bag;
  if got <> 'piece' then raise exception 'FAILED: a material saved without a unit should be piece, got %', got; end if;

  -- Only the eleven units.
  failed := false;
  begin
    update public.materials set unit = 'furlong' where id = burlap;
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: an unknown unit was accepted'; end if;

  -- A sheet that goes through the printer is counted in sheets.
  failed := false;
  begin
    update public.materials set unit = 'm' where id = paper;
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: paper bought by the meter was accepted'; end if;

  failed := false;
  begin
    insert into public.materials (name, category, pack_price, pack_size, paper_size, unit)
    values ('units-test Magnetic sheet A4', 'specialty', 300, 10, 'A4', 'm');
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a specialty sheet with a sheet size bought by the meter was accepted'; end if;

  -- A specialty material with no sheet size (a board, a roll of vinyl) may be measured.
  insert into public.materials (name, category, pack_price, pack_size, paper_size, unit)
  values ('units-test Vinyl roll', 'specialty', 900, 10, null, 'm');

  -- save_product: with a unit, without one (an app cached from before units),
  -- with an empty one, a printed part sent with one, and an item with no material.
  perform public.save_product(jsonb_build_object(
    'id', pid,
    'name', 'units-test Rustic tag',
    'ai_fields', '[]'::jsonb,
    'photos', '[]'::jsonb,
    'parts', jsonb_build_array(
      jsonb_build_object('kind', 'printed', 'label', 'Tag', 'material_id', paper, 'sheets', 1, 'sides', 1, 'color_mode', 'color', 'pieces_per_sheet', 8, 'unit', 'cm', 'ai_fields', '[]'::jsonb),
      jsonb_build_object('kind', 'component', 'label', 'Burlap', 'material_id', burlap, 'quantity', 25, 'unit', 'cm', 'ai_fields', '[]'::jsonb),
      jsonb_build_object('kind', 'component', 'label', 'Laminate', 'material_id', film, 'quantity', 1, 'ai_fields', '[]'::jsonb),
      jsonb_build_object('kind', 'component', 'label', 'Bag', 'material_id', bag, 'quantity', 1, 'unit', '', 'ai_fields', '[]'::jsonb),
      jsonb_build_object('kind', 'component', 'label', 'Ribbon', 'material_id', null, 'quantity', null, 'unit', 'in', 'ai_fields', '[]'::jsonb),
      jsonb_build_object('kind', 'component', 'label', 'Twine', 'material_id', null, 'quantity', 1, 'ai_fields', '[]'::jsonb)
    )
  ));

  select string_agg(position || ':' || kind || ':' || coalesce(unit, 'null') || ':' || coalesce(trim_scale(quantity)::text, 'null'), ' ' order by position)
  into got from public.product_parts where product_id = pid;
  if got <> '0:printed:null:null 1:component:cm:25 2:component:ft:1 3:component:piece:1 4:component:in:null 5:component:null:1' then
    raise exception 'FAILED: save_product stored %', got;
  end if;

  -- Saving again keeps what was sent (delete and insert, no leftovers).
  perform public.save_product(jsonb_build_object(
    'id', pid, 'name', 'units-test Rustic tag', 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb,
    'parts', jsonb_build_array(jsonb_build_object('kind', 'component', 'label', 'Burlap', 'material_id', burlap, 'quantity', 10, 'unit', 'in', 'ai_fields', '[]'::jsonb))
  ));
  select string_agg(unit || ':' || trim_scale(quantity), ' ') into got from public.product_parts where product_id = pid;
  if got <> 'in:10' then raise exception 'FAILED: saving again stored %', got; end if;

  -- A unit on a machine or printed part is refused by the table itself.
  failed := false;
  begin
    insert into public.product_parts (product_id, position, kind, label, material_id, sheets, sides, color_mode, unit)
    values (pid, 5, 'printed', 'Bad', paper, 1, 1, 'color', 'cm');
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a printed part with a unit was accepted'; end if;

  -- An unknown unit sent to save_product stops the whole save.
  failed := false;
  begin
    perform public.save_product(jsonb_build_object(
      'id', pid, 'name', 'units-test Rustic tag', 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb,
      'parts', jsonb_build_array(jsonb_build_object('kind', 'component', 'label', 'Burlap', 'material_id', burlap, 'quantity', 10, 'unit', 'furlong', 'ai_fields', '[]'::jsonb))
    ));
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: save_product accepted an unknown unit'; end if;
  select string_agg(unit || ':' || trim_scale(quantity), ' ') into got from public.product_parts where product_id = pid;
  if got <> 'in:10' then raise exception 'FAILED: a refused save changed the parts to %', got; end if;

  raise notice 'material units: all checks passed';
end;
$$;

rollback;
