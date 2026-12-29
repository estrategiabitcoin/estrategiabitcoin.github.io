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

  /* Painéis no formato do menu do Glassnode Studio (dez/2026). m = métricas do catálogo; breve = cartões "em breve"
     ([título, por que ainda não]) do que precisa de coletor diário ou só existe em fonte paga. ALIAS: endereços antigos. */
  var PAINEIS = {
    ciclo: {grupo:"Ciclo", titulo:"Ciclo e Escala de Richter", desc:"Onde o preço está em relação ao custo médio de todas as moedas, a régua da Escala de Richter, e os níveis de custo de quem chegou agora e de quem segura há tempo.", m:["mvrv", "realizado", "custos", "tmm", "bandas", "zscore", "osc", "mvrv-pct", "tempo-zona", "delta"]},
    topos: {grupo:"Ciclo", titulo:"Topos e fundos de ciclo", desc:"As réguas clássicas que marcaram os topos e os fundos dos ciclos passados, as bandas de desvio extremo e a confluência delas, os pontos de inflexão da lucratividade do mercado e o histórico dos sinais da página Ciclo.", m:["ciclo-sinais", "extremos-confluencia", "mvrv-extremos", "zscore", "mvrv-pct", "puell-extremos", "asopr-extremos", "rr-extremos", "pi", "mayer", "mm2a", "reserve-risk", "rhodl", "termocap", "topcap", "inflexao-lucro", "inflexao-aviv", "inflexao-nupl", "hashrate", "tmm", "delta", "precos-modelo"], extra:{url:"ciclo/", texto:"Sinais de topo, de fundo e de recuperação acesos hoje"}},
    recuperacao: {grupo:"Ciclo", titulo:"Recuperação do mercado de baixa", desc:"Os sinais de que um mercado de baixa está acabando: o preço contra o custo de quem comprou, as médias longas virando, as vendas voltando ao lucro e os mineradores se recuperando. E a comparação com as quedas dos ciclos passados.", m:["ciclos-topo", "repiques", "realizado", "sth-mvrv", "medias-moveis", "mayer", "asopr", "lp-razao", "sth-lp", "lucro", "adocao", "hashrate", "rhodl", "queda"], extra:{url:"ciclo/#rec", texto:"Checklist de recuperação de hoje"}},
    modelos: {grupo:"Ciclo", titulo:"Modelos e sinais do EB", desc:"As leituras próprias do EB (tendência, viradas, oscilador do MVRV e Sharpe) e os modelos de preço de longo prazo, só como estudo, sem compra ou venda.", m:["osc", "tendencia", "viradas", "sharpe", "lei", "leis-potencia", "s2f-preco", "mm200s", "golden", "mm2a"], extra:{url:"dca/", texto:"Calculadora DCA guiada pelo MVRV"}},
    mercado: {grupo:"Mercado à vista", titulo:"Mercado", desc:"O preço e o desempenho em cada prazo: velas, distância da máxima, retornos de 24 horas a 4 anos, faixas de preço, volatilidade e os ciclos comparados desde o fundo.", m:["velas", "maxima", "queda", "dias-maxima", "retornos-curtos", "retornos", "retornos-longos", "faixa-curta", "faixa-ano", "ciclos-fundo", "vol", "valor-mercado"]},
    volume: {grupo:"Mercado à vista", titulo:"Volume", fonte:"APIs públicas da Binance, Coinbase, Bitstamp e Bybit, lidas pelo seu navegador; valor de mercado do Bitview (CC BY 4.0)", desc:"Quanto se negocia nas corretoras à vista, em qual corretora, quem tem pressa (compras e vendas a mercado) e o peso do volume à vista contra o valor de mercado e os futuros. Dado público das corretoras, lido na hora pelo seu navegador.", m:["volume-spot", "volume-corretoras", "volume-delta", "cvd-30d", "volume-mcap", "razao-vista-futuros"]},
    tecnica: {grupo:"Mercado à vista", titulo:"Análise técnica", desc:"As ferramentas clássicas da análise técnica no gráfico semanal e diário: médias, Bollinger, RSI, estocástico, MACD, Fibonacci, as correções dentro das altas e os repiques dentro das quedas.", m:["velas", "medias-moveis", "mm200s", "bollinger", "bollinger-largura", "rsi", "estocastico", "macd", "medias-21-55", "z200", "mayer", "tendencia", "fibonacci", "repiques", "correcoes-alta", "viradas", "golden"]},
    funding: {grupo:"Derivativos", titulo:"Funding dos perpétuos", fonte:"APIs públicas da Binance, Bybit e OKX, lidas pelo seu navegador", desc:"Quanto quem está alavancado paga para manter a posição nos contratos perpétuos, na Binance, Bybit e OKX, e como isso se compara com a base dos futuros trimestrais.", m:["funding", "funding-corretoras", "funding-base"], breve:[["Mapa de calor do funding", "O funding de cada dia pintado sobre o gráfico do preço."]]},
    futuros: {grupo:"Derivativos", titulo:"Futuros: base, estrutura e volume", fonte:"APIs públicas da Binance, Bybit, OKX e Deribit, lidas pelo seu navegador", desc:"O prêmio dos futuros sobre o preço à vista em cada vencimento, a base trimestral ao longo do tempo e o volume negociado em perpétuos.", m:["base-3m", "estrutura-termo", "funding-base", "volume-futuros", "razao-vista-futuros"], breve:[["Open interest dos futuros, todas as corretoras", "As APIs públicas só dão 30 dias de histórico: precisa de um coletor que grave todo dia."], ["Liquidações", "Compradas e vendidas liquidadas por dia: as corretoras não guardam histórico público, precisa de coletor."], ["Hyperliquid", "Posições das carteiras grandes na Hyperliquid: dado público, mas precisa de um rastreador próprio."]]},
    cme: {grupo:"Derivativos", titulo:"Futuros da CME", desc:"O futuro de bitcoin da bolsa de Chicago, pelo relatório público da CFTC: quanto está em aberto, quem está comprado e vendido, quanto é arbitragem dos fundos e a variação contra os ETFs.", m:["cme-oi", "cme-etf-30d", "cot", "cme-quem", "cme-fundos", "cme-alav"], breve:[["Volume da CME", "O volume diário da CME tem licença própria; a CFTC não publica."]]},
    opcoes: {grupo:"Derivativos", titulo:"Opções", fonte:"API pública da Deribit, lida pelo seu navegador; a foto do dia é a de agora", desc:"O mercado de opções da Deribit, a maior bolsa de opções de bitcoin: a volatilidade que ele espera, por vencimento e por preço de exercício, onde estão as apostas em aberto e o que mais se negociou hoje.", m:["dvol", "iv-vencimentos", "iv-sorriso", "opcoes-strike", "opcoes-negociadas"], breve:[["Open interest e volume de opções ao longo do tempo", "A Deribit dá a foto de agora; o histórico precisa de um coletor diário."], ["Prêmios pagos em calls e puts", "Depende de gravar os negócios da Deribit todo dia."]]},
    etfs: {grupo:"ETFs e tesourarias", titulo:"ETFs dos EUA", desc:"Quanto bitcoin os ETFs à vista dos EUA compram ou vendem, quanto guardam e a que preço médio entraram, e quanto do movimento deles acompanha o futuro da CME (arbitragem).", m:["etf-fluxo", "etf-saldo", "etf-custo", "cme-etf-30d"], breve:[["Fluxo e saldo de cada ETF", "BlackRock, Fidelity e os outros, um a um: depende de gravar todo dia o saldo que cada emissor publica."]], extra:{url:"etfs/", texto:"Tabela pregão a pregão e os fundos brasileiros"}},
    tesourarias: {grupo:"ETFs e tesourarias", titulo:"Empresas e governos com bitcoin", desc:"Quanto bitcoin as empresas abertas e os governos guardam, e a que custo. Este painel está em construção: os números dependem de uma tabela do EB com os comunicados oficiais, atualizada à mão.", m:[], breve:[["Bitcoin das empresas abertas", "Saldo de cada empresa (Strategy, Metaplanet e as outras), pelos comunicados de cada uma."], ["Lucro ou prejuízo não realizado das empresas", "Custo médio divulgado por cada empresa contra o preço do dia."], ["Bitcoin dos governos", "Reservas e apreensões anunciadas oficialmente, com data e fonte."]]},
    rede: {grupo:"On-chain: rede", titulo:"Rede", desc:"O uso da rede bitcoin: endereços, transações, quanto valor se move, os tipos de endereço, a oferta em circulação e o ritmo dos blocos.", m:["enderecos", "atividade", "novos", "end-envio", "end-reativados", "end-total", "volume-transf", "pagamentos", "tx-vbytes", "taproot", "oferta-tipo", "circulante", "inflacao-btc", "intervalo", "tamanho-bloco", "utxos", "inscricoes", "runes"]},
    mineracao: {grupo:"On-chain: rede", titulo:"Mineração", desc:"A saúde de quem minera: poder de processamento, dificuldade, quem minera, receita, preço do hash e os sinais de pressão sobre os mineradores.", m:["hashrate", "dificuldade", "pools", "receita-min", "taxas-part", "hashprice", "hash-value", "hashrate-queda", "puell", "puell-extremos", "blocos-dia", "concentracao"], breve:[["Saldo e envios dos mineradores", "Precisa identificar as carteiras de cada pool, o que só fontes pagas fazem."]]},
    mempool: {grupo:"On-chain: rede", titulo:"Mempool e taxas", fonte:"mempool.space (API pública, lida pelo seu navegador) e Bitview (bitview.space), CC BY 4.0", desc:"A fila de transações esperando um bloco e quanto cada uma paga: o tamanho da fila por faixa de taxa (mempool.space) e as taxas pagas nas transações de cada dia (Bitview).", m:["mempool-tamanho", "mempool-faixas", "tx-faixa-taxa", "taxa-media", "taxas-total", "taxas-part"]},
    lightning: {grupo:"On-chain: rede", titulo:"Lightning Network", fonte:"mempool.space e mempool.emzy.de (APIs públicas, lidas pelo seu navegador); a data no alto de cada gráfico mostra até quando a fonte atualizou", desc:"A rede de pagamentos rápidos em cima do bitcoin: quanto bitcoin está nos canais públicos, quantos canais e nós existem e o tamanho médio de um canal.", m:["ln-capacidade", "ln-canais", "ln-canal-medio"], breve:[["Taxas da Lightning ao longo do tempo", "O mempool.space só publica as taxas de hoje; o histórico precisa de coletor."]]},
    oferta: {grupo:"On-chain: oferta e lucro", titulo:"Oferta parada (quem guarda)", desc:"Há quanto tempo o bitcoin está parado e nas mãos de quem: ondas de idade, oferta de longo e de curto prazo e como ela muda no mês, moedas guardadas e o tamanho das carteiras.", m:["ondas", "oferta-1a", "oferta-coortes", "lth-variacao", "sth-variacao", "oferta-guardada", "hodlers-variacao", "carteiras", "baleias", "inteiros", "end-faixas", "moedas-antigas", "oferta-jovem-antiga", "gini"]},
    gasta: {grupo:"On-chain: oferta e lucro", titulo:"Oferta gasta (quem vende)", desc:"Quais moedas estão se mexendo: as antigas (moedas-dia destruídas e dormência), o ritmo do gasto (liveliness e velocidade) e o risco de venda de cada grupo.", m:["cdd", "cdd-ajustado", "cdd-coortes", "dormencia", "dormencia-coortes", "vida", "volume-coortes", "utxos-gastos", "velocidade", "exaustao", "risco-venda"]},
    lucro: {grupo:"On-chain: oferta e lucro", titulo:"Lucro e prejuízo não realizados", desc:"Quanto do mercado está no lucro ou no prejuízo sem ter vendido: NUPL, oferta em lucro, MVRV de cada grupo e o custo de quem comprou em cada época.", m:["nupl", "nupl-coortes", "lucro", "oferta-lucro-btc", "capital-lucro", "faixas-lucro", "lucro-nao-realizado", "lucro-relativo", "lucro-coortes", "sth-lp", "sth-mvrv", "lth-mvrv", "mvrv-6m", "rp-idades", "realizado", "cap-realizada"]},
    realizado: {grupo:"On-chain: oferta e lucro", titulo:"Lucro e prejuízo realizados", desc:"Quem está vendendo e com que lucro: SOPR de cada grupo, lucro e prejuízo realizados, quanto do bitcoin gasto saiu no lucro e o mapa de custo do mercado.", m:["sopr", "asopr", "sopr-coortes", "asopr-extremos", "nrpl", "nrpl-mcap", "lucro-prejuizo", "lp-razao", "rpv", "volume-lucro", "volume-lucro-pct", "resultado-coortes", "razao-coortes", "urpd", "percentis-custo"]},
    corretoras: {grupo:"On-chain: oferta e lucro", titulo:"Corretoras", desc:"Quanto bitcoin está nas corretoras e quanto entra e sai delas. Este painel está em construção: identificar os endereços das corretoras exige fonte paga, e o caminho aberto é somar as provas de reservas que algumas publicam.", m:[], breve:[["Saldo de bitcoin por corretora", "Pelas provas de reservas que as corretoras publicam: endereços divulgados por elas e saldo lido na blockchain. Precisa de coletor diário."], ["Entradas e saídas das corretoras", "Exige identificar os endereços de todas as corretoras, o que só fontes pagas fazem."], ["Stablecoins nas corretoras", "Mesmo caminho das provas de reservas."]]},
    stablecoins: {grupo:"On-chain: oferta e lucro", titulo:"Stablecoins: o dólar digital", desc:"Quanto dólar digital existe e quanto entrou ou saiu no mês, a fatia de cada stablecoin, o poder de compra delas contra o bitcoin e quanto o brasileiro paga pelo dólar cripto acima do dólar oficial.", m:["st-todas", "st-variacao", "st-variacao-pct", "st-participacao", "st-oferta", "ssr", "ssr-oscilador", "usdt-premio"],
      nota:["No Brasil, a stablecoin é o principal uso de cripto: cerca de 80% do volume declarado à Receita Federal, com recorde de R$ 39,7 bilhões em novembro de 2025. O USDT é 88,7% desse volume, o USDC 7,1% e o BRZ 3,4%. ", "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/junho/stablecoins-ja-respondem-por-cerca-de-80-do-volume-declarado-de-criptoativos-no-brasil", "Fonte: Receita Federal"]},
    brasil: {grupo:"Brasil", titulo:"Painel Brasil", desc:"O bitcoin visto daqui: o Prêmio Brasil, quanto rendeu contra o CDI, o preço em reais e o que fazem os fundos de bitcoin brasileiros.", m:["premio", "btc-cdi", "btc-brl", "queda-reais", "juro-real-br", "fundos-fluxo", "fundos-pl", "fundos-ranking", "fundos-pl-fundo"], extra:{url:"brasil/", texto:"Prêmio ao vivo, calculadora de imposto, leis e projetos"}},
    macro: {grupo:"Macro", titulo:"Juros, câmbio e liquidez", desc:"O pano de fundo do dinheiro: Selic e inflação, dólar, juros dos EUA, a quantidade de dinheiro (M2) e o balanço do Fed.", m:["juros-br", "dolar", "m2", "juros-eua", "balanco", "dxy", "juro-real-eua", "liquidez"]}
  };
  var ALIAS = {preco:"tecnica", holders:"realizado"};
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
      el("span", {class:"pl-tier " + CAT.selo(m).classe, text:CAT.selo(m).texto}), info
    ]));
    if(!bloq){ var vb = el("b", {class:"num", text:v.texto}), vd = el("span", {text:v.data ? dataCurta(v.data) : ""});
      art.appendChild(el("div", {class:"pn-v"}, [vb, vd]));
      /* métricas que buscam o dado na hora (Bitview, APIs públicas): o valor chega junto com o gráfico */
      if(m.bvd && v.texto === "sem dado") art._valor = function(){ CAT.quando(id).then(function(){ var v2 = CAT.valor(id); vb.textContent = v2.texto; vd.textContent = v2.data ? dataCurta(v2.data) : ""; }).catch(function(){ vb.textContent = "fora do ar agora"; }); }; }
    art.appendChild(sobre);
    art.appendChild(fig);
    var g = null, dias = m.fonte === "mensal" || m.fonte.slice(0, 3) === "mx:" ? 0 : 1461;
    function desenha(){
      if(bloq && tipo === "conta"){
        CAT.grafico(fig, /fundos/.test(m.id) ? "btc-brl" : "realizado", {dias:0, vis:{semBotoes:true}}); fig.classList.add("st-bloq");
        fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in pn-cad"}, [
          el("span", {class:"pl-tier gratis", text:"Conta grátis"}),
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
          tipo === "essencial" ? el("span", {class:"pl-tier essencial", text:"EB Essencial"}) : el("span", {class:"pl-tier pro", text:"EB Pro"}),
          el("h3", {text:tipo === "essencial" ? "A partir do EB Essencial" : "Disponível no EB Pro"}),
          el("p", {text:m.texto.split(". ")[0] + "."}),
          el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=paywall&utm_campaign=" + m.id, text:"Ver os planos"}), el("a", {class:"st-bt2", href:RAIZ + "entrar/?volta=" + volta(), text:"Já assino"})])
        ])]));
        return;
      }
      g = CAT.grafico(fig, id, {dias:0, janela:dias});
      if(g && g.cortado) per.hidden = true;
      if(g && g.cortado && CAT.ehEssencial(m)) art.appendChild(el("a", {class:"pn-corte", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=historico"}, [el("span", {text:"EB Essencial: os últimos 12 meses."}), el("b", {text:"Desde 2010, dia a dia, no EB Pro"})]));
      else if(g && g.cortado) art.appendChild(CAT.estado.conta
        ? el("a", {class:"pn-corte", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=historico"}, [el("span", {text:(CAT.estado.essencial ? "EB Essencial" : "Conta grátis") + ": os últimos 4 anos."}), el("b", {text:"Desde 2010, dia a dia, no EB Pro"})])
        : el("a", {class:"pn-corte", href:RAIZ + "cadastro/?volta=" + volta()}, [el("span", {text:"Você vê os últimos 12 meses."}), el("b", {text:"4 anos e os insights do EB com a conta grátis"})]));
    }
    art._desenha = function(){ if(art._feito) return; art._feito = true; desenha(); if(art._valor) art._valor(); };
    return art;
  }

  function painel(){
    var id = (location.hash.slice(1) || "ciclo").split("?")[0];
    if(ALIAS[id]){ id = ALIAS[id]; try{ history.replaceState(null, "", "#" + id); }catch(e){} }
    var P = PAINEIS[id] || PAINEIS.ciclo; if(!PAINEIS[id]) id = "ciclo";
    box.innerHTML = "";
    var plano = (window.EBPL && window.EBPL.plano) || "visitante";
    var cab = el("div", {class:"pl-cab pn-topo"}, [
      el("p", {class:"pl-trilha", text:P.grupo + " · Painel"}),
      el("h1", {class:"pl-h1", text:P.titulo}),
      el("p", {class:"pl-desc", text:P.desc}),
      el("p", {class:"pl-meta"}, [P.m.length ? P.m.length + " gráficos · " : "", P.m.length ? el("span", {text:"clique no nome para abrir em tela cheia"}) : null, P.breve ? el("span", {text:" · " + P.breve.length + " em breve"}) : null, P.extra ? el("a", {class:"pn-extra", href:RAIZ + P.extra.url, text:P.extra.texto}) : null,
        P.fonte ? el("span", {text:" · Dados: " + P.fonte}) : (/^On-chain/.test(P.grupo) || P.grupo === "Ciclo" || P.m.indexOf("cme-alav") >= 0) ? el("span", {}, [P.m.indexOf("cme-alav") < 0 ? " · Dados on-chain: " : " · Futuros: CFTC (dado público). Valor de mercado: ", el("a", {href:"https://bitview.space/", target:"_blank", rel:"noopener", text:"Bitview (bitview.space)"}), ", ", el("a", {href:"https://creativecommons.org/licenses/by/4.0/deed.pt-br", target:"_blank", rel:"noopener", text:"CC BY 4.0"})]) : null])
    ]);
    box.appendChild(cab);
    if(P.nota) box.appendChild(el("p", {class:"pn-nota"}, [P.nota[0], el("a", {href:P.nota[1], target:"_blank", rel:"noopener", text:P.nota[2]}), "."]));
    if(plano === "visitante") box.appendChild(el("div", {class:"pn-faixa"}, [el("span", {}, [el("b", {text:"Sem conta."}), " Você vê as métricas abertas com os últimos 12 meses. Com a conta grátis: os insights do EB, 4 anos de histórico e um texto pago da newsletter por mês."]), el("a", {class:"st-bt", href:RAIZ + "cadastro/?volta=" + volta(), text:"Criar conta grátis"})]));
    var grade = el("div", {class:"pn-grade"}); box.appendChild(grade);
    var cards = P.m.map(function(mid, i){ return cartao(mid, i === 0); }).filter(Boolean);
    /* "em breve": o que o painel do Glassnode tem e o EB ainda não, com o motivo */
    (P.breve || []).forEach(function(b){ grade.appendChild(el("article", {class:"pn-card pn-breve"}, [
      el("header", {class:"pn-cab"}, [el("span", {class:"pn-t", text:b[0]}), el("span", {class:"pl-tier breve", text:"Em breve"})]),
      el("p", {class:"pn-sobre", text:b[1]})])); });
    var breves = Array.prototype.slice.call(grade.children); breves.forEach(function(b){ grade.removeChild(b); });
    cards.forEach(function(c){ grade.appendChild(c); });
    breves.forEach(function(b){ grade.appendChild(b); });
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
