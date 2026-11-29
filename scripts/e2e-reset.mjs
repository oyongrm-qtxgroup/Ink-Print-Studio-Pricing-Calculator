// Removes the browser-test account and its photos so the tests can run again
// on a fresh project. Touches ONLY the account with the test email.
// Needs Supabase Management API access (SUPABASE_ACCESS_TOKEN, or the session proxy).
// Usage: NODE_USE_ENV_PROXY=1 node scripts/e2e-reset.mjs
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mpdfqgspemvikddgnudn.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_We_5rzIrO089hy8HAexZXQ_9Ir197sA";
const email = process.env.E2E_EMAIL ?? "e2e.owner@inkprint.test";
const password = process.env.E2E_PASSWORD ?? "e2e-password-1234";
if (!email.endsWith("@inkprint.test")) throw new Error("Refusing to reset a non-test account");

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await sb.auth.signInWithPassword({ email, password });
if (!error && data.user) {
  const uid = data.user.id;
  const folders = await sb.storage.from("product-photos").list(uid, { limit: 1000 });
  const paths = [];
  for (const f of folders.data ?? []) {
    const files = await sb.storage.from("product-photos").list(`${uid}/${f.name}`, { limit: 1000 });
    for (const x of files.data ?? []) paths.push(`${uid}/${f.name}/${x.name}`);
  }
  if (paths.length) await sb.storage.from("product-photos").remove(paths);
  console.log(`removed ${paths.length} test photos`);
  await sb.auth.signOut();
}
execFileSync("node", ["scripts/sb-query.mjs", "-e", `delete from auth.users where email = '${email.replace(/'/g, "''")}' returning email`], {
  stdio: "inherit",
});
