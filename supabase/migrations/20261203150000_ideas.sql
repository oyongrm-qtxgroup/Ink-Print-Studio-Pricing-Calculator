-- Season Studio: product ideas for the seasons and for what she is asked to make.
--
-- * seasons: her changes to the built-in seasons (a date she checked for one
--   year, a season she does not sell for, a note on what sells) and her own
--   occasions. The built-in seasons themselves are rules in the app
--   (lib/seasons.ts), worked out for any year, so nothing here is per year
--   unless she checked a date. suggested rows are occasions the AI noticed
--   were missing; they stay off her map until she adds them.
-- * ideas: each idea the AI wrote, with its recipe (parts, sheets, minutes,
--   never a price), its guide once she opens it, and its drawings as cleaned
--   SVG code. Prices and profit are worked out in the app from her library
--   every time, so they follow her prices.
-- * ai_usage: what each AI call cost, in US dollars, for the monthly meter.
--   Kept when an idea is deleted, so the month's spend stays true.
-- * settings.ai_monthly_limit: her monthly AI spending limit, in US dollars.
--
-- Everything here is additive.

alter table public.settings
  add column ai_monthly_limit numeric(8, 2) not null default 60
  check (ai_monthly_limit between 0 and 1000);

create table public.seasons (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key        text not null check (key ~ '^[a-z0-9-]{1,60}$'),
  name       text check (name is null or length(btrim(name)) between 1 and 80),
  off        boolean not null default false,
  suggested  boolean not null default false,
  start_md   text check (start_md ~ '^[01][0-9]-[0-3][0-9]$'),
  end_md     text check (end_md ~ '^[01][0-9]-[0-3][0-9]$'),
  -- {"2027": {"start": "2027-06-07", "end": null}}: dates she checked for particular years.
  dates      jsonb check (dates is null or jsonb_typeof(dates) = 'object'),
  note       text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key)
);

create table public.ideas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Ideas made by one request share a batch.
  batch_id    uuid not null,
  source      text not null check (source in ('season', 'ask')),
  season_key  text check (season_key is null or season_key ~ '^[a-z0-9-]{1,60}$'),
  season_year integer check (season_year is null or season_year between 2000 and 2200),
  -- What she was asked for (source 'ask').
  ask         jsonb check (ask is null or jsonb_typeof(ask) = 'object'),
  position    integer not null default 0 check (position >= 0),
  title       text not null check (length(btrim(title)) between 1 and 120),
  pitch       text not null default '' check (length(pitch) <= 600),
  buyers      text not null default '' check (length(buyers) <= 300),
  look        text not null default '' check (length(look) <= 600),
  colors      jsonb not null default '[]'::jsonb check (jsonb_typeof(colors) = 'array'),
  difficulty  text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  order_size  integer not null default 1 check (order_size between 1 and 100000),
  recipe      jsonb not null check (jsonb_typeof(recipe) = 'object'),
  kit         jsonb check (kit is null or jsonb_typeof(kit) = 'object'),
  drawings    jsonb not null default '{}'::jsonb check (jsonb_typeof(drawings) = 'object'),
  status      text not null default 'new' check (status in ('new', 'kept', 'dismissed', 'made')),
  -- The product she made from it, if any.
  product_id  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (product_id, user_id) references public.products (id, user_id) on delete set null (product_id)
);
create index ideas_user_season_idx on public.ideas (user_id, season_key, season_year);
create index ideas_user_created_idx on public.ideas (user_id, created_at desc);
create index ideas_batch_idx on public.ideas (batch_id, position);
create index ideas_product_user_idx on public.ideas (product_id, user_id);

create table public.ai_usage (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purpose       text not null check (purpose in ('scan', 'ideas', 'kit', 'drawing')),
  model         text not null check (length(model) <= 80),
  input_tokens  integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens  integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  usd           numeric(10, 4) not null default 0 check (usd >= 0),
  -- No foreign key: the spend stays when the idea is deleted.
  idea_id       uuid,
  created_at    timestamptz not null default now()
);
create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

alter table public.seasons enable row level security;
alter table public.ideas enable row level security;
alter table public.ai_usage enable row level security;
revoke all on public.seasons from anon;
revoke all on public.ideas from anon;
revoke all on public.ai_usage from anon;
grant select, insert, update, delete on public.seasons to authenticated;
grant select, insert, update, delete on public.ideas to authenticated;
-- The meter only ever grows: rows are added, never changed or removed.
grant select, insert on public.ai_usage to authenticated;
grant usage on sequence public.ai_usage_id_seq to authenticated;

create policy seasons_owner on public.seasons for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ideas_owner on public.ideas for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_usage_owner_read on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_usage_owner_add on public.ai_usage for insert to authenticated
  with check (user_id = (select auth.uid()));

create trigger seasons_touch before update on public.seasons
  for each row execute function public.touch_updated_at();
create trigger ideas_touch before update on public.ideas
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- set_idea_drawing: stores one drawing without touching the others, so
-- drawings made at the same time never overwrite each other.
-- Runs as the caller, so row level security still applies.
-- ---------------------------------------------------------------------------
create or replace function public.set_idea_drawing(idea uuid, kind text, value jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if kind not in ('sketch', 'mockup', 'steps', 'template', 'post') then
    raise exception 'Unknown drawing' using errcode = '22023';
  end if;
  update public.ideas
     set drawings = jsonb_set(coalesce(drawings, '{}'::jsonb), array[kind], value, true)
   where id = idea;
end;
$$;

revoke all on function public.set_idea_drawing(uuid, text, jsonb) from public, anon;
grant execute on function public.set_idea_drawing(uuid, text, jsonb) to authenticated;
