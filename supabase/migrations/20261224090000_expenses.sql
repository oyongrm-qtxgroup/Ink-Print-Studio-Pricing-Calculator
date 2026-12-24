-- Expenses: money that went out, so the Sales tab can show what is left.
--
-- She logs what she spends for the shop, and money she sends to someone or uses
-- for herself. Money left = collected on orders - shop expenses - personal; the
-- app works it out, so nothing is stored here but the expenses themselves.
--
-- * type: shop or personal. A shop expense has a kind (materials, packaging,
--   bills, delivery, equipment, ads, other); a personal one never does.
-- * spent_on: the day it was spent, on her own calendar (the app sends it).
-- * note, paid_to, paid_with: what it was for, who got it and how it was paid.
--   All optional, and empty is null, never a blank text.
--
-- Additive: no other table changes, and profit is not touched. The app shows
-- expenses only once it can read this table, so the two can go live in either
-- order. Running it again changes nothing.

create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type       text not null check (type in ('shop', 'personal')),
  -- NaN counts as more than 0, so it is refused by name.
  amount     numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  spent_on   date not null,
  kind       text check (kind in ('materials', 'packaging', 'bills', 'delivery', 'equipment', 'ads', 'other')),
  note       text check (length(note) <= 120 and btrim(note) <> ''),
  paid_to    text check (length(paid_to) <= 80 and btrim(paid_to) <> ''),
  paid_with  text check (paid_with in ('cash', 'gcash', 'bank', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A shop expense always has a kind, a personal one never.
  constraint expenses_kind_for_shop_check check ((type = 'shop') = (kind is not null))
);
create index if not exists expenses_user_idx on public.expenses (user_id, spent_on desc);

alter table public.expenses enable row level security;
revoke all on public.expenses from anon;
grant select, insert, update, delete on public.expenses to authenticated;
drop policy if exists expenses_owner on public.expenses;
create policy expenses_owner on public.expenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists expenses_touch on public.expenses;
create trigger expenses_touch before update on public.expenses
  for each row execute function public.touch_updated_at();
