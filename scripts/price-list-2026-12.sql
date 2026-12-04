-- Her price list (December 2026), once, for the shop's one account.
--
-- 1. Moves what she already has out of Extras into its kind.
-- 2. Lists the rest of the price list without prices, for her to fill in on the
--    Materials page. Nothing is priced here: no made-up prices.
--
-- Run it only once the app that knows these kinds is live (it needs migration
-- 20261204010000_material_kinds.sql):
--   node scripts/sb-query.mjs scripts/price-list-2026-12.sql
-- Running it again changes nothing: no name is added twice and no price is touched.
--
-- Items on the list she already has, under her own names, are not added again:
--   Bond Paper            = Hard Copy Bondpaper - 70gsm
--   Glossy Photo Paper    = Glossy Paper 260 gsm
--   Glossy Sticker Paper  = Quaff Glossy Sticker 150 gsm
--   PVC Sheet             = PVC Direct Print
--   Wire-O Binding        = Wire O Binding
--   Laminating Film - 125 microns, Eyelet: the same names

update public.materials set category = 'lamination'
where category = 'extra' and lower(btrim(name)) = 'laminating film - 125 microns';

update public.materials set category = 'binding'
where category = 'extra' and lower(btrim(name)) = 'eyelet';

update public.materials set category = 'specialty'
where category = 'extra' and lower(btrim(name)) = 'pvc direct print';

insert into public.materials (user_id, name, category, pack_price, pack_size, paper_size)
select u.id, l.name, l.category, null, null, null
from auth.users u
cross join (
  values
    ('Matte Photo Paper', 'paper'),
    ('Vinyl Sticker Paper', 'paper'),
    ('RC Photo Paper', 'paper'),
    ('Magnetic Sheet', 'specialty'),
    ('Self-Adhesive Magnetic Sheet', 'specialty'),
    ('PET Sheet', 'specialty'),
    ('Sintra Board - 3 mm', 'specialty'),
    ('Sintra Board - 5 mm', 'specialty'),
    ('Laminating Film - 250 microns', 'lamination'),
    ('Cold Laminating Film - Glossy', 'lamination'),
    ('Cold Laminating Film - Matte', 'lamination'),
    ('Cold Laminating Film - Glittered', 'lamination'),
    ('Binder Ring', 'binding'),
    ('Keychain Ring', 'binding'),
    ('Double-Sided Tape', 'binding'),
    ('OPP Plastic', 'packaging'),
    ('Ziplock Plastic', 'packaging'),
    ('Thank You Card', 'packaging'),
    ('Packaging Backing Card', 'packaging'),
    ('Gift Box', 'packaging'),
    ('Bubble Wrap', 'packaging')
) as l (name, category)
-- Skip anything she already has, however it is spaced or punctuated.
where not exists (
  select 1 from public.materials m
  where m.user_id = u.id
    and regexp_replace(lower(m.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(l.name), '[^a-z0-9]', '', 'g')
)
on conflict do nothing;
