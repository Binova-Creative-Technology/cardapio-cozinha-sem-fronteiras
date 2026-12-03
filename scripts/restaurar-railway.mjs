// Restaura o backup do Supabase (só a Cozinha: tabelas csf_) num Postgres novo do Railway e
// envia as fotos para o bucket do Railway, trocando os links do Supabase por /api/fotos/<nome>.
//   node --env-file=.env.railway.local scripts/restaurar-railway.mjs backup-supabase-AAAA-MM-DD
// Precisa de RAILWAY_DB_URL (conexão pública do Postgres) e das BUCKET_* em .env.railway.local.
// Recusa rodar se o banco já tiver pedidos, para nunca sobrescrever dados reais.
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { armazenamentoBucket } from '../lib/armazenamento.js';

const pasta = process.argv[2];
if (!pasta) throw new Error('Informe a pasta do backup.');

// Separa o schema-public.sql em comandos: funções terminam em "$function$;", o resto em ";" no fim da linha.
const linhas = (await readFile(path.join(pasta, 'schema-public.sql'), 'utf8')).split('\n');
const comandos = [];
let atual = [];
for (const l of linhas) {
  if (!atual.length && (!l.trim() || l.startsWith('--'))) continue;
  atual.push(l);
  const fim = atual[0].startsWith('CREATE OR REPLACE FUNCTION') ? l.trim() === '$function$;' : l.trimEnd().endsWith(';');
  if (fim) { comandos.push(atual.join('\n')); atual = []; }
}
const schema = comandos.filter((c) =>
  c.startsWith('create extension') ||
  (c.includes('csf_') && !c.includes('enable row level security'))); // sem RLS: o PostgREST entra como dono

const db = new pg.Client({ connectionString: process.env.RAILWAY_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const { rows: [{ existe }] } = await db.query(`select to_regclass('public.csf_pedidos') is not null existe`);
if (existe && (await db.query('select 1 from csf_pedidos limit 1')).rowCount)
  throw new Error('O banco de destino já tem pedidos — não vou sobrescrever.');

await db.query('begin');
for (const c of schema) await db.query(c);
await db.query('set local session_replication_role = replica'); // ignora a ordem das FKs na carga

const arquivos = (await readdir(path.join(pasta, 'tabelas'))).filter((f) => f.startsWith('csf_'));
for (const f of arquivos) {
  const t = f.replace('.json', '');
  let dados = JSON.parse(await readFile(path.join(pasta, 'tabelas', f), 'utf8'));
  if (t === 'csf_pratos')
    dados = dados.map((p) => ({ ...p, foto: p.foto ? `/api/fotos/${p.foto.split('/').pop()}` : p.foto }));
  // overriding: os ids são "generated always as identity"; aqui mantemos os ids originais
  if (dados.length) await db.query(`insert into public."${t}" overriding system value select * from json_populate_recordset(null::public."${t}", $1)`, [JSON.stringify(dados)]);
  const { rows: [{ n }] } = await db.query(`select count(*)::int n from public."${t}"`);
  if (n !== dados.length) throw new Error(`${t}: esperava ${dados.length}, ficou ${n}`);
  console.log(`${t}: ${n} linhas`);
}
// ids continuam depois do maior restaurado
await db.query(`do $$ declare r record; begin
  for r in select c.relname t, a.attname col, pg_get_serial_sequence(format('public.%I', c.relname), a.attname) seq
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0
      and pg_get_serial_sequence(format('public.%I', c.relname), a.attname) is not null
  loop execute format('select setval(%L, coalesce((select max(%I) from public.%I), 0) + 1, false)', r.seq, r.col, r.t); end loop;
end $$`);
await db.query('commit');
await db.end();
console.log(`banco: ${schema.length} comandos de schema + ${arquivos.length} tabelas restauradas`);

const dirFotos = path.join(pasta, 'storage', 'csf-uploads');
const fotos = await readdir(dirFotos);
const tipos = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
let ok = 0;
for (const nome of fotos) {
  const { error } = await armazenamentoBucket.from().upload(nome, await readFile(path.join(dirFotos, nome)),
    { contentType: tipos[nome.split('.').pop().toLowerCase()] });
  if (error) console.log(`ERRO ${nome}: ${error.message}`); else ok++;
}
console.log(`fotos: ${ok} de ${fotos.length} enviadas`);
process.exitCode = ok === fotos.length ? 0 : 1;
