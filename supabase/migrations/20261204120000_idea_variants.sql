-- Other versions of an idea she likes: the same product in other colors or
-- styles, or a cheaper or fancier take. A version is an idea of its own (with
-- its own recipe, pictures and guide) that points at the idea it came from.
-- Additive: until the app uses these columns, nothing reads or writes them.

alter table public.ideas add column if not exists variant_of uuid;
alter table public.ideas add column if not exists variant_label text;

alter table public.ideas drop constraint if exists ideas_variant_label_length;
alter table public.ideas add constraint ideas_variant_label_length
  check (variant_label is null or char_length(variant_label) <= 60);

-- A version belongs to an idea of the same person. If that idea is ever
-- deleted, its versions stay as ideas of their own.
alter table public.ideas drop constraint if exists ideas_variant_of_fkey;
alter table public.ideas add constraint ideas_variant_of_fkey
  foreign key (variant_of, user_id) references public.ideas (id, user_id) on delete set null (variant_of);

create index if not exists ideas_variant_of_idx on public.ideas (variant_of, user_id) where variant_of is not null;
