// Backup do banco Supabase pela string de conexão (DATABASE_URL em .env.supabase):
//   node --env-file=.env.supabase scripts/backup-banco.mjs
// Gera backup-supabase-AAAA-MM-DD/ com:
//   tabelas/<tabela>.json      dados de cada tabela do schema public
//   storage-metadados.json     lista de buckets e arquivos (storage.buckets / storage.objects)
//   restaurar-dados.sql        insere os dados de volta (rodar depois de criar as tabelas)
//   storage/<bucket>/...       todos os arquivos (fotos, logo) baixados pela URL pública
import pg from 'pg';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const conn = process.env.DATABASE_URL;
if (!conn) throw new Error('Falta DATABASE_URL no .env.supabase');
// usuário do pooler é "postgres.<ref>"; o Storage fica em https://<ref>.supabase.co
const ref = decodeURIComponent(new URL(conn).username).split('.')[1];
const db = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await db.connect();
const pasta = `backup-supabase-${new Date().toISOString().slice(0, 10)}`;
await mkdir(path.join(pasta, 'tabelas'), { recursive: true });
let erros = 0;

const { rows: tabelas } = await db.query(
  `select tablename from pg_tables where schemaname = 'public' order by tablename`);
let sql = '-- Rodar DEPOIS de criar as tabelas (schema.sql ou o dump do pg_dump --schema-only).\nset session_replication_role = replica;\n';
for (const { tablename: t } of tabelas) {
  // json_agg preserva os tipos do Postgres (datas, numeric, jsonb) para o json_populate_recordset
  const { rows: [{ dados }] } = await db.query(`select coalesce(json_agg(x), '[]'::json)::text dados from public."${t}" x`);
  const n = JSON.parse(dados).length;
  await writeFile(path.join(pasta, 'tabelas', `${t}.json`), JSON.stringify(JSON.parse(dados), null, 2));
  if (n) sql += `insert into public."${t}" overriding system value select * from json_populate_recordset(null::public."${t}", '${dados.replaceAll("'", "''")}') on conflict do nothing;\n`;
  console.log(`${t}: ${n} linhas`);
}
sql += `-- acerta todas as sequências (ids) para continuar depois do maior id restaurado
do $$ declare r record; begin
  for r in select c.relname t, a.attname col, pg_get_serial_sequence(format('public.%I', c.relname), a.attname) seq
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0
      and pg_get_serial_sequence(format('public.%I', c.relname), a.attname) is not null
  loop execute format('select setval(%L, coalesce((select max(%I) from public.%I), 0) + 1, false)', r.seq, r.col, r.t); end loop;
end $$;
set session_replication_role = origin;\n`;
await writeFile(path.join(pasta, 'restaurar-dados.sql'), sql);

const { rows: buckets } = await db.query('select * from storage.buckets order by id');
const { rows: objetos } = await db.query('select * from storage.objects order by bucket_id, name');
await writeFile(path.join(pasta, 'storage-metadados.json'), JSON.stringify({ buckets, objetos }, null, 2));
await db.end();

let baixados = 0;
for (const o of objetos) {
  const r = await fetch(`https://${ref}.supabase.co/storage/v1/object/public/${o.bucket_id}/${o.name.split('/').map(encodeURIComponent).join('/')}`);
  if (!r.ok) { console.log(`ERRO ${o.bucket_id}/${o.name}: HTTP ${r.status}`); erros++; continue; }
  const destino = path.join(pasta, 'storage', o.bucket_id, ...o.name.split('/'));
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, Buffer.from(await r.arrayBuffer()));
  baixados++;
}
console.log(`storage: ${baixados} de ${objetos.length} arquivos`);
console.log(erros ? `\nTerminou com ${erros} erro(s) — veja acima.` : `\nBackup completo em ${pasta}/`);
process.exitCode = erros ? 1 : 0;
