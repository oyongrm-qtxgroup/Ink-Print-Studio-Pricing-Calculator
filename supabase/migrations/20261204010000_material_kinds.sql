-- Her price list's kinds of material, and materials listed before they are priced.
-- Additive: the app before this change never sees a row that uses either, so this
-- can be applied before the matching app is deployed.

-- Kinds: Paper & Stickers, Specialty Materials, Lamination & Finishing,
-- Binding & Accessories, Packaging, and Extras for anything else.
alter table public.materials drop constraint if exists materials_category_check;
alter table public.materials add constraint materials_category_check
  check (category in ('paper', 'specialty', 'lamination', 'binding', 'packaging', 'extra'));

-- A material on her list can wait for its price: pack price and pack size are
-- both missing until she adds them, and the app uses it nowhere until then.
alter table public.materials alter column pack_price drop not null;
alter table public.materials alter column pack_size drop not null;
alter table public.materials drop constraint if exists materials_priced_together;
alter table public.materials add constraint materials_priced_together
  check ((pack_price is null) = (pack_size is null));

-- Paper needs its sheet size once it has a price (a listed paper gets its size
-- with its price). Specialty sheets that go through the printer may have one too.
alter table public.materials drop constraint if exists materials_check;
alter table public.materials drop constraint if exists materials_paper_size_when_priced;
alter table public.materials add constraint materials_paper_size_when_priced
  check (category <> 'paper' or paper_size is not null or pack_price is null);
