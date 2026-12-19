/* Plataforma · /paineis/#<id>: os painéis em grade, como os dashboards do Glassnode Studio.
   Cada painel junta várias métricas do catálogo (assets/pro/catalogo.js) em cartões de gráfico interativo.
   Visitante: últimos 12 meses e o convite da conta grátis. Conta grátis: histórico inteiro. EB Pro: tudo, dia a dia.
   Métrica do Pro para quem não assina: o cartão aparece borrado, com o convite, no mesmo lugar (paywall). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, CAT = window.EBCAT;
  var box = document.getElementById("paineis-box");
  if(!box) return;
  var RAIZ = (window.EBPL && window.EBPL.raiz) || EB.raiz;

  var PAINEIS = {
    ciclo: {grupo:"On-chain", titulo:"Ciclo e Escala de Richter", desc:"Onde o preço está em relação ao custo médio de todas as moedas, a régua da Escala de Richter, e os níveis de custo de quem chegou agora e de quem segura há tempo.", m:["mvrv", "realizado", "custos", "tmm", "bandas", "zscore", "osc", "mvrv-pct", "tempo-zona", "delta"]},
    lucro: {grupo:"On-chain", titulo:"Lucro, prejuízo e holders", desc:"Quanto do mercado está no lucro, se as moedas trocam de mãos com lucro ou prejuízo e há quanto tempo cada parte da oferta está parada.", m:["ondas", "nupl", "lucro", "rcv", "realizado", "lucro-prejuizo", "nrpl", "lp-razao", "termocap", "moedas-antigas"]},
    holders: {grupo:"On-chain", titulo:"Holders e SOPR", desc:"Quem está vendendo e com que lucro: o SOPR de quem chegou agora e de quem segura há tempo, as moedas antigas voltando a circular, quanto cada grupo guarda e o mapa de custo do mercado.", m:["sopr", "sopr-coortes", "cdd", "oferta-coortes", "vida", "lucro-coortes", "urpd", "sth-mvrv", "lth-mvrv", "nupl-coortes", "rp-idades", "asopr", "dormencia", "reserve-risk", "rhodl", "carteiras", "baleias", "inteiros"]},
    rede: {grupo:"On-chain", titulo:"Rede e mineração", desc:"Uso da rede e a saúde dos mineradores: endereços, transações, a receita de quem minera e o poder de processamento.", m:["pools", "hashrate", "puell", "enderecos", "novos", "adocao", "dificuldade", "receita-min", "taxas-part", "hashprice", "taproot", "nvt"]},
    preco: {grupo:"Mercado", titulo:"Preço e tendência", desc:"A tendência de longo prazo do preço, os sinais clássicos de topo e de fundo de ciclo e a análise técnica semanal (velas, RSI, MACD, Bollinger e médias), testada no Laboratório.", m:["velas", "viradas", "lei", "mm200s", "medias-21-55", "rsi", "macd", "bollinger", "bollinger-largura", "mayer", "z200", "tendencia", "pi", "queda", "vol", "mm2a", "golden", "sharpe"], extra:{url:"laboratorio/", texto:"Veja quais regras passaram no Laboratório"}},
    etfs: {grupo:"Mercado", titulo:"ETFs e derivativos", desc:"Quanto bitcoin os ETFs à vista dos EUA compram ou vendem, quanto guardam e a que preço médio entraram; e, no futuro da CME, quanto está em aberto, quem está comprado e quanto é arbitragem dos fundos.", m:["etf-fluxo", "etf-saldo", "etf-custo", "cot", "cme-oi", "cme-fundos", "cme-quem", "cme-alav"], extra:{url:"etfs/", texto:"Tabela pregão a pregão e os fundos brasileiros"}},
    stablecoins: {grupo:"Mercado", titulo:"Stablecoins: o dólar digital", desc:"O dinheiro em dólar digital parado no mercado, o poder de compra dele contra o bitcoin e quanto o brasileiro paga pelo dólar cripto acima do dólar oficial.", m:["st-oferta", "usdt-premio", "ssr"],
      nota:["No Brasil, a stablecoin é o principal uso de cripto: cerca de 80% do volume declarado à Receita Federal, com recorde de R$ 39,7 bilhões em novembro de 2025. O USDT é 88,7% desse volume, o USDC 7,1% e o BRZ 3,4%. ", "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/junho/stablecoins-ja-respondem-por-cerca-de-80-do-volume-declarado-de-criptoativos-no-brasil", "Fonte: Receita Federal"]},
    brasil: {grupo:"Brasil", titulo:"Painel Brasil", desc:"O bitcoin visto daqui: o Prêmio Brasil, quanto rendeu contra o CDI, o preço em reais e o que fazem os fundos de bitcoin brasileiros.", m:["premio", "btc-cdi", "btc-brl", "queda-reais", "juro-real-br", "fundos-fluxo", "fundos-pl", "fundos-ranking", "fundos-pl-fundo"], extra:{url:"brasil/", texto:"Prêmio ao vivo, calculadora de imposto, leis e projetos"}},
    macro: {grupo:"Macro", titulo:"Juros, câmbio e liquidez", desc:"O pano de fundo do dinheiro: Selic e inflação, dólar, juros dos EUA, a quantidade de dinheiro (M2) e o balanço do Fed.", m:["juros-br", "dolar", "m2", "juros-eua", "balanco", "dxy", "juro-real-eua", "liquidez"]}
  };
  var PER = [["1A", 365], ["4A", 1461], ["Tudo", 0]];

  function dataCurta(d){ d = String(d || ""); if(!d) return ""; if(d.length === 7) return new Date(d + "-15T12:00:00Z").toLocaleDateString("pt-BR", {month:"short", year:"numeric"}); return new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"}); }
  function menosDias(d, n){ return new Date(new Date(d + "T00:00:00Z").getTime() - n * 864e5).toISOString().slice(0, 10); }
  function volta(){ return encodeURIComponent(location.pathname + location.hash); }

  function janela(fig, g, dias){
    var c = fig._eb; if(!c || !g || !g.rows.length) return;
    var ult = String(g.rows[g.rows.length - 1].d), pri = String(g.rows[0].d); if(ult.length === 7) ult += "-01"; if(pri.length === 7) pri += "-01";
    try{ if(!dias) c.timeScale().fitContent(); else { var de = menosDias(ult.slice(0, 10), dias); c.timeScale().setVisibleRange({from:de < pri ? pri : de, to:ult.slice(0, 10)}); } }catch(e){ c.timeScale().fitContent(); }
  }

  function cartao(id, largo){
    var m = CAT.porId(id); if(!m || !CAT.disponivel(m)) return null;
    var bloq = CAT.bloqueada(m), tipo = CAT.trava(m), v = CAT.valor(id);
    var art = el("article", {class:"pn-card" + (largo ? " largo" : "") + (bloq ? " pn-bloq" : "")});
    var info = el("button", {type:"button", class:"pn-info", "aria-label":"Sobre esta métrica", "aria-expanded":"false", text:"i"});
    var sobre = el("p", {class:"pn-sobre", hidden:"", text:m.texto});
    info.addEventListener("click", function(){ var on = sobre.hidden; sobre.hidden = !on; info.setAttribute("aria-expanded", String(on)); });
    var per = el("div", {class:"pn-per", role:"group", "aria-label":"Período"});
    var fig = el("div", {class:"grafico pn-graf"});
    art.appendChild(el("header", {class:"pn-cab"}, [
      el("a", {class:"pn-t", href:RAIZ + "graficos/?m=" + id, title:"Abrir em tela cheia"}, [m.nome]),
      CAT.ehPro(m) ? el("span", {class:"pl-tier pro", text:"Pro"}) : CAT.ehConta(m) ? el("span", {class:"pl-tier conta", text:"Conta"}) : null, info
    ]));
    if(!bloq) art.appendChild(el("div", {class:"pn-v"}, [el("b", {class:"num", text:v.texto}), el("span", {text:v.data ? dataCurta(v.data) : ""})]));
    art.appendChild(sobre);
    art.appendChild(fig);
    var g = null, dias = m.fonte === "mensal" || m.fonte.slice(0, 3) === "mx:" ? 0 : 1461;
    function desenha(){
      if(bloq && tipo === "conta"){
        CAT.grafico(fig, /fundos/.test(m.id) ? "btc-brl" : "realizado", {dias:0, vis:{semBotoes:true}}); fig.classList.add("st-bloq");
        fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in pn-cad"}, [
          el("span", {class:"pl-tier conta", text:"Conta grátis"}),
          el("h3", {text:"Insight do EB, com a conta grátis"}),
          el("p", {text:m.texto.split(". ")[0] + "."}),
          el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "cadastro/?volta=" + volta(), text:"Criar conta grátis"}), el("a", {class:"st-bt2", href:RAIZ + "planos/", text:"Ver os planos"})])
        ])]));
        return;
      }
      if(bloq){
        var base = CAT.porId(m.id === "etf-custo" ? "etf-saldo" : m.fonte === "rede" ? "atividade" : /fundos/.test(m.id) ? "fundos-pl" : "realizado");
        CAT.grafico(fig, base.id, {dias:0, vis:{semBotoes:true}}); fig.classList.add("st-bloq");
        fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in pn-cad"}, [
          el("span", {class:"pl-tier pro", text:"EB Pro"}),
          el("h3", {text:"Disponível no EB Pro"}),
          el("p", {text:m.texto.split(". ")[0] + "."}),
          el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=paywall&utm_campaign=" + m.id, text:"Ver os planos"}), el("a", {class:"st-bt2", href:RAIZ + "entrar/?volta=" + volta(), text:"Já assino"})])
        ])]));
        return;
      }
      g = CAT.grafico(fig, id, {dias:0, janela:dias});
      if(g && g.cortado) per.hidden = true;
      if(g && g.cortado) art.appendChild(CAT.estado.conta
        ? el("a", {class:"pn-corte", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=historico"}, [el("span", {text:"Conta grátis: os últimos 4 anos."}), el("b", {text:"Desde 2010, dia a dia, no EB Pro"})])
        : el("a", {class:"pn-corte", href:RAIZ + "cadastro/?volta=" + volta()}, [el("span", {text:"Você vê os últimos 12 meses."}), el("b", {text:"4 anos e os insights do EB com a conta grátis"})]));
    }
    art._desenha = function(){ if(art._feito) return; art._feito = true; desenha(); };
    return art;
  }

  function painel(){
    var id = (location.hash.slice(1) || "ciclo").split("?")[0];
    var P = PAINEIS[id] || PAINEIS.ciclo; if(!PAINEIS[id]) id = "ciclo";
    box.innerHTML = "";
    var plano = (window.EBPL && window.EBPL.plano) || "visitante";
    var cab = el("div", {class:"pl-cab pn-topo"}, [
      el("p", {class:"pl-trilha", text:P.grupo + " · Painel"}),
      el("h1", {class:"pl-h1", text:P.titulo}),
      el("p", {class:"pl-desc", text:P.desc}),
      el("p", {class:"pl-meta"}, [P.m.length + " gráficos · ", el("span", {text:"clique no nome para abrir em tela cheia"}), P.extra ? el("a", {class:"pn-extra", href:RAIZ + P.extra.url, text:P.extra.texto}) : null,
        (P.grupo === "On-chain" || P.m.indexOf("cme-alav") >= 0) ? el("span", {}, [P.grupo === "On-chain" ? " · Dados on-chain: " : " · Futuros: CFTC (dado público). Valor de mercado: ", el("a", {href:"https://bitview.space/", target:"_blank", rel:"noopener", text:"Bitview (bitview.space)"}), ", ", el("a", {href:"https://creativecommons.org/licenses/by/4.0/deed.pt-br", target:"_blank", rel:"noopener", text:"CC BY 4.0"})]) : null])
    ]);
    box.appendChild(cab);
    if(P.nota) box.appendChild(el("p", {class:"pn-nota"}, [P.nota[0], el("a", {href:P.nota[1], target:"_blank", rel:"noopener", text:P.nota[2]}), "."]));
    if(plano === "visitante") box.appendChild(el("div", {class:"pn-faixa"}, [el("span", {}, [el("b", {text:"Modo visitante."}), " Você vê as métricas abertas com os últimos 12 meses. Com a conta grátis: os insights do EB, 4 anos de histórico e os textos pagos da newsletter."]), el("a", {class:"st-bt", href:RAIZ + "cadastro/?volta=" + volta(), text:"Criar conta grátis"})]));
    var grade = el("div", {class:"pn-grade"}); box.appendChild(grade);
    var cards = P.m.map(function(mid, i){ return cartao(mid, i === 0); }).filter(Boolean);
    cards.forEach(function(c){ grade.appendChild(c); });
    /* desenha quando o cartão chega perto da tela (muitos gráficos por página) */
    /* os dois primeiros na hora; os outros quando chegam perto da tela, e todos em até 1,5 s (navegadores embutidos às vezes não avisam a rolagem) */
    cards.slice(0, 2).forEach(function(c){ c._desenha(); });
    if("IntersectionObserver" in window){
      var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ io.unobserve(e.target); e.target._desenha(); } }); }, {rootMargin:"300px 0px"});
      cards.forEach(function(c){ io.observe(c); });
    }
    setTimeout(function(){ cards.forEach(function(c){ c._desenha(); }); }, 1500);
    document.title = P.titulo + " · Plataforma · Estratégia Bitcoin";
    window.scrollTo(0, 0);
  }

  CAT.carregar().then(function(){ painel(); window.addEventListener("hashchange", painel); }).catch(function(e){
    console.error(e); box.innerHTML = ""; EB.aviso(box, "Não foi possível carregar os painéis agora. Tente de novo em instantes.", "erro");
  });
})();
