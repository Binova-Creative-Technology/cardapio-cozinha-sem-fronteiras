import QRCode from 'qrcode';
import { requireAuth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { gruposDosPratos } from '@/lib/opcoes';
import { getConfig } from '@/lib/config';
import { montarHtmlCardapio } from '@/lib/cardapio-impressao';

export const dynamic = 'force-dynamic';

// Pequenos acertos só para o papel (nada muda no sistema)
const acerta = (s) =>
  String(s || '')
    .trim()
    .replace(/^Salgados arabes$/i, 'Salgados Árabes')
    .replace(/^Pão sirio$/i, 'Pão Sírio');
const comUnidade = (peso) => (/^\d+([.,]\d+)?$/.test(String(peso || '').trim()) ? `${String(peso).trim()}g` : peso);

// Cardápio completo para imprimir, só para quem está logado no painel.
// Inclui TODOS os pratos e opções, mesmo os desativados.
export async function GET(request) {
  const naoAutenticado = await requireAuth();
  if (naoAutenticado) return naoAutenticado;

  const db = supabaseAdmin();
  const { data: categorias, error: erroCat } = await db.from('csf_categorias').select('id, nome').order('ordem').order('id');
  if (erroCat) return Response.json({ erro: erroCat.message }, { status: 500 });
  const { data: pratos, error: erroPratos } = await db
    .from('csf_pratos')
    .select('id, categoria_id, nome, descricao, preco, foto, peso, quantidade, observacao')
    .order('ordem')
    .order('id');
  if (erroPratos) return Response.json({ erro: erroPratos.message }, { status: 500 });
  const grupos = await gruposDosPratos(pratos.map((p) => p.id));

  const nomeLoja = (await getConfig('nome_loja')) || 'Cozinha Sem Fronteiras';
  // logo cadastrado no painel; se não houver, usa o arquivo do logo que vai junto com o sistema
  const logoUrl = (await getConfig('logo_url')) || '/logo-cozinha.jpeg';
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || `https://${host}`).replace(/\/+$/, '');
  const qrSvg = await QRCode.toString(site + '/cardapio', {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const lista = categorias.map((c) => ({
    nome: acerta(c.nome),
    pratos: pratos
      .filter((p) => p.categoria_id === c.id)
      .map((p) => ({ ...p, nome: acerta(p.nome), peso: comUnidade(p.peso), grupos: grupos[p.id] || [] })),
  }));

  return new Response(montarHtmlCardapio({ categorias: lista, nome: nomeLoja, qrSvg, logoUrl }), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
