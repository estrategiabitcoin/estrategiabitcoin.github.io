/* EB Inteligência · /membros/indicadores/: gráficos históricos dos indicadores do nó do EB (estilo Glassnode / LookIntoBitcoin).
   Dado só por serie_indicadores e serie_rede (membro Pro). A página desenha; não exporta o dado bruto. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  var C = {branco:"#ffffff", ouro:"#fddd10", verm:"#f87171", verde:"#16a34a", azul:"#60a5fa", roxo:"#c084fc", cinza:"#737373"};
  var ONDAS_COR = ["#fef08a","#fde047","#facc15","#f59e0b","#f97316","#ef4444","#a855f7","#6366f1","#3b82f6","#0ea5e9","#14b8a6","#16a34a"];
  var usd = function(v){ return v == null || isNaN(v) ? "–" : "US$ " + Math.round(v).toLocaleString("pt-BR"); };
  var num = function(v, c){ return v == null || isNaN(v) ? "–" : Number(v).toLocaleString("pt-BR", {minimumFractionDigits:c, maximumFractionDigits:c}); };
  var pct = function(v){ return v == null || isNaN(v) ? "–" : num(v, 1) + "%"; };
  var ehs = function(v){ return v == null || isNaN(v) ? "–" : num(v, v < 10 ? 2 : 0) + " EH/s"; };
  var tri = function(v){ return v == null || isNaN(v) ? "–" : num(v / 1e12, 1) + " T"; };

  // médias e utilidades de série
  function media(v, n){ var out = [], s = 0, q = 0; for(var i = 0; i < v.length; i++){ var x = v[i]; if(x != null){ s += x; q++; } if(i >= n && v[i - n] != null){ s -= v[i - n]; q--; } out.push(i >= n - 1 && q >= n * .8 ? s / q : null); } return out; }
  function col(rows, i){ return rows.map(function(r){ return r[i] == null ? null : Number(r[i]); }); }
  var sinal = function(v){ return v == null || isNaN(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 1) + "%"; };
  var reais = function(v){ if(v == null || isNaN(v)) return "–"; var a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e9 ? s + "R$ " + num(a / 1e9, 2) + " bi" : a >= 1e6 ? s + "R$ " + num(a / 1e6, 1) + " mi" : s + "R$ " + num(a, 0); };
  // volatilidade anualizada (% ao ano) de n dias, pelos retornos diários em log
  function volat(p, n){
    var r = p.map(function(x, i){ return i && x && p[i - 1] ? Math.log(x / p[i - 1]) : null; });
    return r.map(function(_, i){ if(i < n) return null; var s = 0, q = 0, c = 0; for(var k = i - n + 1; k <= i; k++){ if(r[k] == null) continue; s += r[k]; q += r[k] * r[k]; c++; } if(c < n * .8) return null; var m = s / c; return Math.sqrt(Math.max(0, q / c - m * m)) * Math.sqrt(365) * 100; });
  }
  // lei de potência: log10(preço) = a + b·log10(dias desde 03/01/2009), ajustada nos dias desde 2011; faixas = 5% e 95% dos resíduos
  var GEN = Date.UTC(2009, 0, 3);
  function leiPotencia(d){
    var X = [], Y = [];
    d.forEach(function(r){ if(r[0] >= "2011-01-01" && r[1] > 0){ X.push(Math.log10((Date.parse(r[0] + "T00:00:00Z") - GEN) / 864e5)); Y.push(Math.log10(r[1])); } });
    if(X.length < 365) return null;
    var mx = X.reduce(function(a, b){ return a + b; }, 0) / X.length, my = Y.reduce(function(a, b){ return a + b; }, 0) / Y.length, sxy = 0, sxx = 0;
    X.forEach(function(x, i){ sxy += (x - mx) * (Y[i] - my); sxx += (x - mx) * (x - mx); });
    var b = sxy / sxx, a = my - b * mx, res = X.map(function(x, i){ return Y[i] - (a + b * x); }).sort(function(p, q){ return p - q; });
    var q = function(f){ return res[Math.floor((res.length - 1) * f)]; }, r05 = q(.05), r95 = q(.95);
    var t = d.map(function(r){ var dd = (Date.parse(r[0] + "T00:00:00Z") - GEN) / 864e5; return dd > 0 ? a + b * Math.log10(dd) : null; });
    return {meio:t.map(function(v){ return v == null ? null : Math.pow(10, v); }), baixo:t.map(function(v){ return v == null ? null : Math.pow(10, v + r05); }), cima:t.map(function(v){ return v == null ? null : Math.pow(10, v + r95); })};
  }

  // cada métrica: fonte (on = nó/UTXO, rede = mineração), linhas(dados) → [{nome, cor, v, fina}]
  var GRUPOS = [
    {nome:"Valor e custo", itens:[
      {id:"realizado", fonte:"on", nome:"Preço realizado", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Preço realizado", cor:C.ouro, v:col(d,2)}]; },
       texto:"Custo médio de todo o bitcoin em circulação: cada moeda vale o preço do dia em que se moveu pela última vez. Abaixo dele, a rede inteira está no prejuízo; historicamente foi a zona de acumulação."},
      {id:"custos", fonte:"on", nome:"Custo de curto e longo prazo", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Curto prazo (< 155 dias)", cor:C.verm, v:col(d,3)}, {nome:"Longo prazo (155 dias ou mais)", cor:C.verde, v:col(d,4)}]; },
       texto:"Custo médio de quem mexeu nas moedas nos últimos 155 dias (curto prazo) e de quem segura há mais tempo (longo prazo). O custo do curto prazo costuma virar suporte nas altas e resistência nas quedas."},
      {id:"lucro", fonte:"on", nome:"Oferta em lucro", fmt:pct, min:0, max:100, area:true,
       linhas:function(d){ return [{nome:"Oferta em lucro", cor:C.verde, v:col(d,6)}]; },
       texto:"Parte do bitcoin em circulação comprada abaixo do preço de hoje. Perto de 100% indica mercado aquecido; abaixo de 50%, a maioria está no prejuízo."},
      {id:"rcv", fonte:"on", nome:"Capitalização realizada: variação semanal", fmt:sinal, minimo:-3, maximo:3,
       faixas:[[null,0,"rgba(248,113,113,.10)","Moedas mudando de mãos com prejuízo"],[0,null,"rgba(22,163,74,.10)","Com lucro"]],
       linhas:function(d){ var c = d.map(function(r){ return r[2] != null && r[8] != null ? r[2] * r[8] : null; }); return [{nome:"Variação em 7 dias", cor:C.verde, v:c.map(function(x, i){ return i >= 7 && x && c[i - 7] ? (x / c[i - 7] - 1) * 100 : null; })}]; },
       texto:"Quanto o valor realizado da rede (preço realizado × moedas em circulação) mudou em 7 dias. Subidas fortes: moedas trocando de mãos com lucro, realização de lucros. Quedas: trocando de mãos com prejuízo, sinal de capitulação."},
      {id:"ondas", fonte:"on", nome:"Ondas HODL", ondas:true, fmt:pct,
       texto:"Quanto da oferta está parado em cada faixa de idade desde a última movimentação. Faixas jovens crescendo indicam moedas antigas sendo vendidas; faixas velhas crescendo indicam acumulação."}
    ]},
    {nome:"Ciclo", itens:[
      {id:"mvrv", fonte:"on", nome:"MVRV e Zona Richter", fmt:function(v){ return num(v, 2); },
       faixas:[[null,1,"rgba(22,163,74,.14)","Acumulação"],[3,null,"rgba(248,113,113,.14)","Euforia"]], minimo:.4, maximo:3.6,
       linhas:function(d){ return [{nome:"MVRV", cor:C.ouro, v:col(d,5)}]; },
       texto:"Preço dividido pelo preço realizado. Abaixo de 1: acumulação. Entre 1 e 3: intermediária. Acima de 3: euforia. É a régua da Zona Richter."},
      {id:"zscore", fonte:"on", nome:"MVRV Z-Score", fmt:function(v){ return num(v, 2); },
       faixas:[[null,0,"rgba(22,163,74,.14)","Fundo histórico"],[7,null,"rgba(248,113,113,.14)","Topo histórico"]], minimo:-1, maximo:8,
       linhas:function(d){
         var mc = [], z = [], s = 0, q = 0, n = 0;
         d.forEach(function(r){ var o = r[8] == null ? null : Number(r[8]); var m = o ? r[1] * o : null; mc.push(m); });
         d.forEach(function(r, i){ var m = mc[i]; if(m == null || !r[5]){ z.push(null); return; } n++; s += m; q += m * m; var dp = Math.sqrt(Math.max(0, q / n - (s / n) * (s / n))); z.push(n > 365 && dp ? (m - m / r[5]) / dp : null); });
         return [{nome:"Z-Score", cor:C.azul, v:z}];
       },
       texto:"Distância entre o valor de mercado e o valor realizado, medida em desvios-padrão da história. Abaixo de 0 marcou os fundos de ciclo; acima de 7, os topos."},
      {id:"nupl", fonte:"on", nome:"NUPL (lucro não realizado)", fmt:pct, minimo:-30, maximo:85,
       faixas:[[null,0,"rgba(248,113,113,.14)","Capitulação"],[0,25,"rgba(251,146,60,.10)","Esperança"],[25,50,"rgba(253,221,16,.08)","Otimismo"],[50,75,"rgba(22,163,74,.10)","Crença"],[75,null,"rgba(96,165,250,.14)","Euforia"]],
       linhas:function(d){ return [{nome:"NUPL", cor:C.ouro, v:d.map(function(r){ return r[5] ? (1 - 1 / r[5]) * 100 : null; })}]; },
       texto:"Lucro (ou prejuízo) que ainda não foi realizado, como parte do valor de mercado. As faixas vão da capitulação, abaixo de 0, à euforia, acima de 75%."},
      {id:"osc", fonte:"on", nome:"Oscilador de tendência do MVRV", fmt:sinal,
       faixas:[[null,0,"rgba(248,113,113,.12)","Tendência de baixa"],[0,null,"rgba(22,163,74,.12)","Tendência de alta"]],
       linhas:function(d){ var m = col(d,5), a = media(m, 365); return [{nome:"Oscilador", cor:C.ouro, v:m.map(function(x, i){ return x != null && a[i] ? (x / a[i] - 1) * 100 : null; })}]; },
       texto:"O MVRV dividido pela própria média de um ano, menos 1. Acima de zero, o lucro do mercado está acima do normal do último ano: tendência de alta. Abaixo, tendência de baixa."}
    ]},
    {nome:"Mineração", itens:[
      {id:"hashrate", fonte:"rede", nome:"Hashrate e Hash Ribbons", log:true, fmt:ehs, destaque:0,
       linhas:function(d){ var h = col(d,1); return [{nome:"Hashrate (média 7 dias)", cor:C.branco, v:media(h,7), fina:true}, {nome:"Média 30 dias", cor:C.verde, v:media(h,30)}, {nome:"Média 60 dias", cor:C.verm, v:media(h,60)}]; },
       texto:"Poder de processamento da rede, estimado pelo trabalho dos blocos de cada dia. Quando a média de 30 dias cruza abaixo da de 60, os mineradores estão sob pressão (capitulação); o cruzamento de volta para cima historicamente marcou boas entradas."},
      {id:"dificuldade", fonte:"rede", nome:"Dificuldade", log:true, fmt:tri,
       linhas:function(d){ return [{nome:"Dificuldade", cor:C.roxo, v:col(d,2)}]; },
       texto:"Quanto trabalho a rede exige por bloco. Ajusta a cada 2016 blocos (cerca de duas semanas) para manter um bloco a cada 10 minutos."},
      {id:"puell", fonte:"rede", nome:"Puell Multiple", fmt:function(v){ return num(v, 2); },
       faixas:[[null,.5,"rgba(22,163,74,.14)","Mineradores apertados"],[4,null,"rgba(248,113,113,.14)","Mineradores folgados"]], minimo:0, maximo:4.5,
       linhas:function(d){ var u = d.map(function(r){ return r[4] != null && r[5] != null ? r[4] * r[5] : null; }), m = media(u, 365); return [{nome:"Puell Multiple", cor:C.ouro, v:u.map(function(x, i){ return x != null && m[i] ? x / m[i] : null; })}]; },
       texto:"Valor em dólar das moedas novas emitidas por dia, dividido pela média do último ano. Abaixo de 0,5 a receita dos mineradores está espremida (fundo de ciclo); acima de 4, folgada (topo)."}
    ]},
    {nome:"Preço", itens:[
      {id:"mm200s", fonte:"rede", nome:"Média de 200 semanas", log:true, fmt:usd, destaque:1,
       linhas:function(d){ var p = col(d,5); return [{nome:"Preço", cor:C.branco, v:p, fina:true}, {nome:"Média de 200 semanas", cor:C.verde, v:media(p,1400)}]; },
       texto:"Média do preço nos últimos quatro anos, cerca de um ciclo inteiro. Nos fundos de ciclo, o preço encostou nela."},
      {id:"pi", fonte:"rede", nome:"Pi Cycle Top", log:true, fmt:usd, destaque:1,
       linhas:function(d){ var p = col(d,5), a = media(p,111), b = media(p,350).map(function(x){ return x == null ? null : x * 2; }); return [{nome:"Preço", cor:C.cinza, v:p, fina:true}, {nome:"Média 111 dias", cor:C.ouro, v:a}, {nome:"Média 350 dias × 2", cor:C.verm, v:b}]; },
       texto:"Quando a média de 111 dias cruza acima do dobro da média de 350 dias, o indicador marcou os topos de ciclo com poucos dias de diferença."},
      {id:"lei", fonte:"on", nome:"Lei de potência", log:true, fmt:usd, destaque:0,
       linhas:function(d){ var l = leiPotencia(d); if(!l) return [{nome:"Preço", cor:C.branco, v:col(d,1)}]; return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Tendência", cor:C.ouro, v:l.meio}, {nome:"Faixa de baixo (5%)", cor:C.azul, v:l.baixo}, {nome:"Faixa de cima (95%)", cor:C.azul, v:l.cima}]; },
       texto:"A tendência de longo prazo do preço, ajustada pelo EB sobre todo o histórico desde 2011 (log do preço contra log dos dias desde o bloco gênese). Em 90% dos dias, o preço ficou entre as duas faixas. É um modelo, não uma previsão: quando o preço passa muito tempo fora das faixas, o próprio modelo pode precisar de revisão."},
      {id:"vol", fonte:"on", nome:"Volatilidade", fmt:function(v){ return v == null || isNaN(v) ? "–" : num(v, 0) + "% ao ano"; }, min:0, destaque:0,
       linhas:function(d){ var p = col(d,1); return [{nome:"30 dias", cor:C.branco, v:volat(p, 30)}, {nome:"1 ano", cor:C.ouro, v:volat(p, 365)}]; },
       texto:"Quanto o preço oscila, em % ao ano: em 30 dias (o momento) e em 1 ano (a tendência). A volatilidade do bitcoin cai a cada ciclo; picos de curto prazo costumam vir em capitulações e em topos."}
    ]},
    {nome:"Rede", itens:[
      {id:"adocao", fonte:"pub", nome:"Momentum da adoção", fmt:function(v){ return v == null || isNaN(v) ? "–" : num(v / 1000, 0) + " mil"; }, destaque:0,
       linhas:function(d){ return [{nome:"Endereços ativos, média de 30 dias", cor:C.ouro, v:col(d,1)}, {nome:"Média de 1 ano", cor:C.cinza, v:col(d,2)}]; },
       texto:"Endereços ativos em média de 30 dias contra a média de 1 ano, semana a semana. Curta acima da longa: a rede está ganhando uso. Abaixo: perdendo. Conta endereços, não pessoas."}
    ]},
    {nome:"Brasil", itens:[
      {id:"premio", fonte:"br", nome:"Prêmio Brasil", fmt:sinal, destaque:1,
       linhas:function(d){ return [{nome:"Prêmio do dia", cor:C.cinza, v:col(d,1), fina:true}, {nome:"Mediana de 30 dias", cor:C.ouro, v:col(d,2)}]; },
       texto:"Preço do bitcoin no Mercado Bitcoin contra o preço global (Coinbase) convertido pela PTAX do dia. A faixa sombreada é a faixa normal: onde a mediana de 30 dias ficou em 80% dos dias. Acima dela, procura brasileira mais forte que o normal; abaixo, mais fraca. Indicador próprio do EB."},
      {id:"fundos-fluxo", fonte:"fundos", nome:"Fundos brasileiros: entrada por semana", fmt:reais,
       faixas:[[null,0,"rgba(248,113,113,.10)","Saiu mais do que entrou"],[0,null,"rgba(22,163,74,.10)","Entrou mais do que saiu"]],
       linhas:function(d){ return [{nome:"Entrada líquida da semana", cor:C.verde, v:col(d,1)}]; },
       texto:"Aplicações menos resgates, por semana, somando os fundos de bitcoin abertos ao público no Brasil (Hashdex, Itaú, BTG, Bradesco, BB e outros). Fundos de cotas e fundos-mestre ficam de fora para o mesmo dinheiro não ser contado duas vezes."},
      {id:"fundos-pl", fonte:"fundos", nome:"Fundos brasileiros: patrimônio", fmt:reais, destaque:0,
       linhas:function(d){ return [{nome:"Patrimônio", cor:C.ouro, v:col(d,2)}]; },
       texto:"Quanto os fundos de bitcoin brasileiros guardam somados, no fim de cada semana."}
    ]}
  ];
  var EM_BREVE = ["Derivativos: funding, juros em aberto e liquidações", "Fluxo dos ETFs à vista", "Taxas e uso da rede (transações por dia)"];
  var TODAS = [].concat.apply([], GRUPOS.map(function(g){ return g.itens; }));
  var PERIODOS = [["1 ano",365],["2 anos",730],["4 anos",1461],["Tudo",0]];
  var estado = {m:TODAS[0], dias:1461, on:[], rede:[], faixas:[], pub:[], br:[], fundos:[]};

  // Séries públicas do site que, no EB Inteligência, ganham o gráfico com todo o histórico.
  function quantil(v, p){ var s = v.filter(function(x){ return x != null && isFinite(x); }).sort(function(a, b){ return a - b; }); return s.length ? s[Math.floor((s.length - 1) * p)] : null; }
  function mediana(v){ return quantil(v, .5); }
  function publicas(S, P, B){
    if(S && S.semanal){ var c = S.cols, ia = c.indexOf("adr30"), ib = c.indexOf("adr365");
      if(ia > 0 && ib > 0) estado.pub = S.semanal.filter(function(r){ return r[0] >= "2011-01-01" && r[ia] != null; }).map(function(r){ return [r[0], r[ia], r[ib]]; }); }
    if(P && P.premio){ var pc = P.premio.cols, ip = pc.indexOf("premio_pct");
      var rows = P.premio.linhas.map(function(a){ return [a[0], a[ip]]; });
      var lo = quantil(rows.map(function(r){ return r[1]; }), .01), hi = quantil(rows.map(function(r){ return r[1]; }), .99);
      rows.forEach(function(r, i){ r.push(i >= 9 ? mediana(rows.slice(Math.max(0, i - 29), i + 1).map(function(x){ return x[1]; })) : null); if(r[1] < lo || r[1] > hi) r[1] = null; });
      estado.br = rows;
      var p10 = quantil(rows.map(function(r){ return r[2]; }), .1), p90 = quantil(rows.map(function(r){ return r[2]; }), .9);
      TODAS.forEach(function(m){ if(m.id === "premio" && p10 != null) m.faixas = [[p10, p90, "rgba(253,221,16,.10)", "Faixa normal (" + sinal(p10) + " a " + sinal(p90) + ")"]]; });
    }
    if(B && B.diario){ var bc = B.diario_cols, il = bc.indexOf("liquido"), ip2 = bc.indexOf("patrimonio"), ic = bc.indexOf("cotistas"), sem = {}, ord = [];
      B.diario.forEach(function(r){ var dt = new Date(r[0] + "T12:00:00Z"), wd = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - wd); var k = dt.toISOString().slice(0, 10);
        if(!sem[k]){ sem[k] = [k, 0, null, null]; ord.push(k); } sem[k][1] += Number(r[il] || 0); sem[k][2] = r[ip2]; sem[k][3] = r[ic]; });
      estado.fundos = ord.map(function(k){ return sem[k]; });
    }
  }
  function json(u){ return fetch(u + "?t=" + Date.now(), {cache:"no-store"}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).catch(function(){ return null; }); }

  var lista = el("nav", {class:"ind-lista", "aria-label":"Indicadores"});
  var titulo = el("h2", {class:"disp"}), valor = el("div", {class:"ind-valor"}), quando = el("div", {class:"pequeno suave"});
  var periodos = el("div", {class:"periodos", role:"group", "aria-label":"Período"});
  var fig = el("div", {class:"grafico"}), dica = el("div", {class:"dica"}), legenda = el("ul", {class:"legenda"}), texto = el("p", {class:"ind-texto suave"});
  var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("role", "img");
  fig.appendChild(svg); fig.appendChild(dica);

  // Métrica sem nenhum dado (ex.: oferta em lucro e ondas HODL, que só o nó próprio calcula) vai para "Em breve".
  function temDado(m){
    var d = dadosDe(m); if(!d.length) return false;
    if(m.ondas) return d.some(function(r){ return r[7] && r[7].length; });
    return m.linhas(d).some(function(l){ return l.v.some(function(v){ return v != null && isFinite(v); }); });
  }
  function montarLista(){
    var futuras = [];
    lista.innerHTML = "";
    GRUPOS.forEach(function(g){
      var com = g.itens.filter(temDado);
      g.itens.forEach(function(m){ if(!temDado(m) && !FONTES_PUB[m.fonte]) futuras.push(m.nome + " (com o nó próprio do EB)"); });
      if(!com.length) return;
      lista.appendChild(el("p", {class:"ind-grupo", text:g.nome}));
      com.forEach(function(m){
        var b = el("button", {type:"button", text:m.nome, "data-id":m.id});
        b.addEventListener("click", function(){ estado.m = m; desenharTudo(); });
        lista.appendChild(b);
      });
    });
    lista.appendChild(el("p", {class:"ind-grupo", text:"Em breve"}));
    futuras.concat(EM_BREVE).forEach(function(t){ lista.appendChild(el("span", {class:"ind-breve", text:t})); });
  }
  var FONTES = {
    "no-proprio": "nó próprio do EB",
    "coinmetrics-community": "Coin Metrics Community (CC BY-NC 4.0)"
  };
  var FONTES_PUB = {pub:"Coin Metrics Community (CC BY-NC 4.0)", br:"Mercado Bitcoin, Coinbase e PTAX do Banco Central", fundos:"CVM, Informe Diário (licença ODbL)"};
  function fonteDe(m){
    if(FONTES_PUB[m.fonte]) return FONTES_PUB[m.fonte];
    var f = m.fonte === "rede" ? estado.fonteRede : estado.fonteOn, nome = FONTES[f] || f || "nó próprio do EB";
    if(m.id === "custos" && f === "coinmetrics-community") nome += " e BGeometrics";
    return nome;
  }
  PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1])});
    b.addEventListener("click", function(){ estado.dias = p[1]; desenharTudo(); });
    periodos.appendChild(b);
  });

  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
  function dataCurta(d, longo){ var x = new Date(d + "T12:00:00Z"); return x.toLocaleDateString("pt-BR", longo ? {day:"2-digit", month:"short", year:"numeric"} : {month:"short", year:"2-digit"}); }
  function dadosDe(m){ return m.fonte === "rede" ? estado.rede : m.fonte === "pub" ? estado.pub : m.fonte === "br" ? estado.br : m.fonte === "fundos" ? estado.fundos : estado.on; }

  // monta a visão: dias e linhas já cortadas no período (as médias usam o histórico inteiro)
  function visao(){
    var m = estado.m, d = dadosDe(m);
    if(!d.length) return null;
    var ini = 0;
    if(estado.dias){ var fim = new Date(d[d.length - 1][0] + "T00:00:00Z").getTime() - estado.dias * 864e5; while(ini < d.length && new Date(d[ini][0] + "T00:00:00Z").getTime() < fim) ini++; }
    if(m.ondas) return {dias:d.slice(ini).map(function(r){ return r[0]; }), ondas:d.slice(ini).map(function(r){ return r[7] || []; })};
    var ls = m.linhas(d).map(function(l){ return {nome:l.nome, cor:l.cor, fina:l.fina, v:l.v.slice(ini)}; });
    return {dias:d.slice(ini).map(function(r){ return r[0]; }), linhas:ls};
  }

  function desenhar(){
    var W = fig.clientWidth, H = fig.clientHeight, m = estado.m, vz = visao();
    if(!W || !H) return;
    if(!vz || vz.dias.length < 2){ svg.innerHTML = '<text x="20" y="30">Sem dados neste período.</text>'; estado.geo = null; return; }
    var estreito = W < 520, pe = estreito ? 46 : 64, pd = 12, pt = 14, pb = 28;
    var n = vz.dias.length, x = function(i){ return pe + (W - pe - pd) * i / (n - 1); };
    var out = [];
    if(m.ondas){
      var y0 = function(v){ return pt + (H - pt - pb) * (1 - v / 100); };
      var acum = vz.dias.map(function(){ return 0; });
      ONDAS_COR.forEach(function(cor, k){
        var topo = [], base = [];
        vz.ondas.forEach(function(o, i){ base.push(x(i).toFixed(1) + "," + y0(acum[i]).toFixed(1)); acum[i] += Number(o[k] || 0); topo.push(x(i).toFixed(1) + "," + y0(acum[i]).toFixed(1)); });
        out.push('<polygon fill="' + cor + '" fill-opacity=".85" points="' + topo.concat(base.reverse()).join(" ") + '"/>');
      });
      [0,25,50,75,100].forEach(function(v){ out.push('<text x="' + (pe - 6) + '" y="' + (y0(v) + 4) + '" text-anchor="end">' + v + '%</text>'); });
    } else {
      var vals = [];
      vz.linhas.forEach(function(l){ l.v.forEach(function(v){ if(v != null && isFinite(v) && (!m.log || v > 0)) vals.push(v); }); });
      if(!vals.length){ svg.innerHTML = '<text x="20" y="30">Sem dados neste período.</text>'; estado.geo = null; return; }
      var lo = m.min != null ? m.min : Math.min.apply(null, vals), hi = m.max != null ? m.max : Math.max.apply(null, vals);
      if(m.minimo != null) lo = Math.min(lo, m.minimo); if(m.maximo != null) hi = Math.max(hi, m.maximo);
      var f = m.log ? Math.log10 : function(v){ return v; };
      var a = f(lo) - (m.log ? .05 : (hi - lo) * .03), b = f(hi) + (m.log ? .05 : (hi - lo) * .03);
      var y = function(v){ return pt + (H - pt - pb) * (1 - (f(m.log ? Math.max(v, 1e-12) : v) - a) / (b - a)); };
      var yTopo = pt, yBase = H - pb;
      (m.faixas || []).forEach(function(fx){
        var ya = fx[1] == null ? yTopo : Math.max(yTopo, y(fx[1])), yb = fx[0] == null ? yBase : Math.min(yBase, y(fx[0]));
        if(yb - ya < 1) return;
        out.push('<rect x="' + pe + '" y="' + ya.toFixed(1) + '" width="' + (W - pe - pd) + '" height="' + (yb - ya).toFixed(1) + '" fill="' + fx[2] + '"/>');
        if(yb - ya > 18) out.push('<text x="' + (pe + 8) + '" y="' + (ya + 14).toFixed(1) + '">' + esc(fx[3]) + '</text>');
      });
      var marcas = [];
      if(m.log){ for(var e = Math.floor(a); e <= Math.ceil(b); e++) [1,2,5].forEach(function(k){ var v = k * Math.pow(10, e); if(f(v) >= a && f(v) <= b) marcas.push(v); }); }
      else { var passo = (hi - lo) / 4; for(var t = 0; t <= 4; t++) marcas.push(lo + passo * t); }
      if(m.log && marcas.length < 3){ marcas = []; for(var t2 = 0; t2 <= 4; t2++){ var v2 = Math.pow(10, a + (b - a) * (t2 + .5) / 5), p10 = Math.pow(10, Math.floor(Math.log10(v2)) - 1); marcas.push(Math.round(v2 / p10) * p10); } }
      if(marcas.length > (estreito ? 5 : 8)) marcas = marcas.filter(function(_, i){ return i % 2 === 0; });
      marcas.forEach(function(v){
        var yy = y(v); if(yy < pt - 1 || yy > H - pb + 1) return;
        out.push('<line x1="' + pe + '" x2="' + (W - pd) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" stroke="#333"/>');
        out.push('<text x="' + (pe - 6) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end">' + esc(rotulo(v, m, estreito)) + '</text>');
      });
      vz.linhas.forEach(function(l){
        var segs = [], atual = [];
        l.v.forEach(function(v, i){ if(v == null || !isFinite(v) || (m.log && v <= 0)){ if(atual.length) segs.push(atual); atual = []; return; } atual.push(x(i).toFixed(1) + "," + y(v).toFixed(1)); });
        if(atual.length) segs.push(atual);
        segs.forEach(function(pts){
          if(m.area) out.push('<polygon fill="' + l.cor + '" fill-opacity=".18" points="' + pts[0].split(",")[0] + "," + y(lo).toFixed(1) + " " + pts.join(" ") + " " + pts[pts.length - 1].split(",")[0] + "," + y(lo).toFixed(1) + '"/>');
          out.push('<polyline fill="none" stroke="' + l.cor + '" stroke-width="' + (l.fina ? 1.2 : 2) + '" stroke-opacity="' + (l.fina ? .8 : 1) + '" stroke-linejoin="round" points="' + pts.join(" ") + '"/>');
        });
      });
    }
    var qt = W < 420 ? 2 : estreito ? 3 : 6;
    for(var k = 0; k <= qt; k++){ var i = Math.round((n - 1) * k / qt); out.push('<text x="' + x(i).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="' + (k === 0 ? "start" : k === qt ? "end" : "middle") + '">' + esc(dataCurta(vz.dias[i])) + '</text>'); }
    out.push('<line id="mira" x1="0" x2="0" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#a3a3a3" stroke-dasharray="3 3" visibility="hidden"/>');
    svg.innerHTML = out.join("");
    svg.setAttribute("aria-label", m.nome + ", de " + dataCurta(vz.dias[0], true) + " a " + dataCurta(vz.dias[n - 1], true));
    estado.geo = {x:x, n:n, vz:vz, pe:pe, pd:pd, W:W};
  }
  function rotulo(v, m, estreito){
    if(m.log){ if(m.fmt === ehs) return v >= 1 ? num(v, 0) : num(v, 3); if(m.fmt === tri) return v >= 1e12 ? num(v / 1e12, 0) + " T" : v >= 1e9 ? (v / 1e9) + " B" : v >= 1e6 ? (v / 1e6) + " M" : String(v);
      return v >= 1000 ? (v / 1000).toLocaleString("pt-BR", {maximumFractionDigits:1}) + (estreito ? "k" : " mil") : num(v, v < 1 ? 2 : 0); }
    if(m.fmt === pct) return Math.round(v) + "%";
    return num(v, Math.abs(v) < 10 ? 1 : 0);
  }

  function mover(ev){
    var g = estado.geo; if(!g) return;
    var r = fig.getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
    var i = Math.round((px - g.pe) / (g.W - g.pe - g.pd) * (g.n - 1)); i = Math.max(0, Math.min(g.n - 1, i));
    var m = estado.m, xx = g.x(i), mira = svg.querySelector("#mira");
    if(mira){ mira.setAttribute("x1", xx); mira.setAttribute("x2", xx); mira.setAttribute("visibility", "visible"); }
    dica.innerHTML = "";
    dica.appendChild(el("b", {text:dataCurta(g.vz.dias[i], true)}));
    if(m.ondas){
      var o = g.vz.ondas[i], jovem = 0, velho = 0;
      o.forEach(function(v, k){ if(k < 6) jovem += Number(v); else velho += Number(v); });
      dica.appendChild(el("div", {text:"Menos de 1 ano: " + pct(jovem)}));
      dica.appendChild(el("div", {text:"1 ano ou mais: " + pct(velho)}));
    } else g.vz.linhas.forEach(function(l){ dica.appendChild(el("div", {}, [el("i", {style:"display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:" + l.cor}), l.nome + ": " + m.fmt(l.v[i])])); });
    dica.style.display = "block";
    var w = dica.offsetWidth; dica.style.left = Math.min(Math.max(8, xx + 12), r.width - w - 8) + "px"; dica.style.top = "12px";
  }
  function sair(){ dica.style.display = "none"; var mira = svg.querySelector("#mira"); if(mira) mira.setAttribute("visibility", "hidden"); }
  fig.addEventListener("mousemove", mover); fig.addEventListener("touchmove", mover, {passive:true});
  fig.addEventListener("mouseleave", sair); fig.addEventListener("touchend", sair);

  function desenharTudo(){
    var m = estado.m, d = dadosDe(m), ult = d[d.length - 1];
    lista.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-id") === m.id)); });
    periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); });
    titulo.textContent = m.nome; valor.textContent = "–"; quando.textContent = "";
    if(ult){
      if(m.ondas){ var v = 0; (ult[7] || []).forEach(function(x, k){ if(k >= 6) v += Number(x); }); valor.textContent = pct(v) + " parado há 1 ano ou mais"; }
      else { var ls = m.linhas(d), l = ls[m.destaque != null ? m.destaque : ls.length - 1], vv = null; for(var i = l.v.length - 1; i >= 0 && vv == null; i--) vv = l.v[i]; valor.textContent = m.fmt(vv); }
      quando.textContent = "Último dado: " + dataCurta(ult[0], true) + " · fonte: " + fonteDe(m);
    }
    legenda.innerHTML = "";
    (m.ondas ? estado.faixas.map(function(f, k){ return {nome:f.replace("<", "menos de ").replace(">", "mais de "), cor:ONDAS_COR[k], bloco:true}; }) : (d.length ? m.linhas(d) : [])).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:"background:" + l.cor + (l.bloco ? ";height:10px;width:10px" : "")}), l.nome]));
    });
    texto.textContent = m.texto;
    desenhar();
  }

  function montar(on, rede){
    estado.on = (on && on.serie) || []; estado.faixas = (on && on.faixas) || []; estado.rede = (rede && rede.serie) || [];
    estado.fonteOn = on && on.fonte; estado.fonteRede = rede && rede.fonte;
    var gratis = estado.fonteOn === "coinmetrics-community";
    box.innerHTML = "";
    box.appendChild(el("p", {class:"rotulo", text:"EB Inteligência · indicadores on-chain"}));
    box.appendChild(el("h1", {class:"disp", text:gratis ? "Indicadores on-chain" : "Indicadores do nó do EB"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:68ch", text:gratis
      ? "Versão beta: dados abertos da Coin Metrics Community (licença CC BY-NC 4.0) e da BGeometrics, atualizados uma vez por dia. Os indicadores que dependem do nó próprio do EB aparecem em \u201cEm breve\u201d."
      : "Calculados todo dia a partir do nó de Bitcoin do próprio EB: o conjunto de moedas não gastas para valor e custo, e os cabeçalhos de todos os blocos para a mineração."}));
    if(!estado.on.length && !estado.rede.length){ box.appendChild(el("div", {class:"aviso-box", style:"margin-top:16px", text:"Os gráficos aparecem aqui assim que chegar o primeiro dia de dados."})); return; }
    montarLista();
    if(!temDado(estado.m)) estado.m = TODAS.filter(temDado)[0];
    if(!estado.m){ box.appendChild(el("div", {class:"aviso-box", style:"margin-top:16px", text:"Os gráficos aparecem aqui assim que chegar o primeiro dia de dados."})); return; }
    var principal = el("div", {}, [el("div", {class:"ind-topo"}, [el("div", {}, [titulo, valor, quando]), periodos]), fig, legenda, texto]);
    box.appendChild(el("div", {class:"ind", style:"margin-top:24px"}, [lista, principal]));
    var ro = new ResizeObserver(function(){ desenhar(); }); ro.observe(fig);
    desenharTudo();
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return Promise.all([
      EB.rpc("serie_indicadores", {p_dias:0}),
      EB.rpc("serie_rede", {p_dias:0}).catch(function(e){ if(e && e.codigo === "so_membros_pro") throw e; return null; }),
      json(EB.raiz + "painel/series.json"), json(EB.raiz + "ferramentas/painel_brasil.json"), json(EB.raiz + "ferramentas/brasil.json")
    ]).then(function(r){ publicas(r[2], r[3], r[4]); montar(r[0], r[1]); });
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
    box.innerHTML = "";
    if(e && e.codigo === "so_membros_pro"){
      box.appendChild(el("h1", {class:"disp", text:"Indicadores do EB Inteligência"}));
      box.appendChild(el("p", {text:"Os gráficos históricos do nó do EB são para membros Pro."}));
      box.appendChild(el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text:"Conhecer o EB Inteligência"}));
      return;
    }
    EB.aviso(box, "Não foi possível carregar os indicadores agora. Tente de novo em instantes.", "erro");
  });
})();
