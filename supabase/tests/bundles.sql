-- Checks for 20261217090000_bundles.sql: save_bundle, the product that cannot be
-- deleted while it is in a bundle, and what save_order stores for bundle lines,
-- from this app and from one still cached on a phone that knows no bundles.
--
-- Run it against a LOCAL database that has every migration, never production:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/bundles.sql
-- It runs in one transaction and rolls everything back. It uses the app's one
-- account if there is one (or makes one), as that account, so row security
-- applies. Any failed check stops it with "FAILED: ...".

begin;

-- The app has one account; make a throwaway one only when there is none.
insert into auth.users (id, instance_id, aud, role, email)
select '00000000-0000-4000-8000-0000000000ab', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bundles-test@example.test'
where not exists (select 1 from auth.users);

select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) is not null as signed_in
from auth.users order by created_at limit 1;

set local role authenticated;

do $$
declare
  regular uuid := '00000000-0000-4000-8000-0000000000c1';
  big uuid := '00000000-0000-4000-8000-0000000000c2';
  catcher uuid := '00000000-0000-4000-8000-0000000000c3';
  spare uuid := '00000000-0000-4000-8000-0000000000c4';
  standard uuid := '00000000-0000-4000-8000-0000000000d1';
  premium uuid := '00000000-0000-4000-8000-0000000000d2';
  oid uuid := '00000000-0000-4000-8000-0000000000e1';
  got text;
  failed boolean;
begin
  -- Her products, as the app saves them (no parts needed for these checks).
  perform public.save_product(jsonb_build_object('id', regular, 'name', 'bundles-test Regular candle', 'selling_price', 46, 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb, 'parts', '[]'::jsonb));
  perform public.save_product(jsonb_build_object('id', big, 'name', 'bundles-test Big main candle', 'selling_price', 285, 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb, 'parts', '[]'::jsonb));
  perform public.save_product(jsonb_build_object('id', catcher, 'name', 'bundles-test Wax catcher set', 'selling_price', 120, 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb, 'parts', '[]'::jsonb));
  perform public.save_product(jsonb_build_object('id', spare, 'name', 'bundles-test Spare', 'selling_price', 10, 'ai_fields', '[]'::jsonb, 'photos', '[]'::jsonb, 'parts', '[]'::jsonb));

  -- save_bundle: the bundle and its items, in the order sent.
  perform public.save_bundle(jsonb_build_object(
    'id', standard, 'name', '  bundles-test Standard  ', 'selling_price', 1150,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', regular, 'quantity', 20),
      jsonb_build_object('product_id', big, 'quantity', 1)
    )
  ));
  select name || ' ' || trim_scale(selling_price) into got from public.bundles where id = standard;
  if got <> 'bundles-test Standard 1150' then raise exception 'FAILED: save_bundle stored %', got; end if;
  select string_agg(position || ':' || quantity, ' ' order by position) into got from public.bundle_items where bundle_id = standard;
  if got <> '0:20 1:1' then raise exception 'FAILED: save_bundle stored items %', got; end if;

  -- Saving again replaces the items (no leftovers) and the price.
  perform public.save_bundle(jsonb_build_object(
    'id', premium, 'name', 'bundles-test Premium', 'selling_price', 1300,
    'items', jsonb_build_array(jsonb_build_object('product_id', regular, 'quantity', 20))
  ));
  perform public.save_bundle(jsonb_build_object(
    'id', premium, 'name', 'bundles-test Premium', 'selling_price', 1250,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', regular, 'quantity', 20),
      jsonb_build_object('product_id', big, 'quantity', 1),
      jsonb_build_object('product_id', catcher, 'quantity', 1)
    )
  ));
  select trim_scale(selling_price) || ' ' || (select count(*) from public.bundle_items where bundle_id = premium) into got from public.bundles where id = premium;
  if got <> '1250 3' then raise exception 'FAILED: saving a bundle again stored %', got; end if;

  -- A bundle with no products is refused, and changes nothing.
  failed := false;
  begin
    perform public.save_bundle(jsonb_build_object('id', standard, 'name', 'bundles-test Standard', 'selling_price', 1, 'items', '[]'::jsonb));
  exception when invalid_parameter_value then failed := true;
  end;
  if not failed then raise exception 'FAILED: a bundle with no products was accepted'; end if;

  -- The same product twice is refused (one line, with how many).
  failed := false;
  begin
    perform public.save_bundle(jsonb_build_object(
      'id', standard, 'name', 'bundles-test Standard', 'selling_price', 1150,
      'items', jsonb_build_array(jsonb_build_object('product_id', regular, 'quantity', 1), jsonb_build_object('product_id', regular, 'quantity', 2))
    ));
  exception when unique_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: the same product twice in a bundle was accepted'; end if;
  select string_agg(position || ':' || quantity, ' ' order by position) into got from public.bundle_items where bundle_id = standard;
  if got <> '0:20 1:1' then raise exception 'FAILED: a refused save changed the items to %', got; end if;

  -- No price, no name, or no pieces: refused.
  failed := false;
  begin
    perform public.save_bundle(jsonb_build_object('id', gen_random_uuid(), 'name', 'bundles-test No price', 'items', jsonb_build_array(jsonb_build_object('product_id', regular, 'quantity', 1))));
  exception when not_null_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a bundle with no price was accepted'; end if;
  failed := false;
  begin
    perform public.save_bundle(jsonb_build_object('id', gen_random_uuid(), 'name', '   ', 'selling_price', 5, 'items', jsonb_build_array(jsonb_build_object('product_id', regular, 'quantity', 1))));
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a bundle with no name was accepted'; end if;
  failed := false;
  begin
    perform public.save_bundle(jsonb_build_object('id', gen_random_uuid(), 'name', 'bundles-test Zero', 'selling_price', 5, 'items', jsonb_build_array(jsonb_build_object('product_id', regular, 'quantity', 0))));
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a bundle line of 0 pieces was accepted'; end if;

  -- A product in a bundle cannot be deleted; one in none can.
  failed := false;
  begin
    delete from public.products where id = big;
  exception when foreign_key_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a product in a bundle was deleted'; end if;
  delete from public.products where id = spare;
  if exists (select 1 from public.products where id = spare) then raise exception 'FAILED: a product in no bundle could not be deleted'; end if;

  -- save_order from this app: a product line, and a bundle line with its pieces.
  perform public.save_order(jsonb_build_object(
    'id', oid, 'ordered_on', '2026-12-17', 'customer', 'Ana', 'paid', true, 'design_fee', null,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', regular, 'product_name', 'bundles-test Regular candle', 'quantity', 5, 'unit_price', 46, 'unit_cost', 20, 'bundle_id', null, 'bundle_pieces', null),
      jsonb_build_object('product_id', null, 'product_name', 'bundles-test Premium', 'quantity', 2, 'unit_price', 1250, 'unit_cost', 700, 'bundle_id', premium, 'bundle_pieces', 22)
    )
  ));
  select string_agg(position || ':' || coalesce(product_id::text, '-') || ':' || coalesce(bundle_id::text, '-') || ':' || coalesce(bundle_pieces::text, '-'), ' ' order by position)
  into got from public.order_items where order_id = oid;
  if got <> format('0:%s:-:- 1:-:%s:22', regular, premium) then raise exception 'FAILED: save_order stored %', got; end if;

  -- From an app cached from before bundles: it sends no bundle fields, and only
  -- what it loaded (the bundle line has no product). The bundle line keeps its
  -- bundle and pieces, even after a line before it was removed.
  perform public.save_order(jsonb_build_object(
    'id', oid, 'ordered_on', '2026-12-17', 'customer', 'Ana', 'paid', true,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', null, 'product_name', 'bundles-test Premium', 'quantity', 3, 'unit_price', 1200, 'unit_cost', 700)
    )
  ));
  select string_agg(position || ':' || quantity || ':' || coalesce(bundle_id::text, '-') || ':' || coalesce(bundle_pieces::text, '-'), ' ' order by position)
  into got from public.order_items where order_id = oid;
  if got <> format('0:3:%s:22', premium) then raise exception 'FAILED: a cached app''s save stored %', got; end if;

  -- From the same cached app, a line with a product is a product line, not the bundle.
  perform public.save_order(jsonb_build_object(
    'id', oid, 'ordered_on', '2026-12-17', 'paid', true,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', null, 'product_name', 'bundles-test Premium', 'quantity', 3, 'unit_price', 1200, 'unit_cost', 700),
      jsonb_build_object('product_id', regular, 'product_name', 'bundles-test Premium', 'quantity', 1, 'unit_price', 46, 'unit_cost', 20)
    )
  ));
  select string_agg(position || ':' || coalesce(bundle_id::text, '-') || ':' || coalesce(bundle_pieces::text, '-'), ' ' order by position)
  into got from public.order_items where order_id = oid;
  if got <> format('0:%s:22 1:-:-', premium) then raise exception 'FAILED: a cached app''s product line became %', got; end if;

  -- This app taking a line out of a bundle: what it sends is what is stored.
  perform public.save_order(jsonb_build_object(
    'id', oid, 'ordered_on', '2026-12-17', 'paid', true,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', regular, 'product_name', 'bundles-test Regular candle', 'quantity', 1, 'unit_price', 46, 'unit_cost', 20, 'bundle_id', null, 'bundle_pieces', null)
    )
  ));
  select string_agg(coalesce(bundle_id::text, '-') || ':' || coalesce(bundle_pieces::text, '-'), ' ') into got from public.order_items where order_id = oid;
  if got <> '-:-' then raise exception 'FAILED: a product line sent by this app stored %', got; end if;

  -- A line cannot be a product and a bundle at once, and a bundle line knows its pieces.
  failed := false;
  begin
    perform public.save_order(jsonb_build_object('id', oid, 'ordered_on', '2026-12-17', 'paid', true, 'items', jsonb_build_array(
      jsonb_build_object('product_id', regular, 'product_name', 'x', 'quantity', 1, 'unit_price', 1, 'bundle_id', premium, 'bundle_pieces', 22))));
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a line with a product and a bundle was accepted'; end if;
  failed := false;
  begin
    perform public.save_order(jsonb_build_object('id', oid, 'ordered_on', '2026-12-17', 'paid', true, 'items', jsonb_build_array(
      jsonb_build_object('product_id', null, 'product_name', 'x', 'quantity', 1, 'unit_price', 1, 'bundle_id', premium, 'bundle_pieces', null))));
  exception when check_violation then failed := true;
  end;
  if not failed then raise exception 'FAILED: a bundle line with no pieces was accepted'; end if;

  -- Deleting a bundle takes its items with it; its sales stay, under its name, with their pieces.
  perform public.save_order(jsonb_build_object('id', oid, 'ordered_on', '2026-12-17', 'paid', true, 'items', jsonb_build_array(
    jsonb_build_object('product_id', null, 'product_name', 'bundles-test Premium', 'quantity', 2, 'unit_price', 1250, 'unit_cost', 700, 'bundle_id', premium, 'bundle_pieces', 22))));
  delete from public.bundles where id = premium;
  if exists (select 1 from public.bundle_items where bundle_id = premium) then raise exception 'FAILED: a deleted bundle left its items'; end if;
  select product_name || ':' || coalesce(bundle_id::text, '-') || ':' || bundle_pieces into got from public.order_items where order_id = oid;
  if got <> 'bundles-test Premium:-:22' then raise exception 'FAILED: a deleted bundle''s order line became %', got; end if;
  -- The catcher was only in that bundle: it can go now.
  delete from public.products where id = catcher;

  raise notice 'bundles: all checks passed';
end;
$$;

-- Signed out: no bundles at all.
reset role;
set local role anon;
do $$
declare failed boolean := false;
begin
  begin
    perform 1 from public.bundles;
  exception when insufficient_privilege then failed := true;
  end;
  if not failed then raise exception 'FAILED: anon could read bundles'; end if;
  raise notice 'bundles: anon is refused';
end;
$$;

-- Deleting the throwaway account removes its products and their bundles together
-- (NO ACTION is checked at the end of the statement). Only ever the test's own account.
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-4000-8000-0000000000ab') then
    perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000000ab', 'role', 'authenticated')::text, true);
    perform public.save_bundle(jsonb_build_object(
      'id', '00000000-0000-4000-8000-0000000000d9', 'name', 'bundles-test Left behind', 'selling_price', 1,
      'items', jsonb_build_array(jsonb_build_object('product_id', '00000000-0000-4000-8000-0000000000c1', 'quantity', 1))
    ));
    delete from auth.users where id = '00000000-0000-4000-8000-0000000000ab';
    if exists (select 1 from public.bundles where id = '00000000-0000-4000-8000-0000000000d9') then
      raise exception 'FAILED: deleting the account left a bundle';
    end if;
    raise notice 'bundles: deleting the account removes products and bundles together';
  end if;
end;
$$;

rollback;
