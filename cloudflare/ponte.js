// Ponte do Cloudflare (Worker "ponte-cozinha"): entrega os sites do Railway nos domínios oficiais.
// Existe porque os domínios ficaram presos no projeto da conta antiga do Railway e não podem ser ligados lá.
// O navegador continua no domínio oficial; o Worker busca a página no Railway por trás.
// Para voltar ao redirect: remover as rotas do Worker e reativar as Redirect Rules (ficaram desligadas).
const DESTINOS = {
  'restaurante.emporiosemfronteiras.com.br': 'app-production-e4a682a6.up.railway.app',
  'emporiosemfronteiras.com.br': 'site-production-afa6279b.up.railway.app',
  'www.emporiosemfronteiras.com.br': 'site-production-afa6279b.up.railway.app',
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const original = url.hostname;
    const destino = DESTINOS[original];
    if (!destino) return new Response('Not found', { status: 404 });

    url.hostname = destino;
    url.protocol = 'https:';
    const req = new Request(url, request); // mesmo método, cabeçalhos e corpo (pedidos, login, fotos)
    req.headers.set('x-forwarded-host', original);
    req.headers.set('x-forwarded-proto', 'https');

    // manual: um redirect do app volta para o navegador apontando para o domínio oficial
    const resp = await fetch(req, { redirect: 'manual' });
    const saida = new Response(resp.body, resp); // repassa em fluxo (tempo real do painel)
    const local = saida.headers.get('location');
    if (local) saida.headers.set('location', local.split('https://' + destino).join('https://' + original));
    return saida;
  },
};
