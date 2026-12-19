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
  var METRICAS = [["mvrv", "MVRV e Zona Richter", "Ciclo", 0], ["realizado", "Preço realizado", "Ciclo", 0], ["custos", "Níveis da Escala: custo de curto e longo prazo", "Ciclo", 3], ["nupl", "NUPL (lucro não realizado)", "Ciclo", 0], ["zscore", "MVRV Z-Score", "Ciclo", 3], ["osc", "Oscilador de tendência do MVRV", "Ciclo", 2], ["lucro", "Oferta em lucro", "Ciclo", 3], ["ondas", "Ondas HODL", "Ciclo", 3], ["rcv", "Capitalização realizada: variação semanal", "Ciclo", 2], ["bandas", "Bandas do preço realizado", "Ciclo", 3], ["tmm", "Média real do mercado e CVDD", "Ciclo", 3], ["mm2a", "Múltiplo da média de 2 anos", "Ciclo", 0], ["golden", "Golden Ratio Multiplier", "Ciclo", 0], ["delta", "Delta price", "Ciclo", 2], ["mvrv-pct", "Percentil histórico do MVRV", "Ciclo", 2], ["tempo-zona", "Tempo na zona da Escala de Richter", "Ciclo", 2], ["sharpe", "Sharpe de 1 ano", "Ciclo", 2], ["sopr", "SOPR (lucro de quem vende)", "Holders e SOPR", 0], ["sopr-coortes", "SOPR de curto e de longo prazo", "Holders e SOPR", 2], ["cdd", "Moedas antigas se mexendo (CDD)", "Holders e SOPR", 2], ["vida", "Liveliness (o mercado está gastando ou guardando?)", "Holders e SOPR", 2], ["oferta-coortes", "Oferta de curto e de longo prazo", "Holders e SOPR", 2], ["lucro-coortes", "Curto e longo prazo no lucro", "Holders e SOPR", 3], ["urpd", "Mapa de custo (URPD)", "Holders e SOPR", 3], ["sth-mvrv", "MVRV de curto prazo", "Holders e SOPR", 3], ["lth-mvrv", "MVRV de longo prazo", "Holders e SOPR", 3], ["nupl-coortes", "NUPL de curto e de longo prazo", "Holders e SOPR", 2], ["rp-idades", "Preço realizado por faixa de idade", "Holders e SOPR", 3], ["moedas-antigas", "Moedas paradas há 10 anos ou mais", "Holders e SOPR", 0], ["lucro-prejuizo", "Lucro e prejuízo realizados", "Holders e SOPR", 2], ["nrpl", "Resultado líquido realizado (NRPL)", "Holders e SOPR", 2], ["lp-razao", "Razão lucro/prejuízo realizado", "Holders e SOPR", 3], ["asopr", "SOPR ajustado (aSOPR)", "Holders e SOPR", 2], ["dormencia", "Dormência", "Holders e SOPR", 2], ["reserve-risk", "Reserve Risk", "Holders e SOPR", 3], ["rhodl", "RHODL Ratio", "Holders e SOPR", 3], ["termocap", "Múltiplo do thermocap", "Holders e SOPR", 2], ["nvt", "NVT e NVT Signal", "Holders e SOPR", 2], ["carteiras", "Oferta por tamanho de carteira", "Holders e SOPR", 3], ["baleias", "Baleias: endereços com 1.000 BTC ou mais", "Holders e SOPR", 2], ["inteiros", "Endereços com 1 BTC ou mais", "Holders e SOPR", 0], ["mm200s", "Média de 200 semanas", "Preço", 0], ["pi", "Pi Cycle Top", "Preço", 0], ["lei", "Lei de potência", "Preço", 2], ["queda", "Queda desde a máxima histórica", "Preço", 0], ["vol", "Volatilidade", "Preço", 0], ["velas", "Velas semanais do preço", "Preço", 0], ["rsi", "RSI semanal", "Preço", 0], ["macd", "MACD semanal", "Preço", 0], ["bollinger", "Bandas de Bollinger (20 semanas)", "Preço", 0], ["bollinger-largura", "Aperto das bandas de Bollinger", "Preço", 0], ["medias-21-55", "Cruzamento das médias de 21 e 55 semanas", "Preço", 0], ["z200", "Z-score do preço (200 dias)", "Preço", 0], ["mayer", "Múltiplo de Mayer", "Preço", 0], ["tendencia", "Força da tendência", "Preço", 2], ["viradas", "Pontos de virada da tendência", "Preço", 0], ["adocao", "Momentum da adoção", "Rede e mineração", 2], ["atividade", "Endereços ativos e transações", "Rede e mineração", 0], ["puell", "Puell Multiple", "Rede e mineração", 0], ["hashrate", "Hashrate e Hash Ribbons", "Rede e mineração", 0], ["dificuldade", "Dificuldade", "Rede e mineração", 0], ["pools", "Quem minera: pools", "Rede e mineração", 0], ["enderecos", "Endereços com saldo", "Rede e mineração", 0], ["novos", "Endereços novos e transações por dia", "Rede e mineração", 0], ["receita-min", "Receita dos mineradores", "Rede e mineração", 0], ["taxas-part", "Taxas na receita dos mineradores", "Rede e mineração", 0], ["hashprice", "Hash price", "Rede e mineração", 0], ["taproot", "Adoção do Taproot", "Rede e mineração", 0], ["etf-fluxo", "Fluxo diário dos ETFs", "ETFs e derivativos", 0], ["etf-saldo", "Bitcoin guardado nos ETFs", "ETFs e derivativos", 0], ["etf-custo", "Custo médio estimado dos ETFs", "ETFs e derivativos", 3], ["cot", "Posição na CME por tipo de participante (COT)", "ETFs e derivativos", 0], ["cme-oi", "Open interest no futuro da CME", "ETFs e derivativos", 0], ["cme-fundos", "Fundos vendidos e gestoras compradas na CME (basis trade)", "ETFs e derivativos", 0], ["cme-quem", "Quem está comprado no futuro da CME", "ETFs e derivativos", 0], ["cme-alav", "Alavancagem institucional: CME sobre o valor de mercado", "ETFs e derivativos", 0], ["st-oferta", "Stablecoins em dólar: USDT e USDC", "Stablecoins", 0], ["usdt-premio", "Prêmio do dólar cripto (USDT no Brasil)", "Stablecoins", 2], ["ssr", "SSR: o poder de compra das stablecoins", "Stablecoins", 2], ["premio", "Prêmio Brasil", "Brasil", 2], ["btc-cdi", "Bitcoin × CDI, IPCA e dólar", "Brasil", 2], ["btc-brl", "Bitcoin em reais", "Brasil", 0], ["fundos-fluxo", "Fundos brasileiros: entrada por semana", "Brasil", 2], ["fundos-pl", "Fundos brasileiros: patrimônio", "Brasil", 2], ["fundos-ranking", "Fundos brasileiros: fundo a fundo", "Brasil", 3], ["fundos-pl-fundo", "Fundos brasileiros: patrimônio por fundo", "Brasil", 3], ["queda-reais", "Bitcoin em reais: máxima e queda", "Brasil", 0], ["juro-real-br", "Juro real brasileiro", "Brasil", 0], ["juros-br", "Selic e inflação (IPCA 12 meses)", "Macro", 0], ["dolar", "Dólar", "Macro", 0], ["juros-eua", "Juro do Fed e Treasury de 10 anos", "Macro", 0], ["m2", "M2 dos EUA", "Macro", 0], ["balanco", "Balanço do Fed", "Macro", 0], ["dxy", "Força do dólar no mundo", "Macro", 0], ["juro-real-eua", "Juro real e inflação esperada nos EUA", "Macro", 0], ["liquidez", "Liquidez líquida do Fed", "Macro", 0]];
  /* O mapa inteiro da plataforma, como a coluna da esquerda do Glassnode: grupos que abrem e fecham, sempre visíveis.
     url "paineis/#x" = um painel em grade (assets/paineis.js). pro:1 = só no EB Pro. */
  var ARVORE = [
    {id:"indicadores", nome:"Visão geral", url:"indicadores/", ico:"casa"},
    {grupo:"On-chain", ico:"cubo", itens:[{id:"p-ciclo", nome:"Ciclo e Escala de Richter", url:"paineis/#ciclo"}, {id:"p-lucro", nome:"Lucro, prejuízo e holders", url:"paineis/#lucro"}, {id:"p-holders", nome:"Holders e SOPR", url:"paineis/#holders"}, {id:"p-rede", nome:"Rede e mineração", url:"paineis/#rede"}]},
    {grupo:"Mercado", ico:"linha", itens:[{id:"p-preco", nome:"Preço e tendência", url:"paineis/#preco"}, {id:"p-etfs", nome:"ETFs dos EUA", url:"paineis/#etfs"}, {id:"etfs", nome:"ETFs: pregão a pregão", url:"etfs/"}, {id:"p-stable", nome:"Stablecoins", url:"paineis/#stablecoins"}]},
    {grupo:"Brasil", ico:"bandeira", itens:[{id:"p-brasil", nome:"Painel Brasil", url:"paineis/#brasil"}, {id:"brasil", nome:"Prêmio ao vivo, imposto e leis", url:"brasil/"}, {id:"impostos-brasil", nome:"Impostos do Brasil", url:"membros/impostos-brasil/", pro:1}]},
    {grupo:"Macro", ico:"globo", itens:[{id:"p-macro", nome:"Juros, câmbio e liquidez", url:"paineis/#macro"}]},
    {grupo:"Ferramentas", ico:"chave", itens:[{id:"dca", nome:"Calculadora DCA", url:"dca/"}, {id:"laboratorio", nome:"Laboratório de estratégias", url:"laboratorio/"}, {id:"alocacao", nome:"Simulador de alocação", url:"membros/alocacao/", pro:1}, {id:"imposto", nome:"Imposto sobre bitcoin", url:"membros/imposto/", pro:1}, {id:"carta", nome:"Carta do mês", url:"membros/carta/", pro:1}]},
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
      el("p", {text:"Os insights do EB (Prêmio Brasil, Bitcoin × CDI, fundos brasileiros e mais), 4 anos de histórico e os textos pagos da newsletter."}),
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
