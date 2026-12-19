/* Ponte para o Substack do Estratégia Bitcoin (Cloudflare Pages Function, em /api/substack).
   O Substack às vezes responde 403 aos servidores do GitHub, onde roda o robô (scripts/montar_site.py). Esta função
   roda na rede da Cloudflare e busca só dois endereços fixos do nosso Substack: o feed e o mapa do site.
   Não é um proxy aberto: qualquer outro pedido volta 400. A resposta boa fica 15 minutos no cache da Cloudflare.
   Uso: /api/substack?r=feed  ou  /api/substack?r=sitemap */
const ORIGEM = "https://estrategiabitcoin.substack.com";
const PERMITIDOS = { feed: "/feed", sitemap: "/sitemap.xml" };

export async function onRequestGet({ request }) {
  const r = new URL(request.url).searchParams.get("r") || "feed";
  const caminho = PERMITIDOS[r];
  if (!caminho) {
    return new Response("Use r=feed ou r=sitemap.", { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  /* O Substack limita pedidos vindos da rede da Cloudflare (429) de forma intermitente: até 5 tentativas,
     com uma pausa curta entre elas. Só a resposta boa fica 15 minutos no cache. */
  let resp = null, ultimo = "sem resposta";
  for (let i = 0; i < 5; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 1200 * i));
    try {
      const r = await fetch(ORIGEM + caminho, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; EstrategiaBitcoinSite/1.0; +https://estrategiabitcoin.com.br)",
          "Accept": "application/rss+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 900, "300-599": 0 } },
      });
      if (r.ok) { resp = r; break; }
      ultimo = String(r.status);
    } catch (e) {
      ultimo = "erro de rede";
    }
  }
  if (!resp) {
    return new Response("O Substack respondeu " + ultimo + ".", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(resp.body, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
