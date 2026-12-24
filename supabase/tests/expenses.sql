-- Checks for 20261224090000_expenses.sql: what an expense may hold, saving the
-- same one twice, that each account sees only its own, and that anon sees none.
--
-- Run it against a LOCAL database that has every migration, never production:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/expenses.sql
-- It runs in one transaction and rolls everything back. It uses the app's one
-- account if there is one (or makes one), as that account, so row security
-- applies. Any failed check stops it with "FAILED: ...".

begin;

-- The app has one account; make a throwaway one only when there is none.
insert into auth.users (id, instance_id, aud, role, email)
select '00000000-0000-4000-8000-0000000000ae', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'expenses-test@example.test'
where not exists (select 1 from auth.users);

select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) is not null as signed_in
from auth.users order by created_at limit 1;

set local role authenticated;

do $$
declare
  shop uuid := '00000000-0000-4000-8000-0000000000e1';
  gift uuid := '00000000-0000-4000-8000-0000000000e2';
  bad text;
  refused boolean;
  n integer;
begin
  insert into public.expenses (id, type, amount, spent_on, kind, note, paid_with) values (shop, 'shop', 850.25, '2026-12-22', 'materials', 'Photo paper', 'gcash');
  insert into public.expenses (id, type, amount, spent_on, paid_to, paid_with) values (gift, 'personal', 200, '2026-12-23', 'Someone', 'gcash');
  if (select user_id from public.expenses where id = shop) is distinct from auth.uid() then raise exception 'FAILED: the expense is not hers'; end if;

  -- Saving again (a retry, or a change) replaces it: never a second one.
  insert into public.expenses (id, type, amount, spent_on, kind) values (shop, 'shop', 900, '2026-12-22', 'bills')
  on conflict (id) do update set amount = excluded.amount, kind = excluded.kind;
  select count(*) into n from public.expenses where id = shop and amount = 900 and kind = 'bills';
  if n <> 1 then raise exception 'FAILED: saving twice'; end if;

  -- What it refuses. Each is one insert that must break a check.
  foreach bad in array array[
    $q$('shop', 0, '2026-12-22', 'bills', null, null, null)$q$,
    $q$('shop', 0.004, '2026-12-22', 'bills', null, null, null)$q$,
    $q$('shop', -5, '2026-12-22', 'bills', null, null, null)$q$,
    $q$('shop', 'NaN', '2026-12-22', 'bills', null, null, null)$q$,
    $q$('shop', 5, '2026-12-22', null, null, null, null)$q$,
    $q$('personal', 5, '2026-12-22', 'bills', null, null, null)$q$,
    $q$('gift', 5, '2026-12-22', null, null, null, null)$q$,
    $q$('shop', 5, '2026-12-22', 'rent', null, null, null)$q$,
    $q$('shop', 5, '2026-12-22', 'bills', '  ', null, null)$q$,
    $q$('shop', 5, '2026-12-22', 'bills', repeat('x', 121), null, null)$q$,
    $q$('shop', 5, '2026-12-22', 'bills', 'x' || repeat(' ', 120), null, null)$q$,
    $q$('shop', 5, '2026-12-22', 'bills', null, repeat('x', 81), null)$q$,
    $q$('shop', 5, '2026-12-22', 'bills', null, null, 'card')$q$
  ]
  loop
    refused := false;
    begin
      execute 'insert into public.expenses (type, amount, spent_on, kind, note, paid_to, paid_with) values ' || bad;
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'FAILED: accepted %', bad; end if;
  end loop;
  refused := false;
  begin
    insert into public.expenses (type, amount, kind) values ('shop', 5, 'bills');
  exception when not_null_violation then refused := true;
  end;
  if not refused then raise exception 'FAILED: accepted an expense with no date'; end if;

  -- She cannot log one for another account.
  refused := false;
  begin
    insert into public.expenses (user_id, type, amount, spent_on, kind) values ('00000000-0000-4000-8000-0000000000af', 'shop', 5, '2026-12-22', 'bills');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'FAILED: logged an expense for another account'; end if;

  raise notice 'expenses: all checks passed';
end;
$$;

-- Another account sees none of hers, and can change or delete none.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000af","role":"authenticated"}', true) is not null as other_account;
do $$
declare n integer;
begin
  if exists (select 1 from public.expenses) then raise exception 'FAILED: another account reads her expenses'; end if;
  update public.expenses set amount = 1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: another account changed her expenses'; end if;
  delete from public.expenses;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: another account deleted her expenses'; end if;
  raise notice 'expenses: another account is kept out';
end;
$$;

-- Signed out: no expenses at all.
reset role;
set local role anon;
do $$
declare refused boolean := false;
begin
  begin
    perform 1 from public.expenses;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'FAILED: anon could read expenses'; end if;
  raise notice 'expenses: anon is refused';
end;
$$;

rollback;
