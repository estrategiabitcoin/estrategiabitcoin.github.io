/* Plataforma Estratégia Bitcoin: monta a casca comum das páginas de dados (como o Glassnode Studio).
   Uso na página: <body class="pl"> ... <script src="(raiz)assets/plataforma.js" data-pagina="etfs" defer></script>
   data-lado="proprio": a página põe o próprio menu lateral (Gráficos). data-lado="nenhum": sem menu lateral.
   Barra de cima: seções, busca de métricas e páginas (tecla /), conta. Menu lateral: itens da seção e "Nesta página".
   METRICAS é gerada de assets/pro/catalogo.js (id, nome, grupo, só Pro): mudou o catálogo, atualize aqui. */
(function(){
  "use strict";
  var me = document.currentScript;
  var RAIZ = me.src.replace(/assets\/plataforma\.js.*$/, "");
  var PAG = me.getAttribute("data-pagina") || "", LADO = me.getAttribute("data-lado") || "";
  var METRICAS = [["mvrv","MVRV e Zona Richter","Ciclo",0],["realizado","Preço realizado","Ciclo",0],["custos","Níveis da Escala: custo de curto e longo prazo","Ciclo",1],["nupl","NUPL (lucro não realizado)","Ciclo",0],["zscore","MVRV Z-Score","Ciclo",1],["osc","Oscilador de tendência do MVRV","Ciclo",0],["lucro","Oferta em lucro","Ciclo",1],["ondas","Ondas HODL","Ciclo",1],["rcv","Capitalização realizada: variação semanal","Ciclo",0],["mm200s","Média de 200 semanas","Preço",0],["pi","Pi Cycle Top","Preço",0],["lei","Lei de potência","Preço",0],["queda","Queda desde a máxima histórica","Preço",0],["vol","Volatilidade","Preço",0],["adocao","Momentum da adoção","Rede e mineração",0],["atividade","Endereços ativos e transações","Rede e mineração",0],["puell","Puell Multiple","Rede e mineração",0],["hashrate","Hashrate e Hash Ribbons","Rede e mineração",1],["dificuldade","Dificuldade","Rede e mineração",1],["etf-fluxo","Fluxo diário dos ETFs","ETFs dos EUA",0],["etf-saldo","Bitcoin guardado nos ETFs","ETFs dos EUA",0],["etf-custo","Custo médio estimado dos ETFs","ETFs dos EUA",1],["premio","Prêmio Brasil","Brasil",0],["btc-cdi","Bitcoin × CDI, IPCA e dólar","Brasil",0],["btc-brl","Bitcoin em reais","Brasil",0],["fundos-fluxo","Fundos brasileiros: entrada por semana","Brasil",0],["fundos-pl","Fundos brasileiros: patrimônio","Brasil",0],["fundos-ranking","Fundos brasileiros: fundo a fundo","Brasil",1],["fundos-pl-fundo","Fundos brasileiros: patrimônio por fundo","Brasil",1],["juros-br","Selic e inflação (IPCA 12 meses)","Macro",0],["dolar","Dólar","Macro",0],["juros-eua","Juro do Fed e Treasury de 10 anos","Macro",0],["m2","M2 dos EUA","Macro",0],["balanco","Balanço do Fed","Macro",0]];
  var SECOES = [
    {id:"visao", nome:"Visão geral", itens:[{id:"indicadores", nome:"Ciclo hoje", url:"indicadores/"}]},
    {id:"graficos", nome:"Gráficos", itens:[{id:"graficos", nome:"Todas as métricas", url:"graficos/"}]},
    {id:"paineis", nome:"Painéis", itens:[{id:"etfs", nome:"ETFs de bitcoin", url:"etfs/"}, {id:"brasil", nome:"Brasil", url:"brasil/"}, {id:"painel", nome:"Meu painel", url:"membros/", pro:1}]},
    {id:"ferramentas", nome:"Ferramentas", itens:[{id:"dca", nome:"Calculadora DCA", url:"dca/"}, {id:"alocacao", nome:"Simulador de alocação", url:"membros/alocacao/", pro:1}, {id:"imposto", nome:"Imposto sobre bitcoin", url:"membros/imposto/", pro:1}, {id:"carta", nome:"Carta do mês", url:"membros/carta/", pro:1}]},
    {id:"academia", nome:"Academia", itens:[{id:"aprenda", nome:"Aprenda on-chain", url:"aprenda/"}, {id:"metricas", nome:"Catálogo de métricas", url:"metricas/"}]}
  ];
  var EXTRA = [{id:"conteudo", sec:"paineis"}, {id:"admin", sec:"paineis"}];

  function el(t, a, f){ var e = document.createElement(t); if(a) for(var k in a){ if(a[k] == null) continue; if(k === "class") e.className = a[k]; else if(k === "text") e.textContent = a[k]; else e.setAttribute(k, a[k]); }
    (f || []).forEach(function(x){ if(x) e.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); return e; }
  function sem(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function tier(pro){ return el("span", {class:"pl-tier " + (pro ? "pro" : "gratis"), text:pro ? "Pro" : "Grátis"}); }
  var secAtual = null, itemAtual = null;
  SECOES.forEach(function(s){ s.itens.forEach(function(i){ if(i.id === PAG){ secAtual = s; itemAtual = i; } }); });
  EXTRA.forEach(function(x){ if(x.id === PAG) secAtual = SECOES.filter(function(s){ return s.id === x.sec; })[0]; });
  var logado = false; try{ logado = !!localStorage.getItem("eb-sessao"); }catch(e){}

  /* ===== Barra de cima ===== */
  var bMenu = el("button", {type:"button", class:"pl-menu", "aria-label":"Abrir o menu", "aria-expanded":"false"});
  bMenu.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h16M2 10h16M2 15h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var marca = el("a", {class:"pl-marca", href:RAIZ, "aria-label":"Estratégia Bitcoin, início"}, [el("img", {src:RAIZ + "assets/marca/logo.png", alt:"", width:"32", height:"23"}), el("b", {text:"Estratégia Bitcoin"}), el("span", {text:"Plataforma"})]);
  var secoes = el("nav", {class:"pl-secoes", "aria-label":"Seções da plataforma"});
  SECOES.forEach(function(s){ secoes.appendChild(el("a", {href:RAIZ + s.itens[0].url, "aria-current":s === secAtual ? "true" : null, text:s.nome})); });
  var inp = el("input", {type:"search", placeholder:"Buscar métrica ou página", "aria-label":"Buscar métrica ou página", autocomplete:"off", spellcheck:"false"});
  var res = el("div", {class:"pl-res", role:"listbox"});
  var busca = el("div", {class:"pl-busca", role:"search"}, [inp, el("kbd", {text:"/"}), res]);
  busca.insertAdjacentHTML("afterbegin", '<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>');
  var conta = el("div", {class:"pl-conta"}, [
    logado ? el("a", {class:"pl-bt", href:RAIZ + "membros/", text:"Área Pro"}) : el("a", {class:"pl-bt", href:RAIZ + "entrar/", text:"Entrar"}),
    logado ? null : el("a", {class:"pl-bt pl-bt-pro", href:RAIZ + "pro/?utm_source=plataforma&utm_medium=topo", text:"EB Pro"})
  ]);
  var topo = el("header", {class:"pl-topo"}, [bMenu, marca, secoes, busca, conta]);

  /* Busca: métricas (abrem em Gráficos) e páginas */
  var ALVOS = METRICAS.map(function(m){ return {nome:m[1], sub:m[2], pro:m[3], url:RAIZ + "graficos/?m=" + m[0], chave:sem(m[1] + " " + m[2] + " " + m[0])}; });
  SECOES.forEach(function(s){ s.itens.forEach(function(i){ ALVOS.push({nome:i.nome, sub:s.nome, pro:i.pro, url:RAIZ + i.url, chave:sem(i.nome + " " + s.nome), pag:true}); }); });
  var sel = 0, achados = [];
  function mostrar(){
    var t = sem(inp.value.trim()); res.innerHTML = ""; sel = 0;
    achados = !t ? ALVOS.filter(function(a){ return a.pag; }) : ALVOS.filter(function(a){ return t.split(/\s+/).every(function(p){ return a.chave.indexOf(p) >= 0; }); }).slice(0, 12);
    if(!achados.length){ res.appendChild(el("p", {text:"Nada com esse nome. Tente MVRV, ETF, prêmio, Selic..."})); }
    achados.forEach(function(a, i){ var l = el("a", {href:a.url, role:"option", class:i === 0 ? "sel" : null}, [el("span", {}, [a.nome, " ", el("small", {text:a.sub})]), tier(a.pro)]); res.appendChild(l); });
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

  /* ===== Menu lateral ===== */
  var lado = el("aside", {class:"pl-lado", id:"pl-lado", "aria-label":"Menu da plataforma"});
  var veu = el("div", {class:"pl-veu", hidden:""});
  function item(i){ return el("a", {class:"pl-item", href:RAIZ + i.url, "aria-current":i === itemAtual ? "page" : null}, [el("span", {text:i.nome}), i.pro ? tier(1) : null]); }
  /* no celular a gaveta mostra todas as seções */
  var todas = el("div", {class:"pl-gaveta-secoes"});
  SECOES.forEach(function(s){ todas.appendChild(el("p", {class:"pl-gnome", text:s.nome})); s.itens.forEach(function(i){ todas.appendChild(item(i)); }); });
  lado.appendChild(todas);
  var daSecao = el("div", {class:"pl-da-secao"});
  if(secAtual && LADO !== "proprio"){
    daSecao.appendChild(el("p", {class:"pl-gnome", text:secAtual.nome}));
    secAtual.itens.forEach(function(i){ daSecao.appendChild(item(i)); if(i === itemAtual) daSecao.appendChild(el("div", {class:"pl-nesta", id:"pl-nesta"})); });
  }
  lado.appendChild(daSecao);
  if(!logado){
    var promo = el("div", {class:"pl-promo"}, [el("span", {class:"pl-tier pro", text:"EB Pro"}), el("b", {text:"Os níveis, os alertas e o dia a dia"}),
      el("p", {text:"Níveis da Escala de Richter, histórico diário, painel pessoal, ferramentas e o analista. R$ 10 mil por ano."}),
      el("a", {href:RAIZ + "pro/?utm_source=plataforma&utm_medium=lateral", text:"Conhecer o EB Pro"})]);
    lado.appendChild(promo);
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
    nesta();
    if(LADO === "proprio"){ var meu = document.querySelector("[data-pl-lado]"); if(meu){ lado.insertBefore(meu, daSecao); } }
  }
  /* "Nesta página": as seções com título viram atalhos, com a atual marcada */
  function nesta(){
    var alvo = document.getElementById("pl-nesta"); if(!alvo) return;
    var secs = Array.prototype.filter.call(document.querySelectorAll("main section[id]"), function(s){ return s.querySelector("h2") && s.offsetParent !== null; });
    var links = secs.map(function(s){ var h = s.querySelector("h2"); var a = el("a", {class:"pl-ancora", href:"#" + s.id, text:(s.getAttribute("data-curto") || h.textContent).trim().replace(/\s+/g, " ").slice(0, 46)}); alvo.appendChild(a); return a; });
    if(!("IntersectionObserver" in window) || !links.length) return;
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ var i = secs.indexOf(e.target); links.forEach(function(l, k){ l.classList.toggle("on", k === i); }); } }); }, {rootMargin:"-30% 0px -60% 0px"});
    secs.forEach(function(s){ io.observe(s); });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
  /* Para páginas com menu próprio (Gráficos): põe um bloco no menu lateral e abre a gaveta no celular. */
  function ladoProprio(no){ daSecao.innerHTML = ""; daSecao.appendChild(no); }
  function abrir(){ gaveta(true); setTimeout(function(){ daSecao.scrollIntoView({block:"start"}); var i = daSecao.querySelector("input"); if(i) i.focus(); }, 60); }
  window.EBPL = {raiz:RAIZ, metricas:METRICAS, secoes:SECOES, ladoProprio:ladoProprio, abrir:abrir, fechar:function(){ gaveta(false); }};
})();
