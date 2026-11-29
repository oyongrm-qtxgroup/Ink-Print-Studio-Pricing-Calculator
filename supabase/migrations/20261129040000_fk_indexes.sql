-- Covering indexes for the composite (id, user_id) foreign keys, replacing
-- the single-column ones added in the first migration.
drop index if exists public.product_parts_product_idx;
drop index if exists public.product_parts_material_idx;
drop index if exists public.products_printer_idx;
drop index if exists public.products_template_idx;

create index ink_rates_printer_user_idx on public.ink_rates (printer_id, user_id);
create index product_parts_product_user_idx on public.product_parts (product_id, user_id, position);
create index product_parts_material_user_idx on public.product_parts (material_id, user_id);
create index product_photos_product_user_idx on public.product_photos (product_id, user_id);
create index products_template_user_idx on public.products (from_template_id, user_id);
create index products_printer_user_idx on public.products (printer_id, user_id);
