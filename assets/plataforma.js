/* Plataforma Estratégia Bitcoin: monta a casca comum das páginas de dados (como o Glassnode Studio).
   Uso na página: <body class="pl"> ... <script src="(raiz)assets/plataforma.js" data-pagina="etfs" defer></script>
   data-lado="proprio": a página põe o próprio menu lateral (Gráficos). data-lado="nenhum": sem menu lateral.
   Barra de cima: seções, busca de métricas e páginas (tecla /), conta. Menu lateral: itens da seção e "Nesta página".
   METRICAS é gerada de assets/pro/catalogo.js (id, nome, grupo, nível: 0 aberto, 2 conta grátis, 3 Pro): mudou o catálogo, atualize aqui. */
/* Conexões que a página vai usar: abrir antes economiza o aperto de mão (DNS e TLS) */
(function(){ ["https://zufdshtgqfosnxvjyoms.supabase.co", "https://fonts.gstatic.com"].forEach(function(u){
  if(document.querySelector('link[rel="preconnect"][href="' + u + '"]')) return;
  var l = document.createElement("link"); l.rel = "preconnect"; l.href = u; l.crossOrigin = ""; document.head.appendChild(l); }); })();
(function(){
  "use strict";
  var me = document.currentScript;
  var RAIZ = me.src.replace(/assets\/plataforma\.js.*$/, "");
  var PAG = me.getAttribute("data-pagina") || "", LADO = me.getAttribute("data-lado") || "";
  var METRICAS = [["mvrv","MVRV e Zona Richter","Modelos EB · Escala de Richter",0], ["custos","Níveis da Escala: custo de curto e longo prazo","Modelos EB · Escala de Richter",3], ["mvrv-pct","Percentil histórico do MVRV","Modelos EB · Escala de Richter",2], ["tempo-zona","Tempo na zona da Escala de Richter","Modelos EB · Escala de Richter",2], ["osc","Oscilador de tendência do MVRV","Modelos EB · Leituras do EB",2], ["sharpe","Sharpe de 1 ano","Modelos EB · Leituras do EB",2], ["tendencia","Força da tendência","Modelos EB · Leituras do EB",2], ["viradas","Pontos de virada da tendência","Modelos EB · Leituras do EB",0], ["premio","Prêmio Brasil","Brasil · Brasil",2], ["btc-cdi","Bitcoin × CDI, IPCA e dólar","Brasil · Brasil",2], ["btc-brl","Bitcoin em reais","Brasil · Brasil",0], ["queda-reais","Bitcoin em reais: máxima e queda","Brasil · Brasil",0], ["juro-real-br","Juro real brasileiro","Brasil · Brasil",0], ["juros-br","Selic e inflação (IPCA 12 meses)","Brasil · Brasil",0], ["dolar","Dólar","Brasil · Brasil",0], ["fundos-fluxo","Fundos brasileiros: entrada por semana","Brasil · Fundos brasileiros",2], ["fundos-pl","Fundos brasileiros: patrimônio","Brasil · Fundos brasileiros",2], ["fundos-ranking","Fundos brasileiros: fundo a fundo","Brasil · Fundos brasileiros",3], ["fundos-pl-fundo","Fundos brasileiros: patrimônio por fundo","Brasil · Fundos brasileiros",3], ["queda","Queda desde a máxima histórica","Mercado · À vista",0], ["velas","Velas semanais do preço","Mercado · À vista",0], ["maxima","Máxima histórica","Mercado · À vista",0], ["dias-maxima","Dias desde a máxima histórica","Mercado · À vista",0], ["retornos","Retorno em 1, 3 e 12 meses","Mercado · À vista",0], ["retornos-longos","Retorno em 2 e 4 anos","Mercado · À vista",0], ["faixa-ano","Faixa de preço de 12 meses","Mercado · À vista",0], ["mm2a","Múltiplo da média de 2 anos","Mercado · À vista",0], ["golden","Golden Ratio Multiplier","Mercado · À vista",0], ["mm200s","Média de 200 semanas","Mercado · À vista",0], ["pi","Pi Cycle Top","Mercado · À vista",0], ["lei","Lei de potência","Mercado · À vista",2], ["mayer","Múltiplo de Mayer","Mercado · À vista",0], ["leis-potencia","Leis de potência e pisos","Mercado · À vista",2], ["s2f-preco","Modelo stock-to-flow","Mercado · À vista",0], ["medias-moveis","Médias móveis de 50 e 200 dias e de 1 ano","Mercado · À vista",0], ["valor-mercado","Valor de mercado e capitalização realizada","Mercado · À vista",0], ["vol","Volatilidade","Mercado · À vista",0], ["rsi","RSI semanal","Mercado · À vista",0], ["macd","MACD semanal","Mercado · À vista",0], ["bollinger","Bandas de Bollinger (20 semanas)","Mercado · À vista",0], ["bollinger-largura","Aperto das bandas de Bollinger","Mercado · À vista",0], ["medias-21-55","Cruzamento das médias de 21 e 55 semanas","Mercado · À vista",0], ["z200","Z-score do preço (200 dias)","Mercado · À vista",0], ["cot","Posição na CME por tipo de participante (COT)","Mercado · Futuros da CME",0], ["cme-oi","Open interest no futuro da CME","Mercado · Futuros da CME",0], ["cme-alav","Alavancagem institucional: CME sobre o valor de mercado","Mercado · Futuros da CME",0], ["cme-fundos","Fundos vendidos e gestoras compradas na CME (basis trade)","Mercado · Futuros da CME",0], ["cme-quem","Quem está comprado no futuro da CME","Mercado · Futuros da CME",0], ["etf-fluxo","Fluxo diário dos ETFs","Mercado · ETFs dos EUA",0], ["etf-saldo","Bitcoin guardado nos ETFs","Mercado · ETFs dos EUA",0], ["etf-custo","Custo médio estimado dos ETFs","Mercado · ETFs dos EUA",3], ["st-oferta","Stablecoins em dólar: USDT e USDC","Mercado · Stablecoins",0], ["usdt-premio","Prêmio do dólar cripto (USDT no Brasil)","Mercado · Stablecoins",2], ["ssr","SSR: o poder de compra das stablecoins","Mercado · Stablecoins",2], ["juros-eua","Juro do Fed e Treasury de 10 anos","Mercado · Macro",0], ["m2","M2 dos EUA","Mercado · Macro",0], ["balanco","Balanço do Fed","Mercado · Macro",0], ["juro-real-eua","Juro real e inflação esperada nos EUA","Mercado · Macro",0], ["liquidez","Liquidez líquida do Fed","Mercado · Macro",0], ["inflacao-eua","Inflação nos EUA (CPI e núcleo)","Mercado · Macro",0], ["pib-eua","Crescimento do PIB dos EUA","Mercado · Macro",0], ["divida-eua","Dívida dos EUA sobre o PIB","Mercado · Macro",0], ["bce","Balanço do Banco Central Europeu","Mercado · Macro",0], ["juros-bce","Juro do BCE e do Fed","Mercado · Macro",0], ["dxy","Força do dólar no mundo","Mercado · Mercado tradicional",0], ["curva-eua","Curva de juros dos EUA","Mercado · Mercado tradicional",0], ["petroleo","Petróleo WTI","Mercado · Mercado tradicional",0], ["euro","Euro contra o dólar","Mercado · Mercado tradicional",0], ["baleias","Baleias: endereços com 1.000 BTC ou mais","On-chain · Endereços",2], ["inteiros","Endereços com 1 BTC ou mais","On-chain · Endereços",0], ["adocao","Momentum da adoção","On-chain · Endereços",2], ["atividade","Endereços ativos e transações","On-chain · Endereços",0], ["enderecos","Endereços com saldo","On-chain · Endereços",0], ["novos","Endereços novos e transações por dia","On-chain · Endereços",0], ["end-envio","Endereços enviando e recebendo","On-chain · Endereços",0], ["end-reativados","Endereços reativados","On-chain · Endereços",2], ["end-total","Endereços já usados, com saldo e vazios","On-chain · Endereços",0], ["end-faixas","Endereços por faixa de saldo","On-chain · Endereços",2], ["end-saldo-medio","Saldo médio por endereço","On-chain · Endereços",0], ["realizado","Preço realizado","On-chain · Custo e valuation",0], ["rcv","Capitalização realizada: variação semanal","On-chain · Custo e valuation",2], ["bandas","Bandas do preço realizado","On-chain · Custo e valuation",3], ["rp-idades","Preço realizado por faixa de idade","On-chain · Custo e valuation",3], ["cap-realizada","Capitalização realizada","On-chain · Custo e valuation",0], ["realizado-mediano","Preço realizado médio e mediano","On-chain · Custo e valuation",0], ["preco-investido","Custo médio ponderado pelo dinheiro","On-chain · Custo e valuation",2], ["zscore","MVRV Z-Score","On-chain · Custo e valuation",3], ["sth-mvrv","MVRV de curto prazo","On-chain · Custo e valuation",3], ["lth-mvrv","MVRV de longo prazo","On-chain · Custo e valuation",3], ["mvrv-6m","MVRV das moedas jovens e antigas","On-chain · Custo e valuation",2], ["tmm","Média real do mercado e CVDD","On-chain · Custo e valuation",3], ["delta","Delta price","On-chain · Custo e valuation",2], ["precos-modelo","Preço equilibrado, transferido e terminal","On-chain · Custo e valuation",3], ["urpd","Mapa de custo (URPD)","On-chain · Custo e valuation",3], ["percentis-custo","Percentis do custo da oferta","On-chain · Custo e valuation",3], ["densidade","Oferta perto do preço","On-chain · Custo e valuation",3], ["lucro","Oferta em lucro","On-chain · Lucro e prejuízo",3], ["oferta-lucro-btc","Bitcoin no lucro e no prejuízo","On-chain · Lucro e prejuízo",3], ["capital-lucro","Capital investido no lucro","On-chain · Lucro e prejuízo",2], ["faixas-lucro","Oferta por faixa de lucro e prejuízo","On-chain · Lucro e prejuízo",3], ["nupl","NUPL (lucro não realizado)","On-chain · Lucro e prejuízo",0], ["lucro-nao-realizado","Lucro e prejuízo não realizados","On-chain · Lucro e prejuízo",0], ["lucro-prejuizo","Lucro e prejuízo realizados","On-chain · Lucro e prejuízo",2], ["nrpl","Resultado líquido realizado (NRPL)","On-chain · Lucro e prejuízo",2], ["lp-razao","Razão lucro/prejuízo realizado","On-chain · Lucro e prejuízo",3], ["volume-lucro","Bitcoin gasto no lucro e no prejuízo","On-chain · Lucro e prejuízo",2], ["sopr","SOPR (lucro de quem vende)","On-chain · Lucro e prejuízo",0], ["asopr","SOPR ajustado (aSOPR)","On-chain · Lucro e prejuízo",2], ["sopr-coortes","SOPR de curto e de longo prazo","On-chain · Longo e curto prazo",2], ["oferta-coortes","Oferta de curto e de longo prazo","On-chain · Longo e curto prazo",2], ["lucro-coortes","Curto e longo prazo no lucro","On-chain · Longo e curto prazo",3], ["nupl-coortes","NUPL de curto e de longo prazo","On-chain · Longo e curto prazo",2], ["resultado-coortes","Resultado realizado do longo e do curto prazo","On-chain · Longo e curto prazo",3], ["razao-coortes","Razão lucro/prejuízo do longo e do curto prazo","On-chain · Longo e curto prazo",3], ["risco-coortes","Risco de venda do longo e do curto prazo","On-chain · Longo e curto prazo",3], ["volume-coortes","Bitcoin gasto pelo longo e pelo curto prazo","On-chain · Longo e curto prazo",2], ["cdd-coortes","Dias-moeda destruídos por grupo","On-chain · Longo e curto prazo",2], ["dormencia-coortes","Dormência do longo e do curto prazo","On-chain · Longo e curto prazo",2], ["oferta-jovem-antiga","Oferta jovem e antiga (6 meses)","On-chain · Longo e curto prazo",2], ["ondas","Ondas HODL","On-chain · Idade das moedas",3], ["cdd","Moedas antigas se mexendo (CDD)","On-chain · Idade das moedas",2], ["vida","Liveliness (o mercado está gastando ou guardando?)","On-chain · Idade das moedas",2], ["moedas-antigas","Moedas paradas há 10 anos ou mais","On-chain · Idade das moedas",0], ["dormencia","Dormência","On-chain · Idade das moedas",2], ["reserve-risk","Reserve Risk","On-chain · Indicadores",3], ["rhodl","RHODL Ratio","On-chain · Indicadores",3], ["termocap","Múltiplo do thermocap","On-chain · Indicadores",2], ["nvt","NVT e NVT Signal","On-chain · Indicadores",2], ["puell","Puell Multiple","On-chain · Indicadores",0], ["aviv","AVIV (MVRV dos ativos)","On-chain · Indicadores",2], ["exaustao","Exaustão do vendedor","On-chain · Indicadores",2], ["risco-venda","Risco de venda","On-chain · Indicadores",2], ["velocidade","Velocidade","On-chain · Indicadores",0], ["s2f","Estoque sobre produção (stock-to-flow)","On-chain · Indicadores",0], ["carteiras","Oferta por tamanho de carteira","On-chain · Oferta",3], ["circulante","Oferta em circulação","On-chain · Oferta",0], ["inflacao-btc","Inflação do bitcoin","On-chain · Oferta",0], ["queimado","Bitcoin provadamente perdido","On-chain · Oferta",0], ["patoshi","Moedas do padrão Patoshi (Satoshi)","On-chain · Oferta",2], ["quantica","Oferta exposta à computação quântica","On-chain · Oferta",2], ["taproot","Adoção do Taproot","On-chain · Transações",0], ["pagamentos","Pagamentos por dia","On-chain · Transações",0], ["volume-transf","Volume transferido na rede","On-chain · Transações",0], ["tx-vbytes","Espaço usado pelas transações","On-chain · Transações",0], ["taxas-part","Taxas na receita dos mineradores","On-chain · Taxas",0], ["taxas-total","Taxas pagas por dia","On-chain · Taxas",0], ["taxa-media","Taxa média por transação","On-chain · Taxas",0], ["inscricoes","Transações com inscrições","On-chain · Inscrições e Runes",0], ["inscricoes-parte","Parte das transações com inscrições","On-chain · Inscrições e Runes",0], ["runes","Operações de Runes","On-chain · Inscrições e Runes",0], ["hashrate","Hashrate e Hash Ribbons","On-chain · Mineração",0], ["dificuldade","Dificuldade","On-chain · Mineração",0], ["pools","Quem minera: pools","On-chain · Mineração",0], ["receita-min","Receita dos mineradores","On-chain · Mineração",0], ["hashprice","Hash price","On-chain · Mineração",0], ["hash-value","Ganho por hashrate em satoshis","On-chain · Mineração",0], ["hashrate-queda","Hashrate abaixo do recorde","On-chain · Mineração",0], ["blocos-dia","Blocos por dia","On-chain · Mineração",0], ["intervalo","Tempo entre blocos","On-chain · Mineração",0], ["tamanho-bloco","Tamanho médio do bloco","On-chain · Mineração",0], ["concentracao","Blocos dos 3 maiores pools","On-chain · Mineração",2], ["utxos","UTXOs existentes","On-chain · UTXOs",0], ["utxos-gastos","UTXOs gastos por dia","On-chain · UTXOs",0], ["gini","Concentração dos UTXOs (Gini)","On-chain · UTXOs",2], ["precos-cointime","Preços do Cointime","On-chain · Cointime",3], ["mvrv-cointime","MVRV ativo, guardado e cointime","On-chain · Cointime",3], ["oferta-ativa","Oferta ativa e guardada","On-chain · Cointime",2], ["investidor-produtor","Peso dos investidores e dos mineradores","On-chain · Cointime",2], ["inflacao-cointime","Inflação ajustada pela vivacidade","On-chain · Cointime",2], ["caps-cointime","Capitalizações do Cointime","On-chain · Cointime",3]];
  /* O mapa inteiro da plataforma, como a coluna da esquerda do Glassnode: grupos que abrem e fecham, sempre visíveis.
     url "paineis/#x" = um painel em grade (assets/paineis.js). pro:1 = só no EB Pro. */
  var ARVORE = [
    {id:"indicadores", nome:"Visão geral", url:"indicadores/", ico:"casa"},
    {grupo:"On-chain", ico:"cubo", itens:[{id:"p-ciclo", nome:"Ciclo e Escala de Richter", url:"paineis/#ciclo"}, {id:"ciclo", nome:"Topo, fundo e recuperação", url:"ciclo/"}, {id:"p-lucro", nome:"Lucro, prejuízo e holders", url:"paineis/#lucro"}, {id:"p-holders", nome:"Holders e SOPR", url:"paineis/#holders"}, {id:"p-rede", nome:"Rede e mineração", url:"paineis/#rede"}]},
    {grupo:"Mercado", ico:"linha", itens:[{id:"p-preco", nome:"Preço e tendência", url:"paineis/#preco"}, {id:"p-etfs", nome:"ETFs dos EUA", url:"paineis/#etfs"}, {id:"etfs", nome:"ETFs: pregão a pregão", url:"etfs/"}, {id:"p-stable", nome:"Stablecoins", url:"paineis/#stablecoins"}]},
    {grupo:"Brasil", ico:"bandeira", itens:[{id:"p-brasil", nome:"Painel Brasil", url:"paineis/#brasil"}, {id:"brasil", nome:"Prêmio ao vivo, imposto e leis", url:"brasil/"}, {id:"impostos-brasil", nome:"Impostos do Brasil", url:"membros/impostos-brasil/", pro:1}]},
    {grupo:"Macro", ico:"globo", itens:[{id:"p-macro", nome:"Juros, câmbio e liquidez", url:"paineis/#macro"}]},
    {grupo:"Ferramentas", ico:"chave", itens:[{id:"dca", nome:"Calculadora DCA", url:"dca/"}, {id:"alocacao", nome:"Simulador de alocação", url:"membros/alocacao/", pro:1}, {id:"imposto", nome:"Imposto sobre bitcoin", url:"membros/imposto/", pro:1}, {id:"carta", nome:"Carta do mês", url:"membros/carta/", pro:1}]},
    {grupo:"Explorar", ico:"lupa", itens:[{id:"graficos", nome:"Todas as métricas", url:"graficos/"}, {id:"metricas", nome:"Catálogo de métricas", url:"metricas/"}, {id:"aprenda", nome:"Aprenda on-chain", url:"aprenda/"}]},
    {id:"painel", nome:"Minha conta", url:"membros/", ico:"estrela", pro:1}
  ];
  var ICO = {casa:"M3 9.5L10 4l7 5.5V16H3z", cubo:"M10 3l6 3.5v7L10 17l-6-3.5v-7zM4 6.5l6 3.5 6-3.5M10 10v7", linha:"M3 15l4-5 3 3 6-8", bandeira:"M5 17V3M5 4h9l-2 3 2 3H5", globo:"M10 3a7 7 0 100 14 7 7 0 000-14zM3 10h14M10 3c2.5 2.6 2.5 11.4 0 14M10 3c-2.5 2.6-2.5 11.4 0 14", chave:"M4 16l6-6M12.5 3.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7z", lupa:"M8.5 3a5.5 5.5 0 110 11 5.5 5.5 0 010-11zM13 13l4 4", estrela:"M10 3l2.1 4.4 4.9.6-3.6 3.3.9 4.8L10 13.8 5.7 16.1l.9-4.8L3 8l4.9-.6z"};
  /* conta: Pro (sessão do Supabase) > conta grátis (cadastro) > visitante */
  var conta = null, logado = false; try{ logado = !!localStorage.getItem("eb-sessao"); conta = JSON.parse(localStorage.getItem("eb-conta") || "null"); }catch(e){}
  var plano = logado ? "pro" : conta ? "gratis" : "visitante";
  document.documentElement.setAttribute("data-plano", plano);
  function el(t, a, f){ var e = document.createElement(t); if(a) for(var k in a){ if(a[k] == null) continue; if(k === "class") e.className = a[k]; else if(k === "text") e.textContent = a[k]; else e.setAttribute(k, a[k]); }
    (f || []).forEach(function(x){ if(x) e.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); return e; }
  function sem(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  /* selo do nível: 3 ou true = Pro, 2 = conta grátis, 0 = aberto */
  function tier(n){ n = n === true ? 3 : n; return n === 3 ? el("span", {class:"pl-tier pro", text:"Pro"}) : n === 2 ? el("span", {class:"pl-tier conta", text:"Conta"}) : el("span", {class:"pl-tier gratis", text:"Aberto"}); }
  function atualId(){ return PAG === "paineis" ? "p-" + (location.hash.slice(1) || "ciclo") : PAG; }
  /* ===== Barra de cima ===== */
  var bMenu = el("button", {type:"button", class:"pl-menu", "aria-label":"Abrir o menu", "aria-expanded":"false"});
  bMenu.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h16M2 10h16M2 15h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var marca = el("a", {class:"pl-marca", href:RAIZ, "aria-label":"Estratégia Bitcoin, início"}, [el("img", {src:RAIZ + "assets/marca/logo.png", alt:"", width:"32", height:"23"}), el("b", {text:"Estratégia Bitcoin"}), el("span", {text:"Plataforma"})]);
  var secoes = el("nav", {class:"pl-secoes", "aria-label":"Atalhos"}, [el("a", {href:RAIZ + "paineis/#ciclo", text:"Painéis"}), el("a", {href:RAIZ + "graficos/", text:"Gráficos"}), el("a", {href:RAIZ + "#pesquisa", text:"Pesquisa"}), el("a", {href:RAIZ + "planos/", text:"Planos", "aria-current":PAG === "planos" ? "true" : null})]);
  var inp = el("input", {type:"search", placeholder:"Buscar métrica ou página", "aria-label":"Buscar métrica ou página", autocomplete:"off", spellcheck:"false"});
  var res = el("div", {class:"pl-res", role:"listbox"});
  var busca = el("div", {class:"pl-busca", role:"search"}, [inp, el("kbd", {text:"/"}), res]);
  busca.insertAdjacentHTML("afterbegin", '<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>');
  var caixaConta = el("div", {class:"pl-conta"}, plano === "pro" ? [el("span", {class:"pl-tier pro", text:"Pro"}), el("a", {class:"pl-bt", href:RAIZ + "membros/", text:"Minha conta"})]
    : plano === "gratis" ? [el("span", {class:"pl-plano", text:"Conta grátis"}), el("a", {class:"pl-bt pl-bt-pro", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=topo", text:"Conhecer o Pro"})]
    : [el("a", {class:"pl-bt", href:RAIZ + "entrar/", text:"Entrar"}), el("a", {class:"pl-bt pl-bt-pro", href:RAIZ + "cadastro/?volta=" + encodeURIComponent(location.pathname + location.search + location.hash), text:"Criar conta grátis"})]);
  var topo = el("header", {class:"pl-topo"}, [bMenu, marca, busca, secoes, caixaConta]);

  /* Busca: métricas (abrem em Gráficos) e páginas */
  var ALVOS = METRICAS.map(function(m){ return {nome:m[1], sub:m[2], pro:m[3], url:RAIZ + "graficos/?m=" + m[0], chave:sem(m[1] + " " + m[2] + " " + m[0])}; });
  ARVORE.forEach(function(g){ (g.itens || [g]).forEach(function(i){ ALVOS.push({nome:i.nome, sub:g.grupo || "Plataforma", pro:i.pro, url:RAIZ + i.url, chave:sem(i.nome + " " + (g.grupo || "")), pag:true}); }); });
  var sel = 0, achados = [];
  function mostrar(){
    var t = sem(inp.value.trim()); res.innerHTML = ""; sel = 0;
    achados = !t ? ALVOS.filter(function(a){ return a.pag; }) : ALVOS.filter(function(a){ return t.split(/\s+/).every(function(p){ return a.chave.indexOf(p) >= 0; }); }).slice(0, 12);
    if(!achados.length){ res.appendChild(el("p", {text:"Nada com esse nome. Tente MVRV, ETF, prêmio, Selic..."})); }
    achados.forEach(function(a, i){ var l = el("a", {href:a.url, role:"option", class:i === 0 ? "sel" : null}, [el("span", {}, [a.nome, " ", el("small", {text:a.sub})]), a.pro ? tier(a.pro) : null]); res.appendChild(l); });
    res.classList.add("on");
  }
  inp.addEventListener("focus", mostrar); inp.addEventListener("input", mostrar);
  inp.addEventListener("keydown", function(e){
    var ls = res.querySelectorAll("a"); if(!ls.length) return;
    if(e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); ls[sel].classList.remove("sel"); sel = (sel + (e.key === "ArrowDown" ? 1 : ls.length - 1)) % ls.length; ls[sel].classList.add("sel"); ls[sel].scrollIntoView({block:"nearest"}); }
    if(e.key === "Enter"){ e.preventDefault(); location.href = ls[sel].getAttribute("href"); }
    if(e.key === "Escape"){ inp.blur(); res.classList.remove("on"); }
  });
  document.addEventListener("click", function(e){ if(!busca.contains(e.target)) res.classList.remove("on"); });
  document.addEventListener("keydown", function(e){ var a = document.activeElement; if(e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(a && a.tagName || "")){ e.preventDefault(); inp.focus(); } });

  /* ===== Menu lateral: a árvore inteira, com filtro, grupos que abrem e fecham e o "Nesta página" ===== */
  var lado = el("aside", {class:"pl-lado", id:"pl-lado", "aria-label":"Menu da plataforma"});
  var veu = el("div", {class:"pl-veu", hidden:""});
  var fechados = {}; try{ fechados = JSON.parse(localStorage.getItem("eb-menu-fechados") || "{}"); }catch(e){}
  function ico(n){ var s2 = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s2.setAttribute("viewBox", "0 0 20 20"); s2.setAttribute("width", "16"); s2.setAttribute("height", "16"); s2.setAttribute("aria-hidden", "true"); s2.setAttribute("class", "pl-ico");
    var p2 = document.createElementNS("http://www.w3.org/2000/svg", "path"); p2.setAttribute("d", ICO[n] || ""); p2.setAttribute("fill", "none"); p2.setAttribute("stroke", "currentColor"); p2.setAttribute("stroke-width", "1.6"); p2.setAttribute("stroke-linejoin", "round"); p2.setAttribute("stroke-linecap", "round"); s2.appendChild(p2); return s2; }
  var filtro = el("input", {type:"search", class:"pl-filtro", placeholder:"Filtrar o menu", "aria-label":"Filtrar o menu", autocomplete:"off"});
  var arvore = el("nav", {class:"pl-arvore", "aria-label":"Plataforma"});
  var links = [];
  function item(i, sub){ var a2 = el("a", {class:"pl-item" + (sub ? " pl-sub" : ""), href:RAIZ + i.url, "data-id":i.id, "data-busca":sem(i.nome)}, [i.ico ? ico(i.ico) : null, el("span", {text:i.nome}), i.pro ? tier(3) : null]); links.push(a2); return a2; }
  ARVORE.forEach(function(g){
    if(!g.grupo){ arvore.appendChild(item(g)); return; }
    var aberto = !fechados[g.grupo];
    var corpo = el("div", {class:"pl-gcorpo"}); g.itens.forEach(function(i){ corpo.appendChild(item(i, true)); });
    var bt = el("button", {type:"button", class:"pl-gbt", "aria-expanded":String(aberto)}, [ico(g.ico), el("span", {text:g.grupo}), el("i", {class:"pl-seta", "aria-hidden":"true"})]);
    corpo.hidden = !aberto;
    bt.addEventListener("click", function(){ var on = bt.getAttribute("aria-expanded") !== "true"; bt.setAttribute("aria-expanded", String(on)); corpo.hidden = !on; if(on) delete fechados[g.grupo]; else fechados[g.grupo] = 1; try{ localStorage.setItem("eb-menu-fechados", JSON.stringify(fechados)); }catch(e){} });
    arvore.appendChild(el("div", {class:"pl-grupo", "data-grupo":g.grupo}, [bt, corpo]));
  });
  filtro.addEventListener("input", function(){
    var t = sem(filtro.value.trim());
    arvore.querySelectorAll(".pl-grupo").forEach(function(gr){ var vis = 0; gr.querySelectorAll(".pl-item").forEach(function(a2){ var ok = !t || a2.getAttribute("data-busca").indexOf(t) >= 0 || sem(gr.getAttribute("data-grupo")).indexOf(t) >= 0; a2.hidden = !ok; if(ok) vis++; }); gr.hidden = !vis; if(t && vis){ gr.querySelector(".pl-gcorpo").hidden = false; } });
    arvore.querySelectorAll(":scope > .pl-item").forEach(function(a2){ a2.hidden = !!t && a2.getAttribute("data-busca").indexOf(t) < 0; });
  });
  var nestaBox = el("div", {class:"pl-nesta", id:"pl-nesta"});
  function marcarAtual(){
    var id = atualId(), achou = null;
    links.forEach(function(a2){ var on = a2.getAttribute("data-id") === id; a2.setAttribute("aria-current", on ? "page" : "false"); if(on) achou = a2; });
    if(achou){ var gr = achou.closest(".pl-grupo"); if(gr){ gr.querySelector(".pl-gcorpo").hidden = false; gr.querySelector(".pl-gbt").setAttribute("aria-expanded", "true"); } achou.parentNode.insertBefore(nestaBox, achou.nextSibling); }
  }
  window.addEventListener("hashchange", marcarAtual);
  var daSecao = el("div", {class:"pl-da-secao"});
  lado.appendChild(el("div", {class:"pl-filtro-box"}, [filtro]));
  lado.appendChild(daSecao);
  lado.appendChild(arvore);
  lado.appendChild(el("nav", {class:"pl-mob-links", "aria-label":"Atalhos"}, [el("a", {href:RAIZ + "planos/", text:"Planos"}), el("a", {href:RAIZ + "#pesquisa", text:"Pesquisa"}), el("a", {href:RAIZ, text:"Site"})]));
  if(plano !== "pro"){
    lado.appendChild(el("div", {class:"pl-promo"}, plano === "visitante" ? [el("span", {class:"pl-tier gratis", text:"Grátis"}), el("b", {text:"Crie sua conta grátis"}),
      el("p", {text:"Os insights do EB (Prêmio Brasil, Bitcoin × CDI, fundos brasileiros e mais), 4 anos de histórico e um texto pago da newsletter por mês."}),
      el("a", {href:RAIZ + "cadastro/?volta=" + encodeURIComponent(location.pathname + location.search + location.hash), text:"Criar conta grátis"})]
      : [el("span", {class:"pl-tier pro", text:"EB Pro"}), el("b", {text:"Tudo, desde 2010, e a estratégia"}),
      el("p", {text:"Níveis da Escala de Richter e alertas, histórico dia a dia desde 2010, comparar, ferramentas, pesquisa e o analista."}),
      el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=lateral", text:"Comparar os planos"})]));
  }
  function gaveta(on){ lado.classList.toggle("aberto", on); veu.hidden = !on; bMenu.setAttribute("aria-expanded", String(on)); document.body.classList.toggle("pl-preso", on); }
  bMenu.addEventListener("click", function(){ gaveta(!lado.classList.contains("aberto")); });
  veu.addEventListener("click", function(){ gaveta(false); });
  lado.addEventListener("click", function(e){ if(e.target.closest("a")) gaveta(false); });
  document.addEventListener("keydown", function(e){ if(e.key === "Escape") gaveta(false); });

  /* ===== Rodapé ===== */
  var rod = el("footer", {class:"pl-rodape"}, [
    el("span", {text:"© " + new Date().getFullYear() + " Estratégia Bitcoin. Conteúdo educativo, não é recomendação de investimento."}),
    el("nav", {"aria-label":"Rodapé"}, [el("a", {href:RAIZ, text:"Site"}), el("a", {href:RAIZ + "#textos", text:"Textos"}), el("a", {href:RAIZ + "relatorio/", text:"Relatório 2027"}), el("a", {href:RAIZ + "biblioteca/", text:"Biblioteca"}), el("a", {href:RAIZ + "termos/", text:"Termos"}), el("a", {href:RAIZ + "privacidade/", text:"Privacidade"})])
  ]);

  function montar(){
    document.body.classList.add("pl");
    if(LADO === "nenhum") document.body.classList.add("pl-sem-lado");
    document.body.insertBefore(veu, document.body.firstChild);
    document.body.insertBefore(lado, document.body.firstChild);
    document.body.insertBefore(topo, document.body.firstChild);
    var main = document.querySelector("body > main");
    if(main && main.nextSibling) main.parentNode.insertBefore(rod, main.nextSibling); else document.body.appendChild(rod);
    marcarAtual(); nesta();
    if(LADO === "proprio"){ var meu = document.querySelector("[data-pl-lado]"); if(meu){ lado.insertBefore(meu, daSecao); } }
    if(plano === "visitante" && main && !document.body.classList.contains("pl-livre")) parede(main);
  }
  /* Sem conta, a Plataforma fica fechada: o conteúdo fica borrado (assets/plataforma.css) e inerte, e o convite da conta
     grátis fica por cima. Volta para esta mesma página depois do cadastro. */
  function parede(main){
    main.inert = true; main.setAttribute("aria-hidden", "true");
    var aqui = encodeURIComponent(location.pathname + location.search + location.hash);
    document.body.appendChild(el("div", {class:"pl-parede"}, [el("div", {class:"pl-parede-c", role:"dialog", "aria-modal":"false", "aria-labelledby":"pl-parede-t"}, [
      el("span", {class:"pl-tier gratis", text:"Grátis"}),
      el("h2", {id:"pl-parede-t", text:"Crie sua conta grátis para abrir a plataforma"}),
      el("p", {text:"Só o seu e-mail, sem cartão. Na hora você vê:"}),
      el("ul", {}, [el("li", {text:"A leitura do dia: Zona Richter, Termômetro e macro"}), el("li", {text:"As métricas abertas, com 4 anos de histórico"}),
        el("li", {text:"Os insights do EB: Prêmio Brasil, Bitcoin × CDI, fundos brasileiros e mais"}), el("li", {text:"Um texto pago da newsletter por mês"})]),
      el("a", {class:"pl-bt pl-bt-pro", href:RAIZ + "cadastro/?volta=" + aqui, text:"Criar conta grátis"}),
      el("p", {class:"pl-parede-p"}, ["Já criou em outro aparelho? Use o mesmo e-mail. Cliente EB Pro? ", el("a", {href:RAIZ + "entrar/", text:"Entrar"}), "."])
    ])]));
  }
  /* "Nesta página": as seções com título viram atalhos, com a atual marcada */
  function nesta(){
    var alvo = nestaBox; if(PAG === "paineis" || PAG === "graficos") return;
    var secs = Array.prototype.filter.call(document.querySelectorAll("main section[id]"), function(s){ return s.querySelector("h2") && s.offsetParent !== null; });
    var links = secs.map(function(s){ var h = s.querySelector("h2"); var a = el("a", {class:"pl-ancora", href:"#" + s.id, text:(s.getAttribute("data-curto") || h.textContent).trim().replace(/\s+/g, " ").slice(0, 46)}); alvo.appendChild(a); return a; });
    if(!("IntersectionObserver" in window) || !links.length) return;
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ var i = secs.indexOf(e.target); links.forEach(function(l, k){ l.classList.toggle("on", k === i); }); } }); }, {rootMargin:"-30% 0px -60% 0px"});
    secs.forEach(function(s){ io.observe(s); });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
  /* Para páginas com menu próprio (Gráficos): põe um bloco no menu lateral e abre a gaveta no celular. */
  function ladoProprio(no){ daSecao.innerHTML = ""; daSecao.appendChild(no); arvore.querySelectorAll(".pl-grupo").forEach(function(gr){ gr.querySelector(".pl-gcorpo").hidden = true; gr.querySelector(".pl-gbt").setAttribute("aria-expanded", "false"); }); arvore.classList.add("pl-arvore-compacta"); }
  function abrir(){ gaveta(true); setTimeout(function(){ daSecao.scrollIntoView({block:"start"}); var i = daSecao.querySelector("input"); if(i) i.focus(); }, 60); }
  window.EBPL = {raiz:RAIZ, metricas:METRICAS, arvore:ARVORE, plano:plano, conta:conta, ladoProprio:ladoProprio, abrir:abrir, fechar:function(){ gaveta(false); }};
})();
