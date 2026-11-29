// Run SQL against the project through the Supabase Management API.
// Usage: node scripts/sb-query.mjs <file.sql | -e "sql"> [--record <version> <name>]
// Needs a Supabase access token for api.supabase.com (injected by the session proxy here,
// or set SUPABASE_ACCESS_TOKEN when running elsewhere).
import fs from "node:fs";

const ref = process.env.SUPABASE_PROJECT_REF ?? "mpdfqgspemvikddgnudn";
const args = process.argv.slice(2);
let sql;
if (args[0] === "-e") sql = args[1];
else sql = fs.readFileSync(args[0], "utf8");

const recordIdx = args.indexOf("--record");
if (recordIdx >= 0) {
  const version = args[recordIdx + 1];
  const name = args[recordIdx + 2];
  const esc = (s) => s.replace(/'/g, "''");
  sql += `
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${esc(version)}', '${esc(name)}', array['${esc(sql)}'])
on conflict (version) do nothing;`;
}

const headers = { "Content-Type": "application/json" };
if (process.env.SUPABASE_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`;
const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers,
  body: JSON.stringify({ query: sql }),
});
const text = await res.text();
console.log(res.status, text.slice(0, 4000));
if (!res.ok) process.exit(1);
