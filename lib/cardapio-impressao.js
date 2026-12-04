// Página do cardápio para IMPRIMIR (A4): uma categoria por página, pratos um embaixo do outro
// (foto de um lado, descrição do outro). Mostra TODOS os pratos e opções, até os desativados.
const POR_PAGINA = 5;

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const preco = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');

function opcoesHtml(p) {
  return (p.grupos || [])
    .map((g) => {
      if (!g.opcoes.length) return '';
      const lista = g.opcoes
        .map((o) => esc(String(o.nome).trim()) + (o.precoAdicional > 0 ? ` (+ ${preco(o.precoAdicional)})` : ''))
        .join(' · ');
      return `<div class="opc"><b>${esc(g.nome)}${g.tipo === 'unica' ? ' (escolha 1)' : ''}:</b> ${lista}</div>`;
    })
    .join('');
}

function cartao(p, solo) {
  const meta = [p.peso, p.quantidade].filter(Boolean).map(esc).join(' · ');
  return `<article class="prato${solo ? ' solo' : ''}">
    <div class="foto">${p.foto ? `<img src="${esc(p.foto)}" alt="">` : '<div class="sem-foto">CSF</div>'}</div>
    <div class="info">
      <div class="linha"><h3>${esc(String(p.nome).trim())}</h3><span class="preco">${preco(p.preco)}</span></div>
      ${p.descricao ? `<p class="desc">${esc(p.descricao)}</p>` : ''}
      ${meta ? `<p class="meta">${meta}</p>` : ''}
      ${p.observacao ? `<p class="obs">${esc(p.observacao)}</p>` : ''}
      ${opcoesHtml(p)}
    </div>
  </article>`;
}

// categorias: [{ nome, pratos: [{ nome, descricao, preco, foto, peso, quantidade, observacao, grupos }] }]
export function montarHtmlCardapio({ categorias, nome, qrSvg, logoUrl }) {
  const paginas = [];
  for (const c of categorias) {
    if (!c.pratos.length) continue;
    const n = c.pratos.length;
    const qtd = Math.ceil(n / POR_PAGINA);
    const tam = Math.ceil(n / qtd);
    for (let i = 0; i < qtd; i++) {
      const grupo = c.pratos.slice(i * tam, (i + 1) * tam);
      const titulo = esc(String(c.nome).trim()) + (i > 0 ? ' <small>(continuação)</small>' : '');
      paginas.push(`<div class="acao"><button type="button" onclick="imprimirSo(this)">Imprimir só esta página</button></div>\n      <section class="pg">
        <h2>${titulo}</h2>
        <div class="lista">${grupo.map((p) => cartao(p, grupo.length === 1)).join('')}</div>
        <div class="rodape">${esc(nome)} — Os valores não incluem a taxa de serviço de 10%.</div>
      </section>`);
    }
  }

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cardápio — ${esc(nome)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@500;600;700&family=Onest:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
@page { size: 210mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root { --vinho:#520B0D; --vinho2:#730F10; --marca:#A3352B; --ouro:#E2B458; --ouro-suave:#F2D99C; --tinta:#1E1513; --tinta2:#4A3F3C; --linha:#DCD0C6; --papel:#FBF8F4; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Onest', 'Segoe UI', Arial, sans-serif; color: var(--tinta); background: #888; }
.barra { position: sticky; top: 0; z-index: 10; background: #222; color: #fff; padding: 10px 16px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; font-size: 14px; }
.barra button { background: var(--ouro); color: #33070A; border: 0; border-radius: 8px; padding: 10px 18px; font-weight: 700; font-size: 15px; cursor: pointer; }
.folha { width: 210mm; margin: 12px auto; }
.acao { margin: 22px 0 6px; text-align: center; }
.acao button { background: #fff; color: #333; border: 1px solid #bbb; border-radius: 8px; padding: 6px 14px; font-size: 13px; cursor: pointer; }
.capa, .pg { box-shadow: 0 2px 12px rgba(0,0,0,.35); }
.capa, .pg { width: 210mm; height: 296.5mm; page-break-after: always; break-after: page; overflow: hidden; position: relative; }
.capa { background: radial-gradient(circle at 50% 30%, var(--vinho2), var(--vinho) 60%, #33070A); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: space-between; padding: 26mm 20mm 20mm; text-align: center; }
.capa::before { content: ''; position: absolute; inset: 10mm; border: 0.6mm solid var(--ouro); border-radius: 3mm; opacity: .8; }
.capa::after { content: ''; position: absolute; inset: 12.5mm; border: 0.2mm solid var(--ouro-suave); border-radius: 2mm; opacity: .5; }
.capa > * { position: relative; z-index: 1; }
.capa .topo { font-family: 'Alexandria', sans-serif; letter-spacing: 6px; text-transform: uppercase; font-size: 11pt; color: var(--ouro); margin-top: 10mm; }
.capa h1 { font-family: 'Alexandria', sans-serif; font-weight: 700; font-size: 44pt; line-height: 1.1; margin: 8mm 0 6mm; }
.capa .logo { display: block; width: 150mm; max-width: 100%; height: auto; margin: 0 auto 8mm; border-radius: 4mm; border: 0.5mm solid var(--ouro); }
.capa .filete { width: 40mm; height: 0.8mm; background: var(--ouro); margin: 0 auto 8mm; }
.capa .sub { font-size: 15pt; color: var(--ouro-suave); letter-spacing: 3px; text-transform: uppercase; }
.capa .qr { background: #fff; padding: 4mm 4mm 3mm; border-radius: 3mm; display: inline-block; color: #000; }
.capa .qr svg { width: 44mm; height: 44mm; display: block; shape-rendering: crispEdges; }
.capa .qr small { display: block; width: 44mm; margin-top: 2mm; font-size: 8.5pt; line-height: 1.25; font-weight: 700; text-align: center; }
.pg { padding: 14mm 14mm 16mm; display: flex; flex-direction: column; background: #fff; }
.folha .pg:last-child { page-break-after: auto; break-after: auto; }
.pg h2 { font-family: 'Alexandria', sans-serif; font-weight: 600; font-size: 21pt; color: var(--vinho); text-transform: uppercase; letter-spacing: 3px; display: flex; align-items: center; justify-content: center; gap: 5mm; margin-bottom: 7mm; text-align: center; }
.pg h2::before, .pg h2::after { content: ''; flex: 1; height: 0.4mm; background: var(--ouro); }
.pg h2 small { font-size: 10pt; letter-spacing: 1px; color: var(--tinta2); text-transform: none; font-weight: 500; }
.lista { display: flex; flex-direction: column; gap: 5mm; flex: 1; }
.prato { display: flex; flex-direction: row; border: 0.3mm solid var(--linha); border-radius: 3mm; overflow: hidden; background: var(--papel); min-height: 42mm; flex: 0 0 auto; }
.foto { width: 58mm; flex: none; background: #eee; overflow: hidden; position: relative; }
.foto img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.sem-foto { position: absolute; inset: 0; background: linear-gradient(135deg, var(--vinho2), var(--vinho)); color: var(--ouro); font-family: 'Alexandria', sans-serif; font-weight: 700; font-size: 24pt; letter-spacing: 6px; display: flex; align-items: center; justify-content: center; }
.info { padding: 4mm 5mm; flex: 1; display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.linha { display: flex; justify-content: space-between; align-items: flex-start; gap: 4mm; }
h3 { font-family: 'Alexandria', sans-serif; font-weight: 600; font-size: 12.5pt; line-height: 1.2; color: var(--tinta); }
.preco { font-weight: 700; color: var(--marca); font-size: 13pt; white-space: nowrap; }
.desc { margin-top: 2mm; font-size: 9.8pt; line-height: 1.4; color: var(--tinta2); }
.meta { margin-top: 2mm; font-size: 9pt; font-weight: 600; color: var(--vinho2); }
.obs { margin-top: 2mm; font-size: 9pt; font-style: italic; color: var(--marca); }
.opc { margin-top: 2mm; font-size: 8.8pt; line-height: 1.4; color: var(--tinta2); }
.prato.solo { min-height: 120mm; }
.prato.solo .foto { width: 85mm; }
.prato.solo h3, .prato.solo .preco { font-size: 15pt; }
.prato.solo .desc, .prato.solo .opc { font-size: 10.5pt; }
.rodape { position: absolute; left: 14mm; right: 14mm; bottom: 7mm; text-align: center; font-size: 8pt; color: var(--tinta2); border-top: 0.3mm solid var(--linha); padding-top: 2mm; }
@media print { html, body { width: 210mm; margin: 0; padding: 0; } body { background: #fff; } .barra, .acao { display: none !important; } .folha { margin: 0; } .capa, .pg { box-shadow: none; } body.so .capa:not(.alvo), body.so .pg:not(.alvo) { display: none !important; } }
@media screen and (max-width: 800px) { .folha { zoom: 0.45; } }
</style></head><body>
<div class="barra"><button type="button" onclick="window.print()">Imprimir / Salvar em PDF</button>
<span>Na janela que abrir: tamanho do papel <b>A4</b>, margens <b>Nenhuma</b>, escala <b>100%</b> e marque <b>Gráficos de plano de fundo</b>.</span></div>
<div class="folha">
<div class="acao"><button type="button" onclick="imprimirSo(this)">Imprimir só a capa</button></div>\n<div class="capa">
  <div class="topo">Bem-vindo</div>
  <div>
    ${logoUrl ? `<img class="logo" src="${esc(logoUrl)}" alt="${esc(nome)}">` : `<h1>${esc(nome)}</h1>`}
    <div class="filete"></div>
    <div class="sub">Cardápio</div>
  </div>
  <div class="qr">${qrSvg}<small>Aponte a câmera</small></div>
</div>
${paginas.join('\n')}
</div>
<script>
// Imprime só a página (ou a capa) que está logo abaixo do botão clicado
function imprimirSo(botao) {
  var alvo = botao.parentElement.nextElementSibling;
  alvo.classList.add('alvo');
  document.body.classList.add('so');
  window.onafterprint = function () {
    alvo.classList.remove('alvo');
    document.body.classList.remove('so');
  };
  window.print();
}
</script>
</body></html>`;
}
