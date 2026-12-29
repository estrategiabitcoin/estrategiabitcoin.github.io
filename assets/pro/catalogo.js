/* EB Pro · catálogo dos indicadores (usado pela bancada em /membros/indicadores/ e pelo painel pessoal em /membros/).
   Dado do nó só por serie_indicadores e serie_rede (membro Pro); as séries públicas vêm dos JSON do site.
   Nada aqui exporta o dado bruto: as páginas desenham.
   EBCAT.carregar() → Promise; EBCAT.grafico(caixa, id, {cmp, dias}) desenha; EBCAT.valor(id) → texto do último valor. */
(function(){
  "use strict";
  var EB = window.EB;
  var C = {branco:"#ffffff", ouro:"#fddd10", verm:"#f87171", verde:"#16a34a", azul:"#60a5fa", roxo:"#c084fc", cinza:"#737373"};
  var ONDAS_COR = ["#fef08a","#fde047","#facc15","#f59e0b","#f97316","#ef4444","#a855f7","#6366f1","#3b82f6","#0ea5e9","#14b8a6","#16a34a"];
  var usd = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + Math.round(v).toLocaleString("pt-BR"); };
  var num = function(v, c){ return v == null || isNaN(v) ? "sem dado" : Number(v).toLocaleString("pt-BR", {minimumFractionDigits:c, maximumFractionDigits:c}); };
  var pct = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 1) + "%"; };
  var ehs = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, v < 10 ? 2 : 0) + " EH/s"; };
  var tri = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v / 1e12, 1) + " T"; };

  // médias e utilidades de série
  function media(v, n){ var out = [], s = 0, q = 0; for(var i = 0; i < v.length; i++){ var x = v[i]; if(x != null){ s += x; q++; } if(i >= n && v[i - n] != null){ s -= v[i - n]; q--; } out.push(i >= n - 1 && q >= n * .8 ? s / q : null); } return out; }
  function col(rows, i){ return rows.map(function(r){ return r[i] == null ? null : Number(r[i]); }); }
  var sinal = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 1) + "%"; };
  var reais = function(v){ if(v == null || isNaN(v)) return "sem dado"; var a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e9 ? s + "R$ " + num(a / 1e9, 2) + " bi" : a >= 1e6 ? s + "R$ " + num(a / 1e6, 1) + " mi" : s + "R$ " + num(a, 0); };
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

  // Colunas das séries públicas (painel/series.json, semana a semana desde 2010): o catálogo grátis usa estas.
  function sc(d, nome){ var i = estado.scols.indexOf(nome); return i < 0 ? d.map(function(){ return null; }) : col(d, i); }
  // Colunas do Bitview (serie_bitview no Supabase): [dia, ...valores na ordem de estado.bvcols]. Semanal no histórico e diário no último ano (EB Pro: diário em 4 anos).
  function bv(d, nome){ var i = estado.bvcols.indexOf(nome); return i < 0 ? d.map(function(){ return null; }) : col(d, i + 1); }
  var mi = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + " mi"; };
  var mibtc = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + " mi BTC"; };
  var usbi = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + num(v, v < 10 ? 2 : 1) + " bi"; };
  var rsmi = function(v){ return v == null || isNaN(v) ? "sem dado" : "R$ " + num(v, v < 10 ? 2 : 0) + " mi"; };
  var quatro = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 3); };
  var POOLS = [["pool_foundry","Foundry USA","#fddd10"],["pool_antpool","AntPool","#f87171"],["pool_f2pool","F2Pool","#60a5fa"],["pool_viabtc","ViaBTC","#16a34a"],["pool_spider","SpiderPool","#c084fc"],["pool_mara","MARA Pool","#f97316"],["pool_luxor","Luxor","#14b8a6"],["pool_secpool","SECPOOL","#e879f9"],["pool_ocean","OCEAN","#84cc16"],["pool_braiins","Braiins","#a3a3a3"]];
  var mil = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v / 1000, 0) + " mil"; };
  var btc = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 0) + " BTC"; };
  var btc0 = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + " BTC"; };
  var brl = function(v){ return v == null || isNaN(v) ? "sem dado" : "R$ " + num(v, 0); };
  var b100 = function(v){ return v == null || isNaN(v) ? "sem dado" : "R$ " + num(v, 0); };
  var pctaa = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + "% ao ano"; };
  var tri2 = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + num(v, 2) + " tri"; };
  var dois = function(v){ return num(v, 2); };
  var usmi = function(v){ if(v == null || isNaN(v)) return "sem dado"; var a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1000 ? s + "US$ " + num(a / 1000, 2) + " bi" : s + "US$ " + num(a, 0) + " mi"; };
  var usbi2 = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + num(v, 0) + " bi"; };
  var dias = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + " dias"; };
  var inteiro = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0); };
  var sete = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v * 1e4, 2) + " × 10⁻⁴"; };
  var hp = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + num(v, 2) + " por PH/s/dia"; };
  var contratos = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 0) + " contratos"; };
  var COT_FONTE = "CFTC, relatório Commitments of Traders (Traders in Financial Futures), dado público do governo dos EUA";
  var pct2 = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + "%"; };
  /* formatos das métricas lidas direto do Bitview */
  function escala(v, u){ var a = Math.abs(v), s = v < 0 ? "−" : ""; return s + (a >= 1e12 ? num(a / 1e12, 2) + " tri" : a >= 1e9 ? num(a / 1e9, 1) + " bi" : a >= 1e6 ? num(a / 1e6, 1) + " mi" : a >= 1e4 ? num(a / 1e3, 0) + " mil" : num(a, a < 10 ? 2 : 0)) + u; }
  var usdg = function(v){ return v == null || isNaN(v) ? "sem dado" : (v < 0 ? "−" : "") + "US$ " + escala(Math.abs(v), ""); };
  var qtd = function(v){ return v == null || isNaN(v) ? "sem dado" : escala(v, ""); };
  var btcq = function(v){ return v == null || isNaN(v) ? "sem dado" : (Math.abs(v) >= 100 ? num(v, 0) : Math.abs(v) >= 1 ? num(v, 2) : num(v, 4)) + " BTC"; };
  var btcm = function(v){ return v == null || isNaN(v) ? "sem dado" : escala(v, " BTC"); };
  var usd2 = function(v){ return v == null || isNaN(v) ? "sem dado" : "US$ " + num(v, 2); };
  var sats = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + " sats"; };
  var minutos = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 1) + " min"; };
  var mb = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + " MB"; };
  var mivb = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + " mi vB"; };
  var eur = function(v){ return v == null || isNaN(v) ? "sem dado" : "€ " + num(v, 2) + " tri"; };
  /* série do COT da CME convertida de contratos (5 BTC cada) para BTC */
  function cme(d, k){ return bv(d, k).map(function(v){ return v == null ? null : v * 5; }); }
  function soma(ls){ return ls[0].map(function(_, i){ var t = 0, ok = false; ls.forEach(function(l){ if(l[i] != null){ t += l[i]; ok = true; } }); return ok ? t : null; }); }
  /* Puell só com dias fechados (UTC) e igual em todas as telas: nos últimos 400 dias vale a série pública diária, que o
     robô relê a cada 3 horas; a coleta do banco guarda a emissão parcial do dia até a madrugada seguinte */
  function puellFechado(d, v){
    var h = new Date().toISOString().slice(0, 10), iP = estado.scols.indexOf("puell"), S = iP < 0 ? [] : (estado.sd || []), mapa = {};
    S.forEach(function(r){ mapa[r[0]] = r[iP]; });
    var fim = S.length ? S[S.length - 1][0] : null;
    return v.map(function(x, i){ var k = String(d[i][0]).slice(0, 10); return k >= h || (fim && k > fim) ? null : mapa[k] !== undefined ? mapa[k] : x; });
  }
  /* tempo na zona com o dia exato da troca nos últimos 400 dias (série diária); antes disso, a semanal */
  function tempoZonaFina(d){
    var iM = estado.scols.indexOf("mvrv"), dia = estado.sd || [];
    if(iM < 0 || !dia.length) return tempoZona(d, sc(d, "mvrv"));
    var tudo = d.filter(function(r){ return r[0] < dia[0][0]; }).concat(dia), t = tempoZona(tudo, col(tudo, iM)), mapa = {};
    tudo.forEach(function(r, i){ mapa[r[0]] = t[i]; });
    return d.map(function(r){ return mapa[r[0]] == null ? null : mapa[r[0]]; });
  }
  /* dias seguidos na mesma zona da Escala de Richter (MVRV < 1, de 1 a 3, 3 ou mais), contados nas datas da série */
  function tempoZona(d, mv){
    var out = [], z0 = null, ini = null;
    d.forEach(function(r, i){ var m = mv[i]; if(m == null){ out.push(null); return; } var z = m < 1 ? 0 : m < 3 ? 1 : 2;
      if(z !== z0){ z0 = z; ini = Date.parse(String(r[0]).slice(0, 10) + "T00:00:00Z"); }
      out.push((Date.parse(String(r[0]).slice(0, 10) + "T00:00:00Z") - ini) / 864e5); });
    return out;
  }

  /* Cada métrica: fonte do dado do EB Pro (on = nó/UTXO, rede = mineração) e, quando existe, "livre" = a mesma métrica
     com o dado público (semanal). Níveis: sem marca = nível 1, aberto a todos (métricas comuns e macro); nivel:2 = com a conta grátis (os insights do EB); essencial:true = a partir do EB Essencial (12 meses; no Pro, tudo); pro:true = só no EB Pro. Na tela só há três selos: Grátis, Essencial e Pro (EBCAT.selo). linhas(dados) → [{nome, cor, v, fina}] */
  var GRUPOS = [
    {nome:"Ciclo", itens:[
      {id:"mvrv", fonte:"on", nome:"MVRV e Zona Richter", fmt:dois,
       faixas:[[null,1,"rgba(22,163,74,.14)","Acumulação"],[3,null,"rgba(248,113,113,.14)","Euforia"]],
       linhas:function(d){ return [{nome:"MVRV", cor:C.ouro, v:col(d,5)}]; },
       livre:function(d){ return [{nome:"MVRV", cor:C.ouro, v:sc(d,"mvrv")}]; },
       bv:function(d){ return [{nome:"MVRV", cor:C.ouro, v:bv(d,"mvrv")}]; },
       texto:"Preço dividido pelo preço realizado. Abaixo de 1: acumulação. Entre 1 e 3: intermediária. Acima de 3: euforia. É a régua da Zona Richter."},
      {id:"realizado", fonte:"on", nome:"Preço realizado", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Preço realizado", cor:C.ouro, v:col(d,2)}]; },
       livre:function(d){ return [{nome:"Preço", cor:C.branco, v:sc(d,"preco"), fina:true}, {nome:"Preço realizado", cor:C.ouro, v:sc(d,"realizado")}]; },
       bv:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"Preço realizado", cor:C.ouro, v:bv(d,"realizado")}]; },
       texto:"Custo médio de todo o bitcoin em circulação: cada moeda vale o preço do dia em que se moveu pela última vez. Abaixo dele, a rede inteira está no prejuízo; historicamente foi a zona de acumulação."},
      {id:"custos", fonte:"on", essencial:true, nome:"Níveis da Escala: custo de curto e longo prazo", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Curto prazo (< 155 dias)", cor:C.verm, v:col(d,3)}, {nome:"Longo prazo (155 dias ou mais)", cor:C.verde, v:col(d,4)}]; },
       texto:"Custo médio de quem mexeu nas moedas nos últimos 155 dias (curto prazo) e de quem segura há mais tempo (longo prazo). São os níveis da Escala de Richter: o custo do curto prazo costuma virar suporte nas altas e resistência nas quedas."},
      {id:"nupl", fonte:"on", nome:"NUPL (lucro não realizado)", fmt:pct,
       faixas:[[null,0,"rgba(248,113,113,.14)","Capitulação"],[0,25,"rgba(251,146,60,.10)","Esperança"],[25,50,"rgba(253,221,16,.08)","Otimismo"],[50,75,"rgba(22,163,74,.10)","Crença"],[75,null,"rgba(96,165,250,.14)","Euforia"]],
       linhas:function(d){ return [{nome:"NUPL", cor:C.ouro, v:d.map(function(r){ return r[5] ? (1 - 1 / r[5]) * 100 : null; })}]; },
       livre:function(d){ return [{nome:"NUPL", cor:C.ouro, v:sc(d,"mvrv").map(function(m){ return m ? (1 - 1 / m) * 100 : null; })}]; },
       bv:function(d){ return [{nome:"NUPL", cor:C.ouro, v:bv(d,"nupl").map(function(x){ return x == null ? null : x * 100; })}]; },
       texto:"Lucro (ou prejuízo) que ainda não foi realizado, como parte do valor de mercado. As faixas vão da capitulação, abaixo de 0, à euforia, acima de 75%."},
      {id:"zscore", fonte:"on", pro:true, nome:"MVRV Z-Score", fmt:dois,
       faixas:[[null,0,"rgba(22,163,74,.14)","Fundo histórico"],[7,null,"rgba(248,113,113,.14)","Topo histórico"]],
       linhas:function(d){
         var mc = [], z = [], s = 0, q = 0, n = 0;
         d.forEach(function(r){ var o = r[8] == null ? null : Number(r[8]); var m = o ? r[1] * o : null; mc.push(m); });
         d.forEach(function(r, i){ var m = mc[i]; if(m == null || !r[5]){ z.push(null); return; } n++; s += m; q += m * m; var dp = Math.sqrt(Math.max(0, q / n - (s / n) * (s / n))); z.push(n > 365 && dp ? (m - m / r[5]) / dp : null); });
         return [{nome:"Z-Score", cor:C.azul, v:z}];
       },
       texto:"Distância entre o valor de mercado e o valor realizado, medida em desvios-padrão da história. Abaixo de 0 marcou os fundos de ciclo; acima de 7, os topos."},
      {id:"osc", nivel:2, fonte:"on", nome:"Oscilador de tendência do MVRV", fmt:sinal,
       faixas:[[null,0,"rgba(248,113,113,.12)","Tendência de baixa"],[0,null,"rgba(22,163,74,.12)","Tendência de alta"]],
       linhas:function(d){ var m = col(d,5), a = media(m, 365); return [{nome:"Oscilador", cor:C.ouro, v:m.map(function(x, i){ return x != null && a[i] ? (x / a[i] - 1) * 100 : null; })}]; },
       livre:function(d){ return [{nome:"Oscilador", cor:C.ouro, v:sc(d,"mvrv_osc").map(function(x){ return x == null ? null : x * 100; })}]; },
       texto:"O MVRV dividido pela própria média de um ano, menos 1. Acima de zero, o lucro do mercado está acima do normal do último ano: tendência de alta. Abaixo, tendência de baixa."},
      {id:"lucro", fonte:"on", pro:true, nome:"Oferta em lucro", fmt:pct, min:0, max:100, area:true,
       linhas:function(d){ return [{nome:"Oferta em lucro", cor:C.verde, v:col(d,6)}]; },
       texto:"Parte do bitcoin em circulação comprada abaixo do preço de hoje. Perto de 100% indica mercado aquecido; abaixo de 50%, a maioria está no prejuízo."},
      {id:"ondas", fonte:"on", pro:true, nome:"Ondas HODL", ondas:true, fmt:pct,
       texto:"Quanto da oferta está parado em cada faixa de idade desde a última movimentação. Faixas jovens crescendo indicam moedas antigas sendo vendidas; faixas velhas crescendo indicam acumulação."},
      {id:"rcv", nivel:2, fonte:"on", nome:"Capitalização realizada: variação semanal", fmt:sinal,
       faixas:[[null,0,"rgba(248,113,113,.10)","Moedas mudando de mãos com prejuízo"],[0,null,"rgba(22,163,74,.10)","Com lucro"]],
       linhas:function(d){ var c = d.map(function(r){ return r[2] != null && r[8] != null ? r[2] * r[8] : null; }); return [{nome:"Variação em 7 dias", cor:C.verde, v:c.map(function(x, i){ return i >= 7 && x && c[i - 7] ? (x / c[i - 7] - 1) * 100 : null; })}]; },
       livre:function(d){ return [{nome:"Variação em 7 dias", cor:C.verde, v:sc(d,"rc_var_sem")}]; },
       texto:"Quanto o valor realizado da rede (preço realizado × moedas em circulação) mudou em 7 dias. Subidas fortes: moedas trocando de mãos com lucro, realização de lucros. Quedas: trocando de mãos com prejuízo, sinal de capitulação."},
      {id:"bandas", fonte:"bv", pro:true, nome:"Bandas do preço realizado", log:true, fmt:usd, destaque:0,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"Banda de cima (95%)", cor:C.verm, v:bv(d,"rp_p95")}, {nome:"Meio (mediana)", cor:C.ouro, v:bv(d,"rp_p50")}, {nome:"Banda de baixo (5%)", cor:C.verde, v:bv(d,"rp_p5")}]; },
       texto:"O preço contra a distribuição histórica da sua distância ao preço realizado. Na banda de baixo, o preço esteve mais barato que em 95% dos dias da história; na de cima, mais caro que em 95%. Mostra o quão esticado ou descontado o mercado está."},
      {id:"tmm", fonte:"bv", pro:true, nome:"Média real do mercado e CVDD", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"Média real do mercado (True Market Mean)", cor:C.ouro, v:bv(d,"tmm")}, {nome:"Preço realizado", cor:C.azul, v:bv(d,"realizado")}, {nome:"CVDD", cor:C.verde, v:bv(d,"cvdd")}]; },
       texto:"Três pisos de custo. A média real do mercado é o custo de quem está ativo de fato, sem as moedas paradas há anos. O preço realizado é o custo de todas as moedas. O CVDD marcou o fundo exato dos ciclos passados. Preço abaixo da média real: o mercado ativo está no prejuízo."},
      {id:"mm2a", fonte:"s", nome:"Múltiplo da média de 2 anos", log:true, fmt:usd, destaque:0,
       linhas:function(d){ var m = sc(d,"mm2a"); return [{nome:"Preço", cor:C.branco, v:sc(d,"preco"), fina:true}, {nome:"Média de 2 anos", cor:C.verde, v:m}, {nome:"Média de 2 anos × 5", cor:C.verm, v:m.map(function(x){ return x == null ? null : x * 5; })}]; },
       texto:"O preço contra a média dos últimos 2 anos e contra 5 vezes essa média. Abaixo da média de 2 anos, o bitcoin esteve barato para o ciclo; acima de 5 vezes, perto dos topos de 2011, 2013 e 2017."},
      {id:"golden", fonte:"s", nome:"Golden Ratio Multiplier", log:true, fmt:usd, destaque:0,
       linhas:function(d){ var m = sc(d,"pi350x2").map(function(x){ return x == null ? null : x / 2; }), f = function(k){ return m.map(function(x){ return x == null ? null : x * k; }); };
         return [{nome:"Preço", cor:C.branco, v:sc(d,"preco"), fina:true}, {nome:"Média de 350 dias", cor:C.verde, v:m}, {nome:"× 1,6", cor:C.ouro, v:f(1.6)}, {nome:"× 2", cor:"#f97316", v:f(2)}, {nome:"× 3", cor:C.verm, v:f(3)}, {nome:"× 5", cor:C.roxo, v:f(5)}]; },
       texto:"A média de 350 dias multiplicada pela razão áurea (1,6) e por 2, 3 e 5. A cada ciclo, o topo bateu num múltiplo menor: um sinal de que as altas ficam menos explosivas à medida que o mercado cresce."},
      {id:"delta", nivel:2, fonte:"s", nome:"Delta price", log:true, fmt:usd, destaque:2,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:sc(d,"preco"), fina:true}, {nome:"Preço realizado", cor:C.azul, v:sc(d,"realizado")}, {nome:"Delta price", cor:C.verde, v:sc(d,"delta")}]; },
       texto:"Preço realizado menos o valor de mercado médio de toda a história, por moeda. Marcou a região dos fundos de 2015, 2018 e 2022 com poucos dias de diferença. Cálculo do EB sobre o dado do Bitview."},
      {id:"mvrv-pct", nivel:2, fonte:"s", nome:"Percentil histórico do MVRV", fmt:function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + "% da história"; }, min:0, max:100,
       faixas:[[null,10,"rgba(22,163,74,.14)","Mais barato que em 90% da história"],[90,null,"rgba(248,113,113,.14)","Mais caro que em 90%"]],
       linhas:function(d){ return [{nome:"Percentil do MVRV", cor:C.ouro, v:sc(d,"mvrv_pct")}]; },
       texto:"Em que ponto da história o MVRV de hoje está: 10% quer dizer que em só 10% dos dias até aquela data ele esteve mais baixo. Tira o efeito de o MVRV de cada ciclo ser menor que o do anterior."},
      {id:"tempo-zona", nivel:2, fonte:"s", nome:"Tempo na zona da Escala de Richter", fmt:dias, min:0, destaque:0,
       linhas:function(d){ return [{nome:"Dias seguidos na zona", cor:C.ouro, v:tempoZonaFina(d)}]; },
       texto:"Há quantos dias o MVRV está na mesma zona da Escala de Richter (acumulação abaixo de 1, intermediária de 1 a 3, euforia de 3 ou mais). Quedas para zero marcam a troca de zona. As fases de acumulação duraram de meses a mais de um ano."},
      {id:"sharpe", nivel:2, fonte:"s", nome:"Sharpe de 1 ano", fmt:dois, destaque:0,
       faixas:[[null,0,"rgba(248,113,113,.10)","Retorno negativo no ano"],[2,null,"rgba(22,163,74,.10)","Ano excepcional"]],
       linhas:function(d){ return [{nome:"Sharpe de 365 dias", cor:C.ouro, v:sc(d,"sharpe")}]; },
       texto:"Retorno do último ano dividido pela oscilação do último ano, sem descontar o juro. Mostra se o risco foi bem pago: acima de 2, um ano excepcional; abaixo de 0, o bitcoin perdeu dinheiro no período."}
    ]},
    {nome:"Holders e SOPR", itens:[
      {id:"sopr", fonte:"bv", nome:"SOPR (lucro de quem vende)", fmt:quatro,
       faixas:[[null,1,"rgba(248,113,113,.10)","Vendendo no prejuízo"],[1,null,"rgba(22,163,74,.08)","Vendendo no lucro"]],
       linhas:function(d){ return [{nome:"SOPR", cor:C.ouro, v:bv(d,"sopr")}]; },
       texto:"Preço de venda dividido pelo preço de compra das moedas que se moveram no dia. Acima de 1, quem vende sai no lucro; abaixo, no prejuízo. Em alta, o 1 costuma segurar como suporte; em baixa, como resistência. Use a média de 7 ou 30 dias na barra para tirar o ruído."},
      {id:"sopr-coortes", nivel:2, fonte:"bv", nome:"SOPR de curto e de longo prazo", fmt:quatro,
       faixas:[[null,1,"rgba(248,113,113,.10)","No prejuízo"],[1,null,"rgba(22,163,74,.08)","No lucro"]],
       linhas:function(d){ return [{nome:"Curto prazo (menos de 155 dias)", cor:C.verm, v:bv(d,"sth_sopr")}, {nome:"Longo prazo (155 dias ou mais)", cor:C.verde, v:bv(d,"lth_sopr")}]; },
       texto:"O SOPR separado por quem vende. Curto prazo abaixo de 1: os novatos estão capitulando, vendendo abaixo do que pagaram. Longo prazo muito acima de 1: os antigos estão realizando lucro, o que acontece perto dos topos."},
      {id:"cdd", nivel:2, fonte:"bv", nome:"Moedas antigas se mexendo (CDD)", fmt:mi, destaque:1,
       linhas:function(d){ return [{nome:"Moedas-dia destruídas, todas (milhões)", cor:C.cinza, v:bv(d,"cdd"), fina:true}, {nome:"Só de longo prazo (milhões)", cor:C.ouro, v:bv(d,"lth_cdd")}]; },
       texto:"Cada moeda gasta vale os dias que ficou parada. Picos mostram moedas velhas voltando a circular, quase sempre holders de longo prazo vendendo. Picos perto de topos sinalizam distribuição; calmaria longa, acumulação."},
      {id:"vida", nivel:2, fonte:"bv", nome:"Liveliness (o mercado está gastando ou guardando?)", fmt:quatro,
       linhas:function(d){ return [{nome:"Liveliness", cor:C.ouro, v:bv(d,"vida")}]; },
       texto:"Parte de todas as moedas-dia já criadas que já foi gasta. Subindo: os holders estão gastando mais do que acumulando tempo (distribuição). Caindo: estão guardando (acumulação, as mãos fortes seguram)."},
      {id:"oferta-coortes", nivel:2, fonte:"bv", nome:"Oferta de curto e de longo prazo", fmt:mibtc, destaque:1,
       linhas:function(d){ return [{nome:"Curto prazo (menos de 155 dias)", cor:C.verm, v:bv(d,"sth_oferta")}, {nome:"Longo prazo (155 dias ou mais)", cor:C.verde, v:bv(d,"lth_oferta")}]; },
       texto:"Quanto bitcoin está nas mãos de quem chegou há menos de 155 dias e de quem segura há mais tempo, em milhões de BTC. Nos topos, o longo prazo vende para o curto prazo; nos fundos, o curto prazo cansa e o longo prazo volta a crescer."},
      {id:"lucro-coortes", fonte:"bv", pro:true, nome:"Curto e longo prazo no lucro", fmt:pct, min:0, max:100, destaque:0,
       linhas:function(d){ return [{nome:"Curto prazo no lucro", cor:C.verm, v:bv(d,"sth_lucro")}, {nome:"Longo prazo no lucro", cor:C.verde, v:bv(d,"lth_lucro")}, {nome:"Toda a oferta no lucro", cor:C.branco, v:bv(d,"lucro"), fina:true}]; },
       texto:"Que parte das moedas de cada grupo está acima do preço de compra. Curto prazo quase todo no prejuízo costuma marcar o fim das quedas; longo prazo caindo abaixo de 50% só aconteceu nos fundos mais fundos."},
      {id:"urpd", fonte:"urpd", pro:true, nome:"Mapa de custo (URPD)", urpd:true,
       texto:"Quanto bitcoin foi comprado, pela última vez, em cada faixa de preço de US$ 2.000, separado em curto e longo prazo. Faixas altas são preços onde muita gente comprou: viram suporte quando o preço está acima e resistência quando está abaixo. A linha amarela é o preço de hoje."},
      {id:"sth-mvrv", fonte:"bv", pro:true, nome:"MVRV de curto prazo", fmt:dois,
       faixas:[[null,1,"rgba(22,163,74,.14)","Curto prazo no prejuízo"],[1.5,null,"rgba(248,113,113,.12)","Curto prazo com lucro alto"]],
       linhas:function(d){ return [{nome:"MVRV de curto prazo", cor:C.verm, v:bv(d,"sth_mvrv")}]; },
       texto:"O preço dividido pelo custo médio de quem comprou nos últimos 155 dias. Abaixo de 1, os novatos estão no prejuízo e costumam vender com medo; acima de 1,5, estão com lucro alto e tendem a realizar."},
      {id:"lth-mvrv", fonte:"bv", pro:true, nome:"MVRV de longo prazo", fmt:dois,
       faixas:[[null,1,"rgba(22,163,74,.14)","Longo prazo no prejuízo"],[3.5,null,"rgba(248,113,113,.12)","Lucro de topo"]],
       linhas:function(d){ return [{nome:"MVRV de longo prazo", cor:C.verde, v:bv(d,"lth_mvrv")}]; },
       texto:"O preço dividido pelo custo médio de quem segura há 155 dias ou mais. Abaixo de 1 só aconteceu nos fundos mais fundos; muito acima de 3, os antigos estão sentados num lucro grande e costumam distribuir."},
      {id:"nupl-coortes", nivel:2, fonte:"bv", nome:"NUPL de curto e de longo prazo", fmt:pct, destaque:1,
       faixas:[[null,0,"rgba(248,113,113,.10)","No prejuízo"]],
       linhas:function(d){ var p = function(k){ return bv(d,k).map(function(x){ return x == null ? null : x * 100; }); }; return [{nome:"Curto prazo", cor:C.verm, v:p("sth_nupl")}, {nome:"Longo prazo", cor:C.verde, v:p("lth_nupl")}]; },
       texto:"O lucro ou prejuízo ainda não realizado de cada grupo, como parte do que ele vale hoje. Curto prazo muito negativo: capitulação dos novatos. Longo prazo acima de 75%: euforia dos antigos."},
      {id:"rp-idades", fonte:"bv", pro:true, nome:"Preço realizado por faixa de idade", log:true, fmt:usd, destaque:0,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"1 dia a 1 semana", cor:C.verm, v:bv(d,"rp_1s")}, {nome:"1 semana a 1 mês", cor:"#f97316", v:bv(d,"rp_1m")}, {nome:"6 a 9 meses", cor:C.ouro, v:bv(d,"rp_6m")}, {nome:"1 ano a 18 meses", cor:C.verde, v:bv(d,"rp_1a")}, {nome:"2 a 3 anos", cor:C.azul, v:bv(d,"rp_2a")}, {nome:"5 a 6 anos", cor:C.roxo, v:bv(d,"rp_5a")}]; },
       texto:"O custo médio de cada geração de compradores, pela idade das moedas. Mostra quem está no lucro e quem está no prejuízo: as faixas acima do preço são grupos que podem vender para sair no zero a zero."},
      {id:"moedas-antigas", fonte:"bv", nome:"Moedas paradas há 10 anos ou mais", fmt:mibtc, destaque:0,
       linhas:function(d){ var a = bv(d,"o_10a"), b = bv(d,"o_12a"), c = bv(d,"o_15a"); return [{nome:"10 anos ou mais (total)", cor:C.ouro, v:soma([a, b, c])}, {nome:"Mais de 15 anos", cor:C.roxo, v:c}, {nome:"12 a 15 anos", cor:C.azul, v:b}, {nome:"10 a 12 anos", cor:C.verde, v:a}]; },
       texto:"Quanto bitcoin não se mexe há 10 anos ou mais, em milhões de BTC. Boa parte provavelmente está perdida para sempre, o que deixa a oferta real menor do que os 21 milhões."},
      {id:"lucro-prejuizo", nivel:2, fonte:"bv", nome:"Lucro e prejuízo realizados", fmt:usmi, destaque:0,
       linhas:function(d){ return [{nome:"Lucro realizado no dia", cor:C.verde, v:bv(d,"lucro_real")}, {nome:"Prejuízo realizado no dia", cor:C.verm, v:bv(d,"prej_real")}]; },
       texto:"Quanto dinheiro, em dólar, quem vendeu no dia ganhou ou perdeu contra o preço que pagou. Picos de prejuízo marcam capitulações; picos de lucro, realização perto de topos. Use a média de 7 dias na barra."},
      {id:"nrpl", nivel:2, fonte:"bv", nome:"Resultado líquido realizado (NRPL)", fmt:usmi, barras:true,
       linhas:function(d){ return [{nome:"Lucro menos prejuízo realizado", cor:C.ouro, v:bv(d,"nrpl")}]; },
       texto:"O lucro realizado menos o prejuízo realizado do dia. Acima de zero, quem vende sai no lucro; longos períodos abaixo de zero acontecem em mercados de baixa."},
      {id:"lp-razao", fonte:"bv", pro:true, nome:"Razão lucro/prejuízo realizado", fmt:dois, log:true,
       faixas:[[null,1,"rgba(248,113,113,.10)","Mais prejuízo que lucro"],[1,null,"rgba(22,163,74,.06)","Mais lucro que prejuízo"]],
       linhas:function(d){ return [{nome:"Lucro ÷ prejuízo", cor:C.ouro, v:bv(d,"lp_razao")}]; },
       texto:"Quantas vezes o lucro realizado do dia supera o prejuízo realizado. Abaixo de 1 o mercado está entregando moedas com prejuízo; o retorno para cima de 1 costuma confirmar a saída de um fundo."},
      {id:"asopr", nivel:2, fonte:"bv", nome:"SOPR ajustado (aSOPR)", fmt:quatro,
       faixas:[[null,1,"rgba(248,113,113,.10)","Vendendo no prejuízo"],[1,null,"rgba(22,163,74,.08)","Vendendo no lucro"]],
       linhas:function(d){ return [{nome:"aSOPR", cor:C.ouro, v:bv(d,"asopr")}]; },
       texto:"O SOPR sem as moedas que se mexeram há menos de 1 hora, que são quase todas trocas internas de corretoras. Fica mais limpo para ler se quem vende de verdade está no lucro (acima de 1) ou no prejuízo."},
      {id:"dormencia", nivel:2, fonte:"bv", nome:"Dormência", fmt:dias, destaque:0,
       linhas:function(d){ return [{nome:"Dormência do dia", cor:C.ouro, v:bv(d,"dormencia")}]; },
       texto:"A idade média, em dias, das moedas gastas no dia. Subindo: moedas velhas voltando a circular, holders antigos vendendo. Baixa: o mercado gira só moedas novas e os antigos seguram."},
      {id:"reserve-risk", fonte:"bv", pro:true, nome:"Reserve Risk", log:true, fmt:sete,
       faixas:[[null,0.0015,"rgba(22,163,74,.14)","Confiança alta, preço baixo"],[0.02,null,"rgba(248,113,113,.14)","Confiança baixa, preço alto"]],
       linhas:function(d){ return [{nome:"Reserve Risk", cor:C.ouro, v:bv(d,"reserve_risk")}]; },
       texto:"O preço contra a convicção dos holders de longo prazo (o quanto eles deixam de vender). Baixo: os antigos seguram mesmo com o preço baixo, historicamente a melhor relação entre risco e retorno. Alto: preço caro e convicção em queda."},
      {id:"rhodl", fonte:"bv", pro:true, nome:"RHODL Ratio", log:true, fmt:inteiro,
       linhas:function(d){ return [{nome:"RHODL", cor:C.ouro, v:bv(d,"rhodl")}]; },
       texto:"O valor realizado das moedas de 1 semana contra o das moedas de 1 a 2 anos. Explode quando o dinheiro novo domina o mercado, o que marcou os topos; cai ao mínimo quando só os antigos ficam."},
      {id:"termocap", nivel:2, fonte:"bv", nome:"Múltiplo do thermocap", log:true, fmt:dois,
       linhas:function(d){ var m = bv(d,"cap_mercado"), t = bv(d,"termocap"); return [{nome:"Valor de mercado ÷ thermocap", cor:C.ouro, v:m.map(function(x, i){ return x != null && t[i] ? x / t[i] : null; })}]; },
       texto:"O valor de mercado dividido por tudo o que já foi pago aos mineradores desde 2009 (o thermocap, hoje perto de US$ 100 bilhões). Mede quanto o mercado paga acima do custo de segurança da rede: perto de topos, mais de 30 vezes."},
      {id:"nvt", nivel:2, fonte:"bv", nome:"NVT e NVT Signal", fmt:dois, destaque:1,
       linhas:function(d){ return [{nome:"NVT", cor:C.cinza, v:bv(d,"nvt"), fina:true}, {nome:"NVT Signal", cor:C.ouro, v:bv(d,"nvt_sinal")}]; },
       texto:"O valor da rede dividido pelo volume que ela transfere, como um preço/lucro do bitcoin. Alto: a rede vale muito para o uso que tem. O NVT Signal usa a média de 90 dias do volume e tira o ruído."},
      {id:"carteiras", fonte:"bv", pro:true, nome:"Oferta por tamanho de carteira", fmt:pct, pilha:true, min:0, max:100, destaque:0,
       linhas:function(d){ var ls = [["bal_100k","100 mil BTC ou mais","#6366f1"],["bal_10k","10 mil a 100 mil BTC (baleias)",C.azul],["bal_1k","1 mil a 10 mil BTC (tubarões)","#14b8a6"],["bal_100","100 a 1 mil BTC",C.verde],["bal_10","10 a 100 BTC",C.ouro],["bal_1","1 a 10 BTC","#f97316"]].map(function(x){ return {nome:x[1], cor:x[2], v:bv(d,x[0])}; });
         ls.push({nome:"Menos de 1 BTC", cor:C.verm, v:d.map(function(_, i){ var t = 0, ok = false; ls.forEach(function(l){ if(l.v[i] != null){ t += l.v[i]; ok = true; } }); return ok ? Math.max(0, 100 - t) : null; })}); return ls; },
       texto:"Como o bitcoin está dividido entre carteiras pequenas e grandes, pelo saldo de cada endereço. Endereços gigantes costumam ser corretoras e custodiantes de ETF, não pessoas: a fatia deles cresce quando o bitcoin sai da mão do varejo para a custódia."},
      {id:"baleias", nivel:2, fonte:"bv", nome:"Baleias: endereços com 1.000 BTC ou mais", fmt:inteiro,
       linhas:function(d){ return [{nome:"Endereços com 1.000 BTC ou mais", cor:C.azul, v:soma([bv(d,"end_1k"), bv(d,"end_10k"), bv(d,"end_100k")])}]; },
       texto:"Quantos endereços guardam 1.000 bitcoins ou mais. Sobe quando grandes compradores acumulam; muitos desses endereços são de corretoras e de ETFs."},
      {id:"inteiros", fonte:"bv", nome:"Endereços com 1 BTC ou mais", fmt:mil,
       linhas:function(d){ return [{nome:"Endereços com 1 BTC ou mais", cor:C.ouro, v:soma([bv(d,"end_1"), bv(d,"end_10"), bv(d,"end_100"), bv(d,"end_1k"), bv(d,"end_10k"), bv(d,"end_100k")])}]; },
       texto:"Quantos endereços têm pelo menos um bitcoin inteiro. Conta endereços, não pessoas, mas a tendência mostra se o bitcoin está se espalhando ou se concentrando."}
    ]},
    {nome:"Preço", itens:[
      {id:"mm200s", fonte:"rede", nome:"Média de 200 semanas", log:true, fmt:usd, destaque:1,
       linhas:function(d){ var p = col(d,5); return [{nome:"Preço", cor:C.branco, v:p, fina:true}, {nome:"Média de 200 semanas", cor:C.verde, v:media(p,1400)}]; },
       livre:function(d){ return [{nome:"Preço", cor:C.branco, v:sc(d,"preco"), fina:true}, {nome:"Média de 200 semanas", cor:C.verde, v:sc(d,"mm200s")}]; },
       texto:"Média do preço nos últimos quatro anos, cerca de um ciclo inteiro. Nos fundos de ciclo, o preço encostou nela."},
      {id:"pi", fonte:"rede", nome:"Pi Cycle Top", log:true, fmt:usd, destaque:1,
       linhas:function(d){ var p = col(d,5), a = media(p,111), b = media(p,350).map(function(x){ return x == null ? null : x * 2; }); return [{nome:"Preço", cor:C.cinza, v:p, fina:true}, {nome:"Média 111 dias", cor:C.ouro, v:a}, {nome:"Média 350 dias × 2", cor:C.verm, v:b}]; },
       livre:function(d){ return [{nome:"Preço", cor:C.cinza, v:sc(d,"preco"), fina:true}, {nome:"Média 111 dias", cor:C.ouro, v:sc(d,"pi111")}, {nome:"Média 350 dias × 2", cor:C.verm, v:sc(d,"pi350x2")}]; },
       texto:"Quando a média de 111 dias cruza acima do dobro da média de 350 dias, o indicador marcou os topos de ciclo com poucos dias de diferença."},
      {id:"lei", nivel:2, fonte:"on", nome:"Lei de potência", log:true, fmt:usd, destaque:0,
       linhas:function(d){ var l = leiPotencia(d); if(!l) return [{nome:"Preço", cor:C.branco, v:col(d,1)}]; return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Tendência", cor:C.ouro, v:l.meio}, {nome:"Faixa de baixo (5%)", cor:C.azul, v:l.baixo}, {nome:"Faixa de cima (95%)", cor:C.azul, v:l.cima}]; },
       livre:function(d){ return this.linhas(d); },
       texto:"A tendência de longo prazo do preço, ajustada pelo EB sobre todo o histórico desde 2011 (log do preço contra log dos dias desde o bloco gênese). Em 90% dos dias, o preço ficou entre as duas faixas. É um modelo, não uma previsão: quando o preço passa muito tempo fora das faixas, o próprio modelo pode precisar de revisão."},
      {id:"queda", fonte:"s", nome:"Queda desde a máxima histórica", fmt:sinal, max:0,
       linhas:function(d){ var p = sc(d,"preco"), a = sc(d,"ath"); return [{nome:"Distância da máxima", cor:C.verm, v:p.map(function(x, i){ return x != null && a[i] ? (x / a[i] - 1) * 100 : null; })}]; },
       texto:"Quanto o preço está abaixo do maior preço de fechamento até aquela data. Nos fundos dos ciclos passados, a queda passou de 75%; a cada ciclo ela tem sido menor."},
      {id:"vol", fonte:"on", nome:"Volatilidade", fmt:function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + "% ao ano"; }, min:0, destaque:0,
       linhas:function(d){ var p = col(d,1); return [{nome:"30 dias", cor:C.branco, v:volat(p, 30)}, {nome:"1 ano", cor:C.ouro, v:volat(p, 365)}]; },
       livre:function(d){ return [{nome:"30 dias", cor:C.branco, v:sc(d,"vol30")}, {nome:"1 ano", cor:C.ouro, v:sc(d,"vol365")}]; },
       texto:"Quanto o preço oscila, em % ao ano: em 30 dias (o momento) e em 1 ano (a tendência). A volatilidade do bitcoin cai a cada ciclo; picos de curto prazo costumam vir em capitulações e em topos."},
      {id:"velas", fonte:"bv", nome:"Velas semanais do preço", log:true, fmt:usd, destaque:0,
       linhas:function(d){ return [{nome:"Semana (abertura, máxima, mínima e fechamento)", cor:C.ouro, v:bv(d,"vela_c"), velas:{o:bv(d,"vela_o"), h:bv(d,"vela_h"), l:bv(d,"vela_l")}}]; },
       texto:"Cada vela é uma semana, de segunda a domingo: o corpo vai da abertura ao fechamento (verde se fechou acima, vermelho se fechou abaixo) e o pavio mostra a máxima e a mínima. Só semanas já fechadas."},
      {id:"rsi", fonte:"bv", nome:"RSI semanal", fmt:dois, min:0, max:100,
       faixas:[[null,30,"rgba(22,163,74,.14)","Abaixo de 30: sobrevendido"],[70,null,"rgba(248,113,113,.14)","Acima de 70: sobrecomprado"]],
       linhas:function(d){ return [{nome:"RSI de 14 semanas", cor:C.ouro, v:bv(d,"ta_rsi")}]; },
       texto:"Índice de força relativa de 14 semanas (método de Wilder): compara o tamanho das altas com o das quedas. Acima de 70, o preço subiu rápido demais para o ritmo recente; abaixo de 30, caiu rápido demais. No bitcoin, o RSI semanal abaixo de 30 apareceu perto dos fundos de ciclo."},
      {id:"macd", fonte:"bv", nome:"MACD semanal", fmt:sinal, zero:true, destaque:0,
       linhas:function(d){ return [{nome:"MACD (média de 12 − média de 26 semanas)", cor:C.ouro, v:bv(d,"ta_macd")}, {nome:"Sinal (média de 9 semanas do MACD)", cor:C.branco, v:bv(d,"ta_macd_sinal"), fina:true}]; },
       texto:"Diferença entre as médias exponenciais de 12 e 26 semanas, em % do preço para comparar ciclos. MACD acima do sinal: a tendência ganha força; abaixo, perde."},
      {id:"bollinger", fonte:"bv", nome:"Bandas de Bollinger (20 semanas)", log:true, fmt:usd, destaque:0,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"Banda de cima (+2 desvios)", cor:C.verm, v:bv(d,"ta_bb_sup")}, {nome:"Banda de baixo (−2 desvios)", cor:C.verde, v:bv(d,"ta_bb_inf")}]; },
       texto:"Média de 20 semanas com uma faixa de 2 desvios-padrão para cima e para baixo. Fora da faixa, o preço está esticado para o momento. As bandas se abrem nos movimentos fortes e se fecham nas calmarias."},
      {id:"bollinger-largura", fonte:"bv", nome:"Aperto das bandas de Bollinger", fmt:pct, min:0,
       linhas:function(d){ return [{nome:"Largura das bandas (% da média)", cor:C.ouro, v:bv(d,"ta_bb_larg")}]; },
       texto:"Distância entre as bandas de Bollinger de 20 semanas, em % da média. Bandas muito apertadas mostram volatilidade baixa, que no bitcoin costuma anteceder um movimento forte (para cima ou para baixo)."},
      {id:"medias-21-55", fonte:"bv", nome:"Cruzamento das médias de 21 e 55 semanas", log:true, fmt:usd, destaque:0,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:bv(d,"preco"), fina:true}, {nome:"Média exponencial de 21 semanas", cor:C.ouro, v:bv(d,"ta_ema21")}, {nome:"Média exponencial de 55 semanas", cor:C.azul, v:bv(d,"ta_ema55")}]; },
       marcas:function(rows){ var out = [], ant = null; rows.forEach(function(r, i){ if(r.a1 == null || r.a2 == null) return; var s = r.a1 > r.a2; if(ant !== null && s !== ant) out.push({i:i, k:"a1", c:s ? "#16a34a" : "#f87171", f:s ? "^" : "v", r:6}); ant = s; }); return out; },
       texto:"Médias exponenciais de 21 e 55 semanas, as mais usadas para o ciclo do bitcoin. As setas marcam os cruzamentos: a de 21 cruzando para cima costuma confirmar uma alta de ciclo; para baixo, um mercado de baixa. Os cruzamentos chegam atrasados de propósito: confirmam, não antecipam."},
      {id:"z200", fonte:"bv", nome:"Z-score do preço (200 dias)", fmt:dois, zero:true,
       faixas:[[null,-2,"rgba(22,163,74,.14)","2 desvios abaixo da média"],[2,null,"rgba(248,113,113,.14)","2 desvios acima da média"]],
       linhas:function(d){ return [{nome:"Desvios em relação à média de 200 dias", cor:C.ouro, v:bv(d,"ta_z200")}]; },
       texto:"Quantos desvios-padrão o preço está acima ou abaixo da sua média de 200 dias. Mostra quando o preço se afastou demais do normal recente."},
      {id:"mayer", fonte:"bv", nome:"Múltiplo de Mayer", fmt:dois,
       faixas:[[null,0.8,"rgba(22,163,74,.14)","Abaixo de 0,8"],[2.4,null,"rgba(248,113,113,.14)","Acima de 2,4"]],
       linhas:function(d){ return [{nome:"Preço ÷ média de 200 dias", cor:C.ouro, v:bv(d,"ta_mayer")}]; },
       texto:"O preço dividido pela média dos últimos 200 dias, criado por Trace Mayer. Abaixo de 0,8, o bitcoin esteve historicamente barato para a tendência; acima de 2,4, esticado. É o mesmo cálculo de vários sites, aqui com o preço do Bitview."},
      {id:"tendencia", nivel:2, fonte:"bv", nome:"Força da tendência", fmt:dois, min:-20, max:20, zero:true,
       faixas:[[null,0,"rgba(248,113,113,.08)","Tendência de baixa"],[0,null,"rgba(22,163,74,.08)","Tendência de alta"]],
       linhas:function(d){ return [{nome:"Força (−20 a +20)", cor:C.ouro, v:bv(d,"ta_tend")}]; },
       texto:"Nota de −20 a +20 para a tendência, no método de Robert Carver (pysystemtrade): três cruzamentos de médias (16/64, 32/128 e 64/256 dias) divididos pela volatilidade do momento, para uma alta calma pesar mais que uma alta nervosa. +10 é uma tendência de alta normal; +20, muito forte."},
      {id:"viradas", fonte:"vir", nome:"Pontos de virada da tendência", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço (semanal)", cor:C.branco, v:col(d,1), fina:true}, {nome:"Tendência por trechos", cor:C.ouro, v:col(d,2)}]; },
       marcas:function(rows){ var vs = {}; (estado.virMeta.viradas || []).forEach(function(x){ vs[x] = 1; }); var out = []; rows.forEach(function(r, i){ if(vs[r.d]) out.push({i:i, k:"a1", c:"#fddd10", r:6}); }); return out; },
       valorTxt:function(){ var t = (estado.virMeta.trechos || []).slice(-1)[0]; return t ? "Trecho atual: " + (t.ao_ano > 0 ? "+" : t.ao_ano < 0 ? "−" : "") + num(Math.abs(t.ao_ano), 1) + "% ao ano" : "sem dado"; },
       texto:"Datas em que a tendência do bitcoin mudou de ritmo, achadas pelo algoritmo de segmentação do ruptures no preço semanal (cada trecho é uma reta no gráfico em escala log). As bolinhas marcam as viradas. É uma leitura do passado: a última virada só se confirma semanas depois e pode mudar com dados novos."}
    ]},
    {nome:"Rede e mineração", itens:[
      {id:"adocao", nivel:2, fonte:"s", nome:"Momentum da adoção", fmt:mil, destaque:0,
       linhas:function(d){ return [{nome:"Endereços ativos, média de 30 dias", cor:C.ouro, v:sc(d,"adr30")}, {nome:"Média de 1 ano", cor:C.cinza, v:sc(d,"adr365")}]; },
       texto:"Endereços ativos em média de 30 dias contra a média de 1 ano. Curta acima da longa: a rede está ganhando uso. Abaixo: perdendo. Conta endereços, não pessoas."},
      {id:"atividade", fonte:"s", nome:"Endereços ativos e transações", fmt:mil, destaque:0,
       linhas:function(d){ return [{nome:"Endereços ativos por dia (média 7 dias)", cor:C.ouro, v:sc(d,"adr")}, {nome:"Transações por dia (média 7 dias)", cor:C.azul, v:sc(d,"tx")}]; },
       texto:"Quantos endereços aparecem em transações e quantas transações a rede confirma por dia, em média de 7 dias. Uso da rede subindo com o preço confirma a alta; preço subindo com uso caindo pede cuidado."},
      {id:"puell", fonte:"rede", nome:"Puell Multiple", fmt:dois,
       faixas:[[null,.5,"rgba(22,163,74,.14)","Mineradores apertados"],[4,null,"rgba(248,113,113,.14)","Mineradores folgados"]],
       linhas:function(d){ var u = d.map(function(r){ return r[4] != null && r[5] != null ? r[4] * r[5] : null; }), m = media(u, 365); return [{nome:"Puell Multiple", cor:C.ouro, v:puellFechado(d, u.map(function(x, i){ return x != null && m[i] ? x / m[i] : null; }))}]; },
       livre:function(d){ return [{nome:"Puell Multiple", cor:C.ouro, v:puellFechado(d, sc(d,"puell"))}]; },
       bv:function(d){ return [{nome:"Puell Multiple", cor:C.ouro, v:puellFechado(d, bv(d,"puell"))}]; },
       texto:"Valor em dólar das moedas novas emitidas por dia, dividido pela média do último ano. Abaixo de 0,5 a receita dos mineradores está espremida (fundo de ciclo); acima de 4, folgada (topo). Só entram dias já fechados (UTC)."},
      {id:"hashrate", fonte:"rede", nome:"Hashrate e Hash Ribbons", log:true, fmt:ehs, destaque:0,
       bv:function(d){ return [{nome:"Hashrate", cor:C.branco, v:bv(d,"hashrate")}]; },
       linhas:function(d){ var h = col(d,1); return [{nome:"Hashrate (média 7 dias)", cor:C.branco, v:media(h,7), fina:true}, {nome:"Média 30 dias", cor:C.verde, v:media(h,30)}, {nome:"Média 60 dias", cor:C.verm, v:media(h,60)}]; },
       texto:"Poder de processamento da rede, estimado pelo trabalho dos blocos de cada dia. Quando a média de 30 dias cruza abaixo da de 60, os mineradores estão sob pressão (capitulação); o cruzamento de volta para cima historicamente marcou boas entradas."},
      {id:"dificuldade", fonte:"rede", nome:"Dificuldade", log:true, fmt:tri,
       bv:function(d){ return [{nome:"Dificuldade", cor:C.roxo, v:bv(d,"dificuldade").map(function(x){ return x == null ? null : x * 1e12; })}]; },
       linhas:function(d){ return [{nome:"Dificuldade", cor:C.roxo, v:col(d,2)}]; },
       texto:"Quanto trabalho a rede exige por bloco. Ajusta a cada 2016 blocos (cerca de duas semanas) para manter um bloco a cada 10 minutos."},
      {id:"pools", fonte:"bv", nome:"Quem minera: pools", fmt:pct, pilha:true, min:0, max:100, destaque:0,
       linhas:function(d){ var ls = POOLS.map(function(p){ return {nome:p[1], cor:p[2], v:bv(d,p[0])}; });
         ls.push({nome:"Outros", cor:"#3f3f46", v:d.map(function(_, i){ var s = 0, ok = false; ls.forEach(function(l){ if(l.v[i] != null){ s += l.v[i]; ok = true; } }); return ok ? Math.max(0, 100 - s) : null; })}); return ls; },
       texto:"Parte dos blocos minerados por cada pool no último mês. Mostra o quanto a mineração está concentrada: duas pools somando mais da metade dos blocos é um risco que o mercado acompanha."},
      {id:"enderecos", fonte:"bv", nome:"Endereços com saldo", fmt:mi,
       linhas:function(d){ return [{nome:"Endereços com saldo (milhões)", cor:C.ouro, v:bv(d,"enderecos").map(function(x){ return x == null ? null : x / 1e6; })}]; },
       texto:"Quantos endereços têm algum bitcoin. Conta endereços, não pessoas: uma pessoa pode ter muitos, e uma corretora guarda o dinheiro de milhões em poucos. A tendência de longo prazo mostra a rede crescendo."},
      {id:"novos", fonte:"bv", nome:"Endereços novos e transações por dia", fmt:mil,
       linhas:function(d){ return [{nome:"Endereços novos por dia", cor:C.azul, v:bv(d,"novos")}, {nome:"Transações por dia", cor:C.ouro, v:bv(d,"tx")}]; },
       texto:"Quantos endereços aparecem pela primeira vez e quantas transações a rede confirma a cada dia. Uso subindo junto com o preço confirma a alta; preço subindo com uso caindo pede cuidado."},
      {id:"receita-min", fonte:"bv", nome:"Receita dos mineradores", fmt:usmi, destaque:0,
       linhas:function(d){ return [{nome:"Moedas novas + taxas, por dia", cor:C.ouro, v:bv(d,"receita_min")}]; },
       texto:"Quanto os mineradores recebem por dia, em dólar, somando as moedas novas e as taxas. Cai pela metade a cada halving, se o preço não compensar; é o que paga a segurança da rede."},
      {id:"taxas-part", fonte:"bv", nome:"Taxas na receita dos mineradores", fmt:pct, min:0,
       linhas:function(d){ return [{nome:"Parte das taxas", cor:C.azul, v:bv(d,"taxas_part")}]; },
       texto:"Quanto da receita dos mineradores vem das taxas pagas pelos usuários, e não das moedas novas. Com os halvings, as taxas precisam crescer para manter a rede segura no longo prazo."},
      {id:"hashprice", fonte:"bv", nome:"Hash price", fmt:hp, log:true,
       linhas:function(d){ return [{nome:"Receita por PH/s por dia", cor:C.ouro, v:bv(d,"hashprice")}]; },
       texto:"Quanto um petahash por segundo de mineração rende por dia, em dólar. É a margem do minerador: no mínimo histórico, as máquinas menos eficientes desligam e vem a capitulação."},
      {id:"taproot", fonte:"bv", nome:"Adoção do Taproot", fmt:pct, min:0, destaque:1,
       linhas:function(d){ return [{nome:"Bitcoin em endereços Taproot", cor:C.verde, v:bv(d,"p2tr_oferta")}, {nome:"Transações com Taproot (média de 1 mês)", cor:C.ouro, v:bv(d,"p2tr_tx")}]; },
       texto:"Quanto a rede usa o Taproot, a atualização de 2021 que deixa transações mais privadas e baratas. Mostra a velocidade com que carteiras e corretoras adotam as melhorias do protocolo."}
    ]},
    {nome:"ETFs e derivativos", itens:[
      {id:"etf-fluxo", fonte:"etff", nome:"Fluxo diário dos ETFs", fmt:btc, barras:true,
       linhas:function(d){ return [{nome:"Entrada líquida do dia", cor:C.verde, v:col(d,1)}]; },
       texto:"Quanto bitcoin os ETFs à vista dos EUA compraram (verde) ou venderam (vermelho) em cada pregão, somando todos os fundos, desde a estreia em 11/01/2024."},
      {id:"etf-saldo", fonte:"etfs", nome:"Bitcoin guardado nos ETFs", fmt:btc0, area:true,
       linhas:function(d){ return [{nome:"Saldo dos ETFs", cor:C.ouro, v:col(d,1)}]; },
       texto:"Quanto bitcoin os ETFs à vista dos EUA guardam somados, pregão a pregão. Estimativa do EB: os 619.220 BTC que o GBTC, da Grayscale, já tinha na estreia em 11/01/2024 mais todas as entradas e menos as saídas desde então."},
      {id:"etf-custo", fonte:"etf", pro:true, nome:"Custo médio estimado dos ETFs", log:true, fmt:usd, destaque:1,
       linhas:function(d){ return [{nome:"Preço", cor:C.branco, v:col(d,1), fina:true}, {nome:"Custo médio estimado dos ETFs", cor:C.ouro, v:col(d,2)}]; },
       texto:"O preço médio das moedas que entraram pelos ETFs de bitcoin à vista dos EUA desde 11/01/2024. Cada dia de entrada líquida conta como compra ao preço do dia; cada dia de saída, como venda ao custo médio do momento. Preço abaixo da linha: quem entrou pelos ETFs está, em média, no prejuízo. Estimativa do EB."},
      {id:"cot", fonte:"bv", fonteTxt:COT_FONTE, nome:"Posição na CME por tipo de participante (COT)", fmt:contratos, destaque:0,
       faixas:[[null,0,"rgba(248,113,113,.06)","Vendidos"],[0,null,"rgba(22,163,74,.05)","Comprados"]],
       linhas:function(d){ var n = function(a, b){ var x = bv(d,a), y = bv(d,b); return x.map(function(v, i){ return v != null && y[i] != null ? v - y[i] : null; }); };
         return [{nome:"Gestoras (comprado − vendido)", cor:C.verde, v:n("cot_am_l","cot_am_s")}, {nome:"Fundos alavancados", cor:C.verm, v:n("cot_lev_l","cot_lev_s")}, {nome:"Bancos e dealers", cor:C.azul, v:n("cot_dealer_l","cot_dealer_s")}]; },
       texto:"A posição líquida no futuro de bitcoin da CME (contrato de 5 BTC), por tipo de participante, no relatório semanal da CFTC. Fundos alavancados vendidos com gestoras compradas costuma ser arbitragem com ETF, não aposta na queda. Posição de terça, publicada na sexta; aparece no domingo da semana."},
      {id:"cme-oi", fonte:"bv", fonteTxt:COT_FONTE, nome:"Open interest no futuro da CME", fmt:btc0, area:true,
       linhas:function(d){ return [{nome:"Contratos em aberto, em BTC", cor:C.ouro, v:cme(d,"cot_oi")}]; },
       texto:"Quanto bitcoin está travado em contratos futuros da CME, a bolsa de Chicago onde operam gestoras, fundos e bancos dos EUA. Cada contrato vale 5 BTC. Sobe quando as instituições abrem posição (comprada ou vendida) e cai quando desmontam. Relatório semanal da CFTC: posição de terça, publicada na sexta; aparece no domingo da semana."},
      {id:"cme-alav", fonte:"bv", fonteTxt:COT_FONTE + "; valor de mercado pelo Bitview; cálculo do EB", nome:"Alavancagem institucional: CME sobre o valor de mercado", fmt:pct2,
       linhas:function(d){ var oi = cme(d,"cot_oi"), p = bv(d,"preco"), cap = bv(d,"cap_mercado");
         return [{nome:"Open interest da CME ÷ valor de mercado", cor:C.ouro, v:oi.map(function(v, i){ return v != null && p[i] && cap[i] ? v * p[i] / (cap[i] * 1e9) * 100 : null; })}]; },
       texto:"O valor dos contratos futuros em aberto na CME dividido pelo valor de mercado de todo o bitcoin. Mede quanta alavancagem institucional existe em relação ao tamanho do mercado: perto das máximas, o mercado fica mais sensível a desmontes forçados. Cálculo do EB com o relatório semanal da CFTC e o preço do Bitview."},
      {id:"cme-fundos", fonte:"bv", fonteTxt:COT_FONTE, nome:"Fundos vendidos e gestoras compradas na CME (basis trade)", fmt:btc0, destaque:0,
       linhas:function(d){ return [{nome:"Fundos alavancados vendidos", cor:C.verm, v:cme(d,"cot_lev_s")}, {nome:"Gestoras compradas", cor:C.verde, v:cme(d,"cot_am_l")}]; },
       texto:"Em BTC, quanto os fundos alavancados (hedge funds) estão vendidos e quanto as gestoras estão compradas no futuro da CME. Grande parte da venda dos fundos é arbitragem: compram ETF à vista e vendem o futuro para ganhar a diferença de preço (o basis), sem apostar na queda. Quando essa diferença some, eles desmontam as duas pontas, e saem ETF e contrato juntos."},
      {id:"cme-quem", fonte:"bv", fonteTxt:COT_FONTE, nome:"Quem está comprado no futuro da CME", fmt:pct, pilha:true, min:0, max:100, destaque:0,
       linhas:function(d){ var oi = bv(d,"cot_oi"), f = function(k){ var x = bv(d,k); return x.map(function(v, i){ return v != null && oi[i] ? v / oi[i] * 100 : null; }); };
         var g = f("cot_am_l"), a = f("cot_lev_l"), b = f("cot_dealer_l");
         return [{nome:"Gestoras", cor:C.verde, v:g}, {nome:"Fundos alavancados", cor:C.verm, v:a}, {nome:"Bancos e dealers", cor:C.azul, v:b},
                 {nome:"Outros e pequenos", cor:C.cinza, v:g.map(function(v, i){ return v != null && a[i] != null && b[i] != null ? Math.max(0, 100 - v - a[i] - b[i]) : null; })}]; },
       texto:"Divisão do lado comprado dos contratos da CME entre gestoras, fundos alavancados, bancos e o resto do mercado (outros grandes e posições pequenas). Gestoras ganhando espaço indicam dinheiro institucional de longo prazo; fundos alavancados crescendo, mais aposta de curto prazo."}
    ]},
    {nome:"Stablecoins", itens:[
      {id:"st-oferta", fonte:"bv", fonteTxt:"Tether (página de transparência) e Circle (API pública do USDC): números publicados pelos emissores", nome:"Stablecoins em dólar: USDT e USDC", fmt:usbi, destaque:2,
       linhas:function(d){ return [{nome:"USDT", cor:C.verde, v:bv(d,"st_usdt")}, {nome:"USDC", cor:C.azul, v:bv(d,"st_usdc")}, {nome:"USDT + USDC", cor:C.branco, v:bv(d,"st_total")}]; },
       texto:"Quanto dinheiro existe em dólar digital, em bilhões: é o caixa parado dentro do mercado cripto, pronto para comprar. Números publicados pelos próprios emissores (Tether e Circle), que juntos são mais de 85% das stablecoins em dólar. A série começa em 15/12/2026, quando o EB trocou de fonte; para o histórico longo, veja o gráfico \"Todas as stablecoins em dólar\"."},
      {id:"usdt-premio", nivel:2, fonte:"bv", fonteTxt:"Binance (USDT/BRL) e PTAX do Banco Central; cálculo do EB", nome:"Prêmio do dólar cripto (USDT no Brasil)", fmt:sinal, destaque:1,
       linhas:function(d){ var p = bv(d,"usdt_premio"); return [{nome:"Prêmio do dia", cor:C.cinza, v:p, fina:true}, {nome:"Média de 7 leituras", cor:C.ouro, v:media(p, 7)}]; },
       texto:"Quanto o brasileiro paga pelo dólar digital (USDT) acima do dólar oficial (PTAX de venda do Banco Central). Prêmio alto: corrida para o dólar por fora do banco, sinal de medo do real ou de procura por cripto. Prêmio negativo: gente vendendo dólar digital para voltar ao real. Indicador próprio do EB."},
      {id:"ssr", nivel:2, fonte:"bv", fonteTxt:"Bitview (valor de mercado do bitcoin), Tether e Circle (stablecoins); cálculo do EB", nome:"SSR: o poder de compra das stablecoins", fmt:dois,
       linhas:function(d){ return [{nome:"SSR", cor:C.ouro, v:bv(d,"ssr")}]; },
       texto:"Valor de mercado do bitcoin dividido pelo total de stablecoins em dólar. Quanto mais baixo, mais poder de compra as stablecoins têm contra o bitcoin: muita pólvora seca. SSR subindo rápido: o bitcoin subiu mais do que o caixa disponível para sustentar a alta. A série começa em 15/12/2026, quando o EB trocou de fonte; para o histórico longo, veja o gráfico \"Oscilador do SSR\"."}
    ]},
    {nome:"Brasil", itens:[
      {id:"premio", nivel:2, fonte:"br", nome:"Prêmio Brasil", fmt:sinal, destaque:1,
       linhas:function(d){ return [{nome:"Prêmio do dia", cor:C.cinza, v:col(d,1), fina:true}, {nome:"Mediana de 30 dias", cor:C.ouro, v:col(d,2)}]; },
       texto:"Preço do bitcoin no Mercado Bitcoin contra o preço global (Bitview, estimado pela blockchain) convertido pela PTAX do dia. A faixa sombreada é a faixa normal: onde a mediana de 30 dias ficou em 80% dos dias. Acima dela, procura brasileira mais forte que o normal; abaixo, mais fraca. Indicador próprio do EB. No grátis, os últimos 45 dias; no EB Pro, desde 2020."},
      {id:"btc-cdi", nivel:2, fonte:"mensal", semCorte:true, nome:"Bitcoin × CDI, IPCA e dólar", log:true, fmt:b100, destaque:0,
       linhas:function(d){ return [{nome:"Bitcoin em reais", cor:C.ouro, v:col(d,1)}, {nome:"CDI", cor:C.verde, v:col(d,2)}, {nome:"Dólar", cor:C.azul, v:col(d,3)}, {nome:"IPCA", cor:C.verm, v:col(d,4)}]; },
       texto:"Quanto R$ 100 aplicados em agosto de 2015 teriam virado em cada opção, mês a mês: bitcoin em reais, CDI, dólar e a inflação (IPCA) como régua. Escala log: a mesma distância vertical é a mesma variação em %."},
      {id:"btc-brl", fonte:"mensal", nome:"Bitcoin em reais", log:true, fmt:brl,
       linhas:function(d){ return [{nome:"Bitcoin em reais (fim do mês)", cor:C.ouro, v:col(d,5)}]; },
       texto:"Preço do bitcoin em reais no fim de cada mês: fechamento do Bitview vezes o dólar de venda do fim do mês."},
      {id:"fundos-fluxo", nivel:2, fonte:"fundos", nome:"Fundos brasileiros: entrada por semana", fmt:reais, barras:true,
       linhas:function(d){ return [{nome:"Entrada líquida da semana", cor:C.verde, v:col(d,1)}]; },
       texto:"Aplicações menos resgates, por semana, somando os fundos de bitcoin abertos ao público no Brasil (Hashdex, Itaú, BTG, Bradesco, BB e outros). Fundos de cotas e fundos-mestre ficam de fora para o mesmo dinheiro não ser contado duas vezes."},
      {id:"fundos-pl", nivel:2, fonte:"fundos", nome:"Fundos brasileiros: patrimônio", fmt:reais, destaque:0,
       linhas:function(d){ return [{nome:"Patrimônio", cor:C.ouro, v:col(d,2)}]; },
       texto:"Quanto os fundos de bitcoin brasileiros guardam somados, no fim de cada semana."},
      {id:"fundos-ranking", fonte:"ranking", pro:true, nome:"Fundos brasileiros: fundo a fundo", tabela:true,
       texto:"Cada fundo de bitcoin aberto ao público no Brasil: patrimônio, participação no total, cotistas e quanto entrou ou saiu em 30 e em 90 dias. Mostra quem está captando e quem está perdendo dinheiro. Fundos de cotas e fundos-mestre ficam de fora para o mesmo dinheiro não ser contado duas vezes. Fonte: CVM, Informe Diário."},
      {id:"fundos-pl-fundo", fonte:"fundos2", pro:true, nome:"Fundos brasileiros: patrimônio por fundo", fmt:reais, destaque:0,
       linhas:function(d){ return estado.nomesFundos.map(function(n, k){ return {nome:n, cor:CORES_F[k % CORES_F.length], v:col(d, k + 1)}; }); },
       texto:"O patrimônio de cada fundo de bitcoin brasileiro, dia a dia. Mostra quem cresce mais rápido e para onde o dinheiro está indo."},
      {id:"queda-reais", fonte:"reais", nome:"Bitcoin em reais: máxima e queda", log:true, fmt:brl, destaque:0,
       linhas:function(d){ return [{nome:"Bitcoin em reais", cor:C.ouro, v:col(d,1)}, {nome:"Máxima em reais até o dia", cor:C.cinza, v:col(d,2), fina:true}]; },
       texto:"O preço do bitcoin em reais todo dia (Bitview × PTAX do Banco Central) e a maior marca em reais até cada data. Por causa do dólar, a máxima em reais muitas vezes vem antes ou depois da máxima em dólar."},
      {id:"juro-real-br", fonte:"mx:juro_real+ipca_esp", nome:"Juro real brasileiro", fmt:pctaa, destaque:0,
       linhas:function(d){ return [{nome:"Juro real (Selic ÷ IPCA esperado)", cor:C.ouro, v:col(d,1)}, {nome:"IPCA esperado em 12 meses (Focus)", cor:C.verm, v:col(d,2), fina:true}]; },
       texto:"A Selic descontada da inflação que o mercado espera para os próximos 12 meses (pesquisa Focus do Banco Central). Juro real alto deixa o CDI muito competitivo e costuma frear o apetite do brasileiro por risco. Na página Brasil e na inicial o juro real desconta o IPCA já ocorrido nos últimos 12 meses, por isso o número é outro."}
    ]},
    {nome:"Macro", itens:[
      {id:"juros-br", fonte:"mx:selic+ipca12", nome:"Selic e inflação (IPCA 12 meses)", fmt:pctaa, destaque:0,
       linhas:function(d){ return [{nome:"Selic (meta)", cor:C.ouro, v:col(d,1)}, {nome:"IPCA em 12 meses", cor:C.verm, v:col(d,2)}]; },
       texto:"O juro básico do Brasil e a inflação acumulada em 12 meses. A diferença é o juro real: quanto mais alto, mais o CDI concorre com ativos de risco como o bitcoin."},
      {id:"dolar", fonte:"mx:dolar", nome:"Dólar", fmt:function(v){ return v == null ? "sem dado" : "R$ " + num(v, 2); },
       linhas:function(d){ return [{nome:"Dólar (PTAX de venda)", cor:C.verde, v:col(d,1)}]; },
       texto:"Reais por dólar, pela PTAX de venda do Banco Central. O bitcoin em reais sobe com o dólar: parte do ganho de quem compra no Brasil vem do câmbio."},
      {id:"juros-eua", fonte:"mx:fed+us10y", nome:"Juro do Fed e Treasury de 10 anos", fmt:pctaa, destaque:0,
       linhas:function(d){ return [{nome:"Juro do Fed", cor:C.ouro, v:col(d,1)}, {nome:"Treasury de 10 anos", cor:C.azul, v:col(d,2)}]; },
       texto:"O juro que o banco central dos EUA cobra e o retorno do título de 10 anos do governo americano. Juro em queda costuma ajudar ativos de risco; em alta, atrapalhar."},
      {id:"m2", fonte:"mx:m2", nome:"M2 dos EUA", fmt:tri2, log:true,
       linhas:function(d){ return [{nome:"M2", cor:C.verde, v:col(d,1).map(function(v){ return v == null ? null : v / 1000; })}]; },
       texto:"Quantidade de dinheiro na economia americana (moeda, depósitos e aplicações de curto prazo), em trilhões de dólares. Ciclos de expansão do M2 costumam acompanhar altas do bitcoin."},
      {id:"balanco", fonte:"mx:balanco", nome:"Balanço do Fed", fmt:tri2,
       linhas:function(d){ return [{nome:"Ativos do Fed", cor:C.azul, v:col(d,1).map(function(v){ return v == null ? null : v / 1e6; })}]; },
       texto:"Tamanho do balanço do banco central dos EUA, em trilhões de dólares. Balanço crescendo (impressão de dinheiro) injeta liquidez; encolhendo, retira."},
      {id:"dxy", fonte:"mx:dxy", nome:"Força do dólar no mundo", fmt:dois, destaque:0,
       linhas:function(d){ return [{nome:"Índice amplo do dólar (Fed)", cor:C.verde, v:col(d,1)}]; },
       texto:"O dólar contra as moedas dos principais parceiros comerciais dos EUA, no índice do Federal Reserve. Dólar forte aperta a liquidez global e costuma pesar sobre o bitcoin; dólar fraco ajuda."},
      {id:"juro-real-eua", fonte:"mx:juro_real_eua+infl_esp_eua", nome:"Juro real e inflação esperada nos EUA", fmt:pctaa, destaque:0,
       linhas:function(d){ return [{nome:"Juro real de 10 anos (TIPS)", cor:C.ouro, v:col(d,1)}, {nome:"Inflação esperada em 10 anos", cor:C.verm, v:col(d,2)}]; },
       texto:"O retorno do título americano protegido da inflação e a inflação que o mercado embute nos títulos de 10 anos. Juro real subindo é o pior cenário para ativos sem renda, como ouro e bitcoin."},
      {id:"liquidez", fonte:"mx:liquidez", nome:"Liquidez líquida do Fed", fmt:tri2, destaque:0,
       linhas:function(d){ return [{nome:"Balanço − conta do Tesouro − reverse repo", cor:C.azul, v:col(d,1)}]; },
       texto:"O balanço do Fed menos o dinheiro parado na conta do Tesouro e no reverse repo: a parte da liquidez que de fato circula. É uma das medidas que mais acompanharam o bitcoin desde 2020. Cálculo do EB sobre o FRED."}
    ]}
  ];
  /* ===== Métricas lidas direto do Bitview (bitview.space/api, CC BY 4.0), sem passar pelo banco do EB =====
     bvd: [[série ou lista de séries para somar, nome da linha, cor, linha fina, multiplicador, série que divide], ...]
     Os dados vêm na hora em que o gráfico abre (EBCAT.quando), em lotes que respeitam o limite de peso da API. */
  function BVM(o){
    o.fonte = "bvd";
    o.linhas = function(d){
      return o.bvd.map(function(s, j){ var k = s[4] || 1; return {nome:s[1], cor:s[2], fina:!!s[3], v:col(d, j + 1).map(function(v){ return v == null || !isFinite(v) ? null : v * k; })}; });
    };
    return o;
  }
  var MAIS = [
    BVM({id:"maxima", nome:"Máxima histórica", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["price_ath","Máxima histórica",C.ouro]], texto:"O preço de fechamento de cada dia e a maior marca já alcançada até aquela data. A distância entre as duas linhas mostra quanto falta para um novo recorde."}),
    BVM({id:"dias-maxima", nome:"Dias desde a máxima histórica", fmt:dias, bvd:[["days_since_price_ath","Dias desde o último recorde",C.ouro]], texto:"Quantos dias se passaram desde o último recorde de preço. Nos mercados de baixa passados, essa contagem chegou a passar de 1.000 dias."}),
    BVM({id:"retornos", nome:"Retorno em 1, 3 e 12 meses", fmt:sinal, zero:true, bvd:[["price_return_1m","1 mês",C.branco,1], ["price_return_3m","3 meses",C.azul], ["price_return_1y","12 meses",C.ouro]], texto:"Quanto o preço mudou nos últimos 1, 3 e 12 meses, dia a dia. Ajuda a ver se o movimento está ganhando ou perdendo força."}),
    BVM({id:"retornos-longos", nome:"Retorno em 2 e 4 anos", fmt:sinal, zero:true, bvd:[["price_return_2y","2 anos",C.azul], ["price_return_4y","4 anos",C.ouro]], texto:"O retorno acumulado em janelas de 2 e 4 anos. A janela de 4 anos cobre um ciclo inteiro entre halvings: é o retorno de quem atravessou a alta e a baixa."}),
    BVM({id:"faixa-ano", nome:"Faixa de preço de 12 meses", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["price_max_1y","Máxima de 12 meses",C.verde], ["price_min_1y","Mínima de 12 meses",C.verm]], texto:"O preço entre a máxima e a mínima dos últimos 12 meses. Mostra em que ponto da faixa do último ano o mercado está."}),
    BVM({id:"leis-potencia", nivel:2, nome:"Leis de potência e pisos", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["burger_power_law","Lei de potência (Burger)",C.ouro], ["burger_power_law_floor","Piso de Burger",C.verde], ["mooij_power_law_floor","Piso de Mooij",C.azul], ["sminston_power_law_floor","Piso de Sminston",C.roxo], ["rainbow_lowest_band","Faixa mais baixa do arco-íris",C.verm]], texto:"Modelos públicos que ligam o preço ao tempo desde a criação do bitcoin, em escala log. As linhas de piso foram ajustadas aos fundos dos ciclos passados. Cálculo do Bitview."}),
    BVM({id:"s2f-preco", nome:"Modelo stock-to-flow", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["stock_to_flow_price","Preço do modelo stock-to-flow",C.ouro]], texto:"O preço previsto pelo modelo stock-to-flow (PlanB, 2019), que liga o preço à escassez: o estoque dividido pela produção do ano. Desde 2021 o preço ficou muito abaixo do modelo; fica aqui como referência histórica."}),
    BVM({id:"medias-moveis", nome:"Médias móveis de 50 e 200 dias e de 1 ano", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["price_sma_50d","Média de 50 dias",C.azul], ["price_sma_200d","Média de 200 dias",C.ouro], ["price_sma_1y","Média de 1 ano",C.verde]], texto:"As médias móveis mais usadas. Preço acima da média de 200 dias é a definição clássica de tendência de alta."}),
    BVM({id:"valor-mercado", nome:"Valor de mercado e capitalização realizada", fmt:usdg, log:true, bvd:[["market_cap","Valor de mercado",C.ouro], ["realized_cap","Capitalização realizada",C.azul]], texto:"O valor de todo o bitcoin ao preço do dia e quanto ele custou de fato, cada moeda pelo preço em que se moveu pela última vez. A razão entre os dois é o MVRV."}),
    BVM({id:"end-envio", diaFechado:true, nome:"Endereços enviando e recebendo", fmt:qtd, bvd:[["sending_address_count","Enviando",C.verm], ["receiving_address_count","Recebendo",C.verde]], texto:"Quantos endereços mandaram e quantos receberam bitcoin em cada dia."}),
    BVM({id:"end-reativados", nivel:2, nome:"Endereços reativados", fmt:qtd, bvd:[["reactivated_address_count_avg_24h","Endereços reativados por bloco (média de 24 horas)",C.ouro]], texto:"Endereços que estavam vazios e voltaram a receber bitcoin. Mostram gente antiga voltando a usar a rede."}),
    BVM({id:"end-total", nome:"Endereços já usados, com saldo e vazios", fmt:qtd, log:true, bvd:[["total_address_count","Todos os já usados",C.azul], ["funded_address_count","Com saldo",C.ouro], ["empty_address_count","Vazios",C.cinza,1]], texto:"Todos os endereços que já apareceram na blockchain, divididos entre os que ainda têm saldo e os que ficaram vazios. Endereço não é pessoa: uma corretora guarda o dinheiro de milhões em poucos."}),
    BVM({id:"end-faixas", nivel:2, nome:"Endereços por faixa de saldo", fmt:qtd, log:true, bvd:[["balance_1_to_10_btc_address_count","1 a 10 BTC",C.verde], ["balance_10_to_100_btc_address_count","10 a 100 BTC",C.azul], ["balance_100_to_1k_btc_address_count","100 a 1.000 BTC",C.ouro], ["balance_1k_to_10k_btc_address_count","1.000 a 10.000 BTC",C.verm], [["balance_10k_to_100k_btc_address_count", "balance_over_100k_btc_address_count"],"10.000 BTC ou mais",C.roxo]], texto:"Quantos endereços existem em cada faixa de saldo, de 1 BTC às maiores baleias. Os endereços gigantes costumam ser de corretoras e custodiantes, não de pessoas."}),
    BVM({id:"end-saldo-medio", nome:"Saldo médio por endereço", fmt:btcq, bvd:[["address_balance_avg","Saldo médio",C.ouro]], texto:"O bitcoin em circulação dividido pelos endereços com saldo. Cai quando o bitcoin se espalha por mais endereços."}),
    BVM({id:"cap-realizada", nome:"Capitalização realizada", fmt:usdg, log:true, bvd:[["realized_cap","Capitalização realizada",C.ouro]], texto:"Quanto o bitcoin em circulação custou de fato: cada moeda pelo preço em que se moveu pela última vez. Sobe quando entra dinheiro novo na rede."}),
    BVM({id:"realizado-mediano", nome:"Preço realizado médio e mediano", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["realized_price","Preço realizado (média)",C.ouro], ["median_realized_price","Preço realizado mediano",C.azul]], texto:"A média e a mediana do preço em que cada bitcoin se moveu pela última vez. A mediana divide a oferta ao meio: metade das moedas custou menos que ela."}),
    BVM({id:"preco-investido", nivel:2, nome:"Custo médio ponderado pelo dinheiro", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["realized_price","Preço realizado",C.ouro], ["capitalized_price","Custo ponderado pelo dinheiro",C.verde]], texto:"O preço realizado dá o mesmo peso a cada moeda; o custo ponderado pelo dinheiro dá mais peso às moedas que custaram mais dólares. Quando ele fica acima do preço realizado, as compras caras pesam mais na conta de quem segura."}),
    BVM({id:"mvrv-6m", nivel:2, nome:"MVRV das moedas jovens e antigas", fmt:dois, log:true, bvd:[["age_under_6m_mvrv","Menos de 6 meses",C.verm], ["age_over_6m_mvrv","6 meses ou mais",C.verde]], texto:"O MVRV separado entre as moedas que se moveram nos últimos 6 meses e as paradas há mais tempo. As jovens reagem rápido ao preço; as antigas mostram o lucro de quem segura."}),
    BVM({id:"precos-modelo", pro:true, nome:"Preço equilibrado, transferido e terminal", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["terminal_price","Preço terminal",C.verm], ["transferred_price","Preço transferido",C.ouro], ["balanced_price","Preço equilibrado",C.verde]], texto:"Modelos clássicos de preço feitos a partir dos dias-moeda destruídos. Na leitura usual, o preço equilibrado marca a região de fundo e o terminal, a de topo."}),
    BVM({id:"percentis-custo", pro:true, nome:"Percentis do custo da oferta", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["cost_basis_by_coin_p10","10% das moedas custaram menos que",C.verde], ["cost_basis_by_coin_median","Metade das moedas custou menos que",C.ouro], ["cost_basis_by_coin_p90","90% das moedas custaram menos que",C.verm]], texto:"Em que preços as moedas se moveram pela última vez. Abaixo da linha de 10% está a parte mais barata da oferta; acima da de 90%, a mais cara. Preço perto da linha de 90% quer dizer quase todo mundo no lucro."}),
    BVM({id:"densidade", pro:true, nome:"Oferta perto do preço", fmt:pct, min:0, bvd:[["supply_density","Oferta que custou até 5% acima ou abaixo do preço",C.ouro]], texto:"A parte da oferta que se moveu pela última vez a até 5% do preço de hoje. Quando é alta, muita gente está perto do zero a zero e o preço tende a encontrar suporte ou resistência ali."}),
    BVM({id:"oferta-lucro-btc", pro:true, nome:"Bitcoin no lucro e no prejuízo", fmt:mibtc, bvd:[["supply_in_profit","No lucro",C.verde,0,1e-06], ["supply_in_loss","No prejuízo",C.verm,0,1e-06]], texto:"Quantos bitcoins estão no lucro e no prejuízo, comparando o preço de hoje com o preço em que cada moeda se moveu pela última vez."}),
    BVM({id:"capital-lucro", nivel:2, nome:"Capital investido no lucro", fmt:pct, min:0, max:100, bvd:[["capital_in_profit_share","Capital no lucro",C.verde]], texto:"A parte do dinheiro investido, pelo preço de compra, que está no lucro. Difere da oferta em lucro porque pesa cada moeda pelo que ela custou."}),
    BVM({id:"faixas-lucro", pro:true, nome:"Oferta por faixa de lucro e prejuízo", fmt:pct, pilha:true, bvd:[[["loss_50_to_60_percent_supply_share", "loss_60_to_70_percent_supply_share", "loss_70_to_80_percent_supply_share", "loss_80_to_90_percent_supply_share", "loss_90_to_100_percent_supply_share"],"Prejuízo acima de 50%",C.verm], [["loss_0_to_10_percent_supply_share", "loss_10_to_20_percent_supply_share", "loss_20_to_30_percent_supply_share", "loss_30_to_40_percent_supply_share", "loss_40_to_50_percent_supply_share"],"Prejuízo de até 50%","#f97316"], [["profit_0_to_10_percent_supply_share", "profit_10_to_20_percent_supply_share", "profit_20_to_30_percent_supply_share", "profit_30_to_40_percent_supply_share", "profit_40_to_50_percent_supply_share", "profit_50_to_60_percent_supply_share", "profit_60_to_70_percent_supply_share", "profit_70_to_80_percent_supply_share", "profit_80_to_90_percent_supply_share", "profit_90_to_100_percent_supply_share"],"Lucro de até 100%",C.ouro], [["profit_100_to_200_percent_supply_share", "profit_200_to_300_percent_supply_share"],"Lucro de 100% a 300%",C.verde], [["profit_300_to_500_percent_supply_share", "profit_500_to_1000_percent_supply_share", "profit_over_1000_percent_supply_share"],"Lucro acima de 300%",C.azul]], texto:"Toda a oferta dividida pelo lucro ou prejuízo de cada moeda, de quem perde mais da metade a quem já multiplicou o dinheiro por 4 ou mais."}),
    BVM({id:"lucro-nao-realizado", nome:"Lucro e prejuízo não realizados", fmt:usdg, bvd:[["unrealized_profit","Lucro no papel",C.verde], ["unrealized_loss","Prejuízo no papel",C.verm]], texto:"O ganho e a perda no papel de quem segura bitcoin, em dólares, pelo preço em que cada moeda se moveu pela última vez."}),
    BVM({id:"volume-lucro", nivel:2, nome:"Bitcoin gasto no lucro e no prejuízo", fmt:btcm, bvd:[["transfer_volume_in_profit_sum_24h","Gasto no lucro",C.verde], ["transfer_volume_in_loss_sum_24h","Gasto no prejuízo",C.verm]], texto:"Quantos bitcoins foram gastos por dia acima e abaixo do preço de compra. Gasto no prejuízo em alta mostra gente desistindo."}),
    BVM({id:"resultado-coortes", pro:true, nome:"Resultado realizado do longo e do curto prazo", fmt:usdg, zero:true, bvd:[["lth_net_realized_pnl_sum_24h","Longo prazo",C.verde], ["sth_net_realized_pnl_sum_24h","Curto prazo",C.verm]], texto:"O lucro menos o prejuízo realizados por dia por quem segura há 150 dias ou mais (longo prazo) e há menos de 150 dias (curto prazo)."}),
    BVM({id:"razao-coortes", pro:true, nome:"Razão lucro/prejuízo do longo e do curto prazo", fmt:dois, log:true, bvd:[["lth_realized_profit_to_loss_1w","Longo prazo",C.verde], ["sth_realized_profit_to_loss_1w","Curto prazo",C.verm]], texto:"Quantos dólares de lucro cada grupo realizou para cada dólar de prejuízo, na média de 1 semana. Abaixo de 1, o prejuízo domina."}),
    BVM({id:"risco-coortes", pro:true, nome:"Risco de venda do longo e do curto prazo", fmt:pct2, bvd:[["lth_sell_side_risk_ratio_1w","Longo prazo",C.verde,0,100], ["sth_sell_side_risk_ratio_1w","Curto prazo",C.verm,0,100]], texto:"O lucro e o prejuízo realizados por cada grupo, somados, como parte da capitalização realizada (média de 1 semana). Valores altos mostram gente vendendo longe do preço de compra."}),
    BVM({id:"volume-coortes", nivel:2, nome:"Bitcoin gasto pelo longo e pelo curto prazo", fmt:btcm, log:true, bvd:[["lth_transfer_volume_sum_24h","Longo prazo",C.verde], ["sth_transfer_volume_sum_24h","Curto prazo",C.verm]], texto:"Quantos bitcoins cada grupo gastou por dia. Gasto alto de quem segura há muito tempo costuma aparecer perto dos topos."}),
    BVM({id:"cdd-coortes", nivel:2, nome:"Dias-moeda destruídos por grupo", fmt:qtd, log:true, bvd:[["lth_coindays_destroyed_sum_24h","Longo prazo",C.verde], ["sth_coindays_destroyed_sum_24h","Curto prazo",C.verm]], texto:"Os dias-moeda destruídos por dia em cada grupo: uma moeda parada há muito tempo pesa mais quando se move."}),
    BVM({id:"dormencia-coortes", nivel:2, nome:"Dormência do longo e do curto prazo", fmt:dias, log:true, bvd:[["lth_dormancy_24h","Longo prazo",C.verde], ["sth_dormancy_24h","Curto prazo",C.verm]], texto:"Quanto tempo, em média, as moedas gastas por cada grupo tinham ficado paradas."}),
    BVM({id:"oferta-jovem-antiga", nivel:2, nome:"Oferta jovem e antiga (6 meses)", fmt:mibtc, bvd:[["age_under_6m_supply","Menos de 6 meses",C.verm,0,1e-06], ["age_over_6m_supply","6 meses ou mais",C.verde,0,1e-06]], texto:"A oferta dividida entre moedas que se moveram nos últimos 6 meses e as paradas há mais tempo. A parte jovem cresce nas altas, quando quem segura há tempo vende para quem chega."}),
    BVM({id:"aviv", nivel:2, nome:"AVIV (MVRV dos ativos)", fmt:dois, log:true, bvd:[["aviv","AVIV",C.ouro]], texto:"O preço dividido pela média real do mercado: um MVRV que deixa de fora as moedas paradas há anos. Fica acima de 1 nas altas e abaixo nas baixas profundas."}),
    BVM({id:"exaustao", nivel:2, nome:"Exaustão do vendedor", fmt:quatro, min:0, bvd:[["seller_exhaustion","Constante de exaustão do vendedor",C.ouro]], texto:"A parte da oferta no lucro vezes a volatilidade de 30 dias. Valores muito baixos marcaram capitulações: pouca gente no lucro e preço parado."}),
    BVM({id:"risco-venda", nivel:2, nome:"Risco de venda", fmt:pct2, log:true, bvd:[["sell_side_risk_ratio_1w","Risco de venda (média de 1 semana)",C.ouro,0,100]], texto:"O lucro e o prejuízo realizados, somados, como parte da capitalização realizada. Baixo quer dizer que o mercado gasta perto do preço de compra, o que costuma anteceder movimentos fortes."}),
    BVM({id:"velocidade", nome:"Velocidade", fmt:dois, bvd:[["velocity_btc","Velocidade",C.azul]], texto:"Quantas vezes a oferta inteira trocou de mãos no último ano. Queda na velocidade mostra o bitcoin sendo guardado."}),
    BVM({id:"s2f", nome:"Estoque sobre produção (stock-to-flow)", fmt:dois, log:true, bvd:[["stock_to_flow","Estoque sobre produção",C.ouro]], texto:"O bitcoin já minerado dividido pelo minerado no último ano. Dobra a cada halving: é a medida de escassez usada pelo modelo stock-to-flow."}),
    BVM({id:"circulante", nome:"Oferta em circulação", fmt:mibtc, bvd:[["circulating_supply","Bitcoin minerado",C.ouro,0,1e-06]], texto:"Quantos bitcoins já foram minerados, em milhões, rumo ao limite de 21 milhões."}),
    BVM({id:"inflacao-btc", nome:"Inflação do bitcoin", fmt:pctaa, log:true, bvd:[["inflation_rate","Inflação anual",C.ouro]], texto:"Quanto a oferta cresce em um ano com a mineração. Cai pela metade a cada halving e hoje está abaixo do crescimento da oferta de ouro."}),
    BVM({id:"queimado", nome:"Bitcoin provadamente perdido", fmt:btcq, bvd:[["burned_cumulative","Bitcoin que nunca poderá ser gasto",C.verm]], texto:"Bitcoin enviado para saídas que ninguém consegue gastar, como o prêmio do bloco gênese e as saídas de dados (OP_RETURN) com valor."}),
    BVM({id:"patoshi", nivel:2, nome:"Moedas do padrão Patoshi (Satoshi)", fmt:mibtc, bvd:[["patoshi_supply","Bitcoin do padrão Patoshi parado",C.ouro,0,1e-06]], texto:"Estimativa dos bitcoins minerados por Satoshi Nakamoto em 2009 e 2010 (o padrão Patoshi) que seguem parados. Qualquer movimento aqui seria notícia no mundo todo."}),
    BVM({id:"quantica", nivel:2, nome:"Oferta exposta à computação quântica", fmt:pct, min:0, bvd:[["exposed_address_supply_share","Oferta com a chave pública exposta",C.verm]], texto:"A parte da oferta em endereços cuja chave pública já aparece na blockchain. Essa parte ficaria exposta a um computador quântico capaz de quebrar a criptografia de hoje."}),
    BVM({id:"pagamentos", nome:"Pagamentos por dia", fmt:qtd, bvd:[["payment_count_sum_24h","Pagamentos por dia",C.ouro]], texto:"Pagamentos estimados a partir das saídas das transações, por dia. Mede o uso melhor que o número de transações, porque uma transação pode pagar várias pessoas."}),
    BVM({id:"volume-transf", nome:"Volume transferido na rede", fmt:usdg, log:true, bvd:[["transfer_volume_sum_24h_usd","Volume transferido por dia",C.ouro]], texto:"O valor em dólares de todo o bitcoin que se moveu na rede por dia, sem descontar o troco que volta para a própria carteira."}),
    BVM({id:"tx-vbytes", nome:"Espaço usado pelas transações", fmt:mivb, bvd:[["tx_vsize_sum_24h","Espaço por dia",C.azul,0,1e-06]], texto:"O espaço total, em milhões de bytes virtuais, que as transações ocuparam nos blocos de cada dia."}),
    BVM({id:"taxas-total", nome:"Taxas pagas por dia", fmt:usdg, log:true, bvd:[["fees_sum_24h_usd","Taxas por dia",C.ouro]], texto:"Quanto os usuários pagaram de taxa aos mineradores por dia, em dólares."}),
    BVM({id:"taxa-media", nome:"Taxa média por transação", fmt:usd2, log:true, bvd:[["fees_sum_24h_usd","Taxa média",C.ouro,0,1,"tx_count_sum_24h"]], texto:"O valor médio, em dólares, da taxa de cada transação: o total de taxas de 24 horas dividido pelo número de transações."}),
    BVM({id:"inscricoes", nome:"Transações com inscrições", fmt:qtd, bvd:[["inscription_tx_count_sum_24h","Transações com inscrição por dia",C.ouro]], texto:"Transações que carregam inscrições Ordinals (imagens, textos e tokens gravados na blockchain), por dia."}),
    BVM({id:"inscricoes-parte", nome:"Parte das transações com inscrições", fmt:pct, min:0, bvd:[["inscription_tx_share_24h","Parte das transações do dia",C.ouro]], texto:"A parte das transações do dia que carrega inscrições Ordinals."}),
    BVM({id:"runes", nome:"Operações de Runes", fmt:qtd, bvd:[["op_return_runes_output_count_sum_24h","Saídas de Runes por dia",C.ouro]], texto:"Operações do protocolo Runes, de tokens no bitcoin, por dia. O protocolo começou no halving de 2024."}),
    BVM({id:"hash-value", nome:"Ganho por hashrate em satoshis", fmt:sats, log:true, bvd:[["hash_value","Satoshis por PH/s ao dia",C.ouro]], texto:"O que cada petahash por segundo rende ao minerador em um dia, em satoshis: o hash price medido em bitcoin."}),
    BVM({id:"hashrate-queda", nome:"Hashrate abaixo do recorde", fmt:pct, bvd:[["hashrate_drawdown","Distância do recorde",C.verm]], texto:"Quanto o hashrate está abaixo do seu recorde. Quedas grandes mostram mineradores desligando máquinas."}),
    BVM({id:"blocos-dia", nome:"Blocos por dia", fmt:inteiro, bvd:[["block_count_sum_24h","Blocos por dia",C.ouro]], texto:"Quantos blocos foram minerados no dia. O alvo é 144, um a cada 10 minutos; acima disso, o hashrate está crescendo mais rápido que o ajuste de dificuldade."}),
    BVM({id:"intervalo", nome:"Tempo entre blocos", fmt:minutos, bvd:[["block_interval_avg_24h","Intervalo médio no dia",C.ouro,0,0.016666667]], texto:"O tempo médio entre um bloco e o seguinte no dia, em minutos. O alvo da rede é 10 minutos."}),
    BVM({id:"tamanho-bloco", nome:"Tamanho médio do bloco", fmt:mb, bvd:[["block_size_avg_24h","Tamanho médio",C.azul,0,1e-06]], texto:"O tamanho médio dos blocos do dia, em megabytes, contando os dados de testemunha (SegWit)."}),
    BVM({id:"concentracao", nivel:2, diaFechado:true, nome:"Blocos dos 3 maiores pools", fmt:pct, min:0, max:100, bvd:[["top_3_pools_block_count","3 maiores pools do dia",C.verm,0,100,"block_count"]], texto:"A parte dos blocos do dia minerada pelos 3 maiores pools. Concentração alta é um risco para a neutralidade da rede."}),
    BVM({id:"utxos", nome:"UTXOs existentes", fmt:mi, bvd:[["utxo_count","UTXOs (milhões)",C.ouro,0,1e-06]], texto:"Quantas saídas não gastas, as “moedas” da blockchain, existem. Cresce com mais usuários e com o uso da rede para inscrições."}),
    BVM({id:"utxos-gastos", nome:"UTXOs gastos por dia", fmt:qtd, bvd:[["spent_utxo_count_sum_24h","UTXOs gastos por dia",C.verm]], texto:"Quantas saídas não gastas foram consumidas por transações em cada dia."}),
    BVM({id:"gini", nivel:2, nome:"Concentração dos UTXOs (Gini)", fmt:quatro, bvd:[["utxo_amount_gini","Gini dos valores dos UTXOs",C.ouro]], texto:"O coeficiente de Gini dos valores dos UTXOs: 0 se todas as saídas valessem o mesmo, perto de 1 se poucas concentrassem tudo. Mede saídas, não pessoas."}),
    BVM({id:"precos-cointime", pro:true, nome:"Preços do Cointime", fmt:usd, log:true, bvd:[["price_close","Preço",C.branco,1], ["true_market_mean","Média real do mercado",C.ouro], ["active_price","Preço ativo",C.verde], ["vaulted_price","Preço guardado",C.azul], ["cointime_price","Preço cointime",C.roxo]], texto:"Os preços de referência da economia Cointime (ARK e Glassnode, 2023), que separam as moedas ativas das guardadas pelo tempo parado. O preço ativo e a média real do mercado acompanharam suportes e resistências nos ciclos recentes."}),
    BVM({id:"mvrv-cointime", pro:true, nome:"MVRV ativo, guardado e cointime", fmt:dois, log:true, bvd:[["active_mvrv","MVRV ativo",C.verde], ["vaulted_mvrv","MVRV guardado",C.azul], ["cointime_mvrv","MVRV cointime",C.roxo]], texto:"O preço dividido por cada preço de referência do Cointime. Mostra o lucro no papel de quem está ativo e de quem só guarda."}),
    BVM({id:"oferta-ativa", nivel:2, nome:"Oferta ativa e guardada", fmt:mibtc, bvd:[["active_supply","Oferta ativa",C.verm,0,1e-06], ["vaulted_supply","Oferta guardada",C.verde,0,1e-06]], texto:"A oferta dividida pela vivacidade: a parte ativa, que circula, e a parte guardada, que fica parada."}),
    BVM({id:"investidor-produtor", nivel:2, nome:"Peso dos investidores e dos mineradores", fmt:pct, min:0, max:100, bvd:[["investorness","Investidores",C.ouro], ["producerness","Mineradores",C.azul]], texto:"Que parte da capitalização realizada vem dos investidores e que parte vem do que os mineradores receberam. Com o tempo, os investidores dominam."}),
    BVM({id:"inflacao-cointime", nivel:2, nome:"Inflação ajustada pela vivacidade", fmt:pctaa, log:true, bvd:[["cointime_adjusted_inflation_rate","Inflação ajustada",C.ouro], ["inflation_rate","Inflação nominal",C.cinza,1]], texto:"A inflação do bitcoin corrigida pela parte da oferta que circula: quanto da emissão nova pesa sobre as moedas ativas."}),
    BVM({id:"caps-cointime", pro:true, nome:"Capitalizações do Cointime", fmt:usdg, log:true, bvd:[["investor_cap","Capitalização dos investidores",C.ouro], ["thermo_cap","Pago aos mineradores (thermocap)",C.azul], ["realized_cap","Capitalização realizada",C.verde]], texto:"A capitalização realizada dividida entre o que os investidores puseram e o que os mineradores receberam em moedas novas."}),
    /* Macro e mercado tradicional (FRED, dado público do governo dos EUA e do BCE), arquivo painel/macro.json */
    {id:"inflacao-eua", fonte:"mx:cpi+nucleo_cpi", nome:"Inflação nos EUA (CPI e núcleo)", fmt:pctaa, destaque:1,
     linhas:function(d){ return [{nome:"CPI em 12 meses", cor:C.verm, v:col(d,1)}, {nome:"Núcleo do CPI em 12 meses (sem alimentos e energia)", cor:C.ouro, v:col(d,2)}]; },
     texto:"A inflação ao consumidor nos EUA em 12 meses, cheia e sem alimentos e energia (núcleo). Inflação teimosa segura o Fed com juro alto, o que costuma pesar sobre os ativos de risco."},
    {id:"pib-eua", fonte:"mx:pib_eua", nome:"Crescimento do PIB dos EUA", fmt:pctaa, barras:true, zero:true,
     linhas:function(d){ return [{nome:"PIB real, variação anualizada do trimestre", cor:C.verde, v:col(d,1)}]; },
     texto:"O crescimento real da economia americana em cada trimestre, em taxa anualizada (BEA). Dois trimestres negativos seguidos são a definição popular de recessão."},
    {id:"divida-eua", fonte:"mx:divida_pib", nome:"Dívida dos EUA sobre o PIB", fmt:pct,
     linhas:function(d){ return [{nome:"Dívida federal sobre o PIB", cor:C.verm, v:col(d,1)}]; },
     texto:"A dívida do governo federal americano em proporção do PIB. Dívida crescendo é um dos argumentos para ativos escassos como ouro e bitcoin."},
    {id:"bce", fonte:"mx:bce_balanco", nome:"Balanço do Banco Central Europeu", fmt:eur,
     linhas:function(d){ return [{nome:"Ativos do BCE", cor:C.azul, v:col(d,1).map(function(v){ return v == null ? null : v / 1e6; })}]; },
     texto:"O tamanho do balanço do BCE, em trilhões de euros. Junto com o do Fed, mostra se os grandes bancos centrais estão pondo ou tirando dinheiro do sistema."},
    {id:"juros-bce", fonte:"mx:bce_juro+fed_s", nome:"Juro do BCE e do Fed", fmt:pctaa, destaque:0,
     linhas:function(d){ return [{nome:"Juro do BCE (depósito)", cor:C.azul, v:col(d,1)}, {nome:"Juro do Fed", cor:C.ouro, v:col(d,2)}]; },
     texto:"O juro de depósito do Banco Central Europeu e o juro do Fed, semana a semana. Cortes de juro nos dois lados costumam soltar liquidez no mundo."},
    {id:"curva-eua", fonte:"mx:us2y+us10y_s+curva", nome:"Curva de juros dos EUA", fmt:pctaa, zero:true, destaque:2,
     linhas:function(d){ return [{nome:"Título de 2 anos", cor:C.azul, v:col(d,1)}, {nome:"Título de 10 anos", cor:C.ouro, v:col(d,2)}, {nome:"Diferença 10 anos − 2 anos", cor:C.verm, v:col(d,3)}]; },
     texto:"Os juros dos títulos de 2 e 10 anos do governo americano e a diferença entre eles. Curva invertida (diferença abaixo de zero) costuma ser lida como sinal de recessão à frente."},
    {id:"petroleo", fonte:"mx:petroleo", nome:"Petróleo WTI", fmt:usd2,
     linhas:function(d){ return [{nome:"Barril de petróleo WTI", cor:C.ouro, v:col(d,1)}]; },
     texto:"O preço do barril de petróleo WTI (EIA). Petróleo caro pressiona a inflação e, por tabela, os juros."},
    {id:"euro", fonte:"mx:euro", nome:"Euro contra o dólar", fmt:dois,
     linhas:function(d){ return [{nome:"Dólares por euro", cor:C.azul, v:col(d,1)}]; },
     texto:"Quantos dólares vale um euro. Dólar mais fraco contra o euro costuma andar junto com mais liquidez no mundo."}
  ];
  /* ===== Métricas novas (22/12/2026): os painéis no formato do Glassnode Studio =====
     APIM: série que a página busca na hora em que o gráfico abre, direto de uma API pública (corretoras, Deribit,
           mempool.space, DefiLlama, Bitview), pelo navegador de quem vê: nada passa pelo servidor do EB nem fica gravado.
           carga(jan) → Promise de linhas [[dia, v1, v2, ...]]; calc(d, c) → linhas do gráfico (c(j) = coluna j).
     FOTO: retrato de agora (por vencimento ou por preço de exercício), desenhado em barras ou linha; carga() → {cats, series}.
     BVC: séries do Bitview (como as BVM) com uma conta do EB em cima; antes = dias a mais para a conta, tudo = sempre o histórico inteiro. */
  var memo = {};
  function uma(chave, f){ if(!memo[chave]) memo[chave] = f().catch(function(e){ delete memo[chave]; throw e; }); return memo[chave]; }
  /* busca com até duas novas tentativas (APIs públicas às vezes recusam rajadas de pedidos) */
  function getJ(u, t){ t = t || 0; return fetch(u).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).catch(function(e){ if(t >= 2) throw e; return new Promise(function(ok){ setTimeout(ok, 1500 * (t + 1)); }).then(function(){ return getJ(u, t + 1); }); }); }
  function ultimaLinha(id){ var d = estado.bvd[id] || []; for(var i = d.length - 1; i >= 0; i--){ if(d[i].slice(1).some(function(v){ return v != null; })) return d[i]; } return null; }
  function diaDe(ms){ return new Date(ms).toISOString().slice(0, 10); }
  function juntaDias(mapas){ var ks = {}; mapas.forEach(function(M){ for(var k in M) ks[k] = 1; }); return Object.keys(ks).sort().map(function(d){ return [d].concat(mapas.map(function(M){ var v = M[d]; return v == null || !isFinite(v) ? null : v; })); }); }
  function APIM(o){ o.bvd = true; o.api = true; o.fonte = "bvd"; o.linhas = function(d){ return o.calc(d, function(j){ return col(d, j + 1); }); }; return o; }
  function FOTO(o){ o.bvd = true; o.api = true; o.foto = true; o.tabela = true; o.fonte = "bvd"; o.semCorte = true; o.linhas = function(){ return []; }; return o; }
  function BVC(o){ o = BVM(o); o.linhas = function(d){ return o.calc(d, function(j){ return col(d, j + 1); }); }; return o; }
  function dif(v, n){ return v.map(function(x, i){ return i >= n && x != null && v[i - n] != null ? x - v[i - n] : null; }); }
  function somaJan(v, n){ var out = [], s = 0, q = 0; for(var i = 0; i < v.length; i++){ if(v[i] != null){ s += v[i]; q++; } if(i >= n && v[i - n] != null){ s -= v[i - n]; q--; } out.push(i >= n - 1 && q >= n * .8 ? s : null); } return out; }
  function desvio(v, n){ var m = media(v, n); return v.map(function(_, i){ if(m[i] == null) return null; var s = 0, q = 0; for(var k = Math.max(0, i - n + 1); k <= i; k++){ if(v[k] != null){ s += (v[k] - m[i]) * (v[k] - m[i]); q++; } } return q > 1 ? Math.sqrt(s / q) : null; }); }
  function vezes(v, k){ return v.map(function(x){ return x == null ? null : x * k; }); }
  function razaoV(a, b, k){ return a.map(function(x, i){ return x != null && b[i] ? x / b[i] * (k || 1) : null; }); }
  var anoPct = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 1) + "% ao ano"; };
  var vol = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + "%"; };
  var usbiS = function(v){ return v == null || isNaN(v) ? "sem dado" : (v < 0 ? "−" : v > 0 ? "+" : "") + "US$ " + num(Math.abs(v), Math.abs(v) < 10 ? 2 : 1) + " bi"; };
  var btcS = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + escala(Math.abs(v), " BTC"); };
  var vezesF = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 2) + "×"; };
  var mvb = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, v < 10 ? 1 : 0) + " MvB"; };
  var quatroS = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 3); };

  /* --- buscas (cada uma uma vez por página) --- */
  function bvMapa(serie, jan){ return uma("bv:" + serie + ":" + (jan || 0), function(){ return getJ("https://bitview.space/api/series/bulk?series=" + serie + "&index=day1&start=" + (jan ? -jan : 0)).then(function(L){ var sd = L[0], M = {}; sd.data.forEach(function(v, i){ if(v != null) M[new Date(DIA0 + (sd.start + i) * 864e5).toISOString().slice(0, 10)] = Number(v); }); return M; }); }); }
  /* funding de 8 em 8 horas → média do dia, em % ao ano (taxa × 3 × 365) */
  function fundAno(por){ var M = {}; for(var d in por) M[d] = por[d][0] / por[d][1] * 3 * 365 * 100; return M; }
  function somaDia(por, ms, v){ var d = diaDe(ms); if(!por[d]) por[d] = [0, 0]; por[d][0] += Number(v); por[d][1]++; }
  function fundBinance(jan){ return uma("fb" + jan, function(){ var por = {}, n = 0;
    function pag(t){ return getJ("https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=" + t).then(function(L){ L.forEach(function(x){ somaDia(por, x.fundingTime, x.fundingRate); }); return L.length === 1000 && ++n < 12 ? pag(L[L.length - 1].fundingTime + 1) : fundAno(por); }); }
    return pag(jan ? Date.now() - jan * 864e5 : Date.UTC(2019, 8, 1)); }); }
  function fundBybit(jan){ return uma("fy" + jan, function(){ var por = {}, ini = Date.now() - Math.min(jan || 1461, 1461) * 864e5, n = 0;
    function pag(fim){ return getJ("https://api.bybit.com/v5/market/funding/history?category=linear&symbol=BTCUSDT&limit=200&endTime=" + fim).then(function(j){ var L = (j.result && j.result.list) || []; L.forEach(function(x){ somaDia(por, Number(x.fundingRateTimestamp), x.fundingRate); });
      var mais = L.length ? Number(L[L.length - 1].fundingRateTimestamp) : 0; return L.length === 200 && mais > ini && ++n < 30 ? pag(mais - 1) : fundAno(por); }); }
    return pag(Date.now()); }); }
  function fundOkx(){ return uma("fo", function(){ var por = {}, n = 0;
    function pag(depois){ return getJ("https://www.okx.com/api/v5/public/funding-rate-history?instId=BTC-USDT-SWAP&limit=100" + (depois ? "&after=" + depois : "")).then(function(j){ var L = j.data || []; L.forEach(function(x){ somaDia(por, Number(x.fundingTime), x.fundingRate); });
      return L.length === 100 && ++n < 4 ? pag(L[L.length - 1].fundingTime) : fundAno(por); }); }
    return pag(""); }); }
  /* contrato em aberto agora (em BTC) do perpétuo BTC/USDT em cada corretora: peso de cada uma na média do funding */
  function oiPesos(){ return uma("oi", function(){ function n(x){ x = Number(x); return x > 0 ? x : null; } return Promise.all([
      getJ("https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT").then(function(j){ return n(j.openInterest); }).catch(function(){ return null; }),
      getJ("https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT").then(function(j){ return n(j.result.list[0].openInterest); }).catch(function(){ return null; }),
      getJ("https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USDT-SWAP").then(function(j){ return n(j.data[0].oiCcy); }).catch(function(){ return null; })]); }); }
  /* funding do dia: média das corretoras com dado, cada uma pesando o seu contrato em aberto (sem os pesos, média simples) */
  function fundPond(r, w){ var s = 0, q = 0; for(var k = 1; k < 4; k++){ if(r[k] == null) continue; var p = w && w[k - 1] ? w[k - 1] : (w && w.some(Boolean) ? 0 : 1); s += r[k] * p; q += p; } return q ? s / q : null; }
  function dvolMapa(){ return uma("dvol", function(){ var M = {}, n = 0;
    function pag(fim){ return getJ("https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&resolution=1D&start_timestamp=" + Date.UTC(2021, 2, 1) + "&end_timestamp=" + fim).then(function(j){ var r = j.result || {}; (r.data || []).forEach(function(x){ M[diaDe(x[0])] = x[4]; }); return r.continuation && r.continuation < fim && ++n < 6 ? pag(r.continuation) : M; }); }
    return pag(Date.now()); }); }
  /* velas diárias: Binance (à vista e perpétuo), contínuo trimestral, Coinbase, Bitstamp e Bybit → {dia: [abertura, máxima, mínima, fechamento, volume em BTC, volume em US$, compra agressiva em BTC]} */
  function velasBinance(base, caminho, extra, lim, jan){ return uma(base + caminho + extra + jan, function(){ var M = {}, n = 0, ini = jan ? Date.now() - jan * 864e5 : Date.UTC(2017, 7, 17);
    function pag(t){ return getJ(base + caminho + "?interval=1d&limit=" + lim + "&startTime=" + t + extra).then(function(L){ L.forEach(function(k){ M[diaDe(k[0])] = [+k[1], +k[2], +k[3], +k[4], +k[5], +k[7], +k[9]]; }); return L.length === lim && ++n < 8 ? pag(L[L.length - 1][0] + 864e5) : M; }); }
    return pag(ini); }); }
  function spotBinance(jan){ return velasBinance("https://api.binance.com", "/api/v3/klines", "&symbol=BTCUSDT", 1000, jan); }
  function perpBinance(jan){ return velasBinance("https://fapi.binance.com", "/fapi/v1/klines", "&symbol=BTCUSDT", 1500, jan); }
  function trimBinance(tipo, jan){ return velasBinance("https://fapi.binance.com", "/fapi/v1/continuousKlines", "&pair=BTCUSDT&contractType=" + tipo, 1500, jan); }
  function coinbase(jan){ return uma("cb" + jan, function(){ var M = {}, fim = Date.now(), ini = fim - Math.min(jan || 2200, 2200) * 864e5, pedidos = [];
    for(var t = fim; t > ini; t -= 300 * 864e5){ pedidos.push(getJ("https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=" + new Date(Math.max(ini, t - 299 * 864e5)).toISOString() + "&end=" + new Date(t).toISOString()).then(function(L){ L.forEach(function(k){ M[diaDe(k[0] * 1000)] = [k[3], k[2], k[1], k[4], k[5], k[5] * k[4], null]; }); })); }
    return Promise.all(pedidos).then(function(){ return M; }); }); }
  function bitstamp(jan){ return uma("bs" + jan, function(){ var M = {}, n = 0, ini = Math.floor((Date.now() - Math.min(jan || 2900, 2900) * 864e5) / 1000);
    function pag(t){ return getJ("https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start=" + t).then(function(j){ var L = (j.data && j.data.ohlc) || []; L.forEach(function(k){ M[diaDe(k.timestamp * 1000)] = [+k.open, +k.high, +k.low, +k.close, +k.volume, k.volume * k.close, null]; }); return L.length === 1000 && ++n < 4 ? pag(Number(L[L.length - 1].timestamp) + 86400) : M; }); }
    return pag(ini); }); }
  function bybitVelas(cat, jan){ return uma("byk" + cat + jan, function(){ var M = {}, n = 0, ini = Date.now() - Math.min(jan || 1461, 1461) * 864e5;
    function pag(fim){ return getJ("https://api.bybit.com/v5/market/kline?category=" + cat + "&symbol=BTCUSDT&interval=D&limit=1000&end=" + fim).then(function(j){ var L = (j.result && j.result.list) || []; L.forEach(function(k){ M[diaDe(+k[0])] = [+k[1], +k[2], +k[3], +k[4], +k[5], +k[6], null]; });
      var mais = L.length ? Number(L[L.length - 1][0]) : 0; return L.length === 1000 && mais > ini && ++n < 4 ? pag(mais - 1) : M; }); }
    return pag(Date.now()); }); }
  function campo(M, i){ var R = {}; for(var d in M) R[d] = M[d][i]; return R; }
  /* sexta-feira do último vencimento trimestral (março, junho, setembro, dezembro) a partir de um dia */
  function vencTrim(d, proximo){ var t = new Date(d + "T00:00:00Z"), a = t.getUTCFullYear(), m = t.getUTCMonth();
    for(var k = 0; k < 12; k++){ var mm = m + k, aa = a + Math.floor(mm / 12); mm = mm % 12; if(mm % 3 !== 2) continue;
      var u = new Date(Date.UTC(aa, mm + 1, 0)); while(u.getUTCDay() !== 5) u.setUTCDate(u.getUTCDate() - 1);
      if(u.getTime() >= t.getTime()){ if(proximo){ proximo = false; continue; } return (u.getTime() - t.getTime()) / 864e5; } }
    return null; }
  function baseTrim(jan){ return Promise.all([trimBinance("CURRENT_QUARTER", jan), trimBinance("NEXT_QUARTER", jan), spotBinance(jan)]).then(function(r){
    var A = r[0], B = r[1], S = r[2], M = {};
    /* base de cada contrato (preço do futuro ÷ preço à vista − 1) contra os dias até o vencimento; a base de prazo zero é zero.
       A base de 90 dias sai da reta entre os dois pontos em volta de 90 dias e é anualizada (× 365 ÷ 90). */
    for(var d in S){ var s = S[d][3], d1 = vencTrim(d), d2 = vencTrim(d, true), f1 = A[d], f2 = B[d];
      if(!s || !f1 || !f2 || d1 == null || d1 < 2 || !(d2 > d1)) continue;
      var pts = [[0, 0], [d1, f1[3] / s - 1], [d2, f2[3] / s - 1]], bt = null;
      for(var k = 0; k < 2; k++){ var a = pts[k], b = pts[k + 1]; if(90 >= a[0] && 90 <= b[0]){ bt = a[1] + (b[1] - a[1]) * (90 - a[0]) / (b[0] - a[0]); break; } }
      if(bt != null) M[d] = bt * 365 / 90 * 100; }
    return M; }); }
  function deribit(tipo){ return uma("dr" + tipo, function(){ return Promise.all([getJ("https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=BTC&kind=" + tipo), getJ("https://www.deribit.com/api/v2/public/get_index_price?index_name=btc_usd")]).then(function(r){ return {L:r[0].result || [], indice:r[1].result.index_price}; }); }); }
  var MES = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11}, MESPT = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  function vencDe(nome){ var m = /BTC-(\d{1,2})([A-Z]{3})(\d{2})/.exec(nome); if(!m) return null; return Date.UTC(2000 + Number(m[3]), MES[m[2]], Number(m[1]), 8); }
  function rotVenc(ms){ var t = new Date(ms); return t.getUTCDate() + " " + MESPT[t.getUTCMonth()] + " " + String(t.getUTCFullYear()).slice(2); }
  function opcoes(){ return deribit("option").then(function(D){ return D.L.map(function(x){ var p = x.instrument_name.split("-"); return {venc:vencDe(x.instrument_name), strike:Number(p[2]), tipo:p[3], oi:x.open_interest || 0, vol:x.volume || 0, iv:x.mark_iv, spot:x.underlying_price || D.indice}; }).filter(function(o){ return o.venc; }); }); }
  function mempoolStats(jan){ var per = !jan ? "3y" : jan > 800 ? "3y" : "1y"; return uma("mp" + per, function(){ return getJ("https://mempool.space/api/v1/statistics/" + per); }); }
  /* faixas de taxa do mempool.space (sat/vB, piso de cada faixa) */
  var MPF = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1600, 1800, 2000];
  var MPG = [["Menos de 1 sat/vB", 0, 1, "#3f3f46"], ["1 a 2", 1, 2, "#60a5fa"], ["2 a 5", 2, 5, "#14b8a6"], ["5 a 10", 5, 10, "#16a34a"], ["10 a 20", 10, 20, "#fddd10"], ["20 a 50", 20, 50, "#f97316"], ["50 ou mais", 50, 1e9, "#f87171"]];
  /* Lightning: histórico do mempool.space; os dias depois do último dele vêm do mempool.emzy.de, que roda o mesmo programa
     (o mempool.space parou de publicar em 30/08/2026). Se o segundo falhar ou passar de 12 segundos, fica só o histórico. */
  function lightning(){ return uma("ln", function(){
    return Promise.all([getJ("https://mempool.space/api/v1/lightning/statistics/all"), Promise.race([getJ("https://mempool.emzy.de/api/v1/lightning/statistics/all").catch(function(){ return []; }), new Promise(function(ok){ setTimeout(function(){ ok([]); }, 12000); })])]).then(function(r){
      var ult = r[0].reduce(function(m, x){ return Math.max(m, x.added); }, 0);
      return r[0].concat(r[1].filter(function(x){ return x.added > ult; }));
    }); }); }
  function stTotal(){ return uma("stl", function(){ return getJ("https://stablecoins.llama.fi/stablecoincharts/all").then(function(L){ var M = {}; L.forEach(function(x){ var v = x.totalCirculatingUSD && x.totalCirculatingUSD.peggedUSD; if(v) M[diaDe(Number(x.date) * 1000)] = v / 1e9; }); return M; }); }); }
  /* ciclos: fundos e topos (máximas históricas) de cada ciclo, achados no preço diário (fechamento) */
  var FUNDOS = [["2011-11-18", "2011"], ["2015-01-14", "2015"], ["2018-12-15", "2018"], ["2022-11-21", "2022"]], TOPOS = [["2011-06-08", "2011"], ["2013-12-04", "2013"], ["2017-12-17", "2017"], ["2021-11-10", "2021"], ["2025-10-06", "2025"]];
  function ciclosRows(M, marcos, modo, maxDias, ateVoltar){
    var ds = Object.keys(M).sort(), base = Date.UTC(2000, 0, 1), por = {};
    marcos.forEach(function(mk, j){ var t0 = Date.parse(mk[0] + "T00:00:00Z"), i0 = -1, best = null;
      ds.forEach(function(d, i){ var v = M[d]; if(v > 0 && Math.abs(Date.parse(d + "T00:00:00Z") - t0) <= 10 * 864e5 && (best == null || (modo === "min" ? v < best : v > best))){ best = v; i0 = i; } });
      if(i0 < 0) return;
      for(var k = i0; k < ds.length && k - i0 <= (maxDias || 1460); k++){ var v = M[ds[k]]; if(!(v > 0)) continue; if(ateVoltar && k > i0 && v >= best) break; var dd = new Date(base + (k - i0) * 864e5).toISOString().slice(0, 10); (por[dd] = por[dd] || [dd, null, null, null, null])[j + 1] = (v / best - 1) * 100; } });
    return Object.keys(por).sort().map(function(k){ return por[k]; });
  }
  /* posição do fechamento máximo (ou mínimo) a até 10 dias de uma data */
  function marcoIdx(d, p, data, modo){ var t0 = Date.parse(data + "T00:00:00Z"), i0 = -1;
    for(var i = 0; i < d.length; i++){ var v = p[i]; if(v > 0 && Math.abs(Date.parse(d[i][0] + "T00:00:00Z") - t0) <= 10 * 864e5 && (i0 < 0 || (modo === "min" ? v < p[i0] : v > p[i0]))) i0 = i; }
    return i0; }
  /* janelas [início, fim] de cada marco até o marco seguinte da outra lista (topo até o fundo seguinte, ou fundo até o topo seguinte); a última vai até hoje */
  function janelasCiclo(d, p, de, ate, modoDe){ var out = [], modoAte = modoDe === "max" ? "min" : "max";
    de.forEach(function(mk){ var a = marcoIdx(d, p, mk[0], modoDe); if(a < 0) return; var prox = ate.filter(function(x){ return x[0] > mk[0]; })[0], b = prox ? marcoIdx(d, p, prox[0], modoAte) : d.length - 1; if(b > a) out.push([a, b]); });
    return out; }
  /* média e desvio acumulados (de todo o histórico até cada dia) e média móvel exponencial */
  function mediaAcum(v, ini){ var s = 0, q = 0; return v.map(function(x, i){ if(x != null && i >= (ini || 0)){ s += x; q++; } return q ? s / q : null; }); }
  function desvioAcum(v, ini){ var s = 0, s2 = 0, q = 0; return v.map(function(x, i){ if(x != null && i >= (ini || 0)){ s += x; s2 += x * x; q++; } return q > 1 ? Math.sqrt(Math.max(0, s2 / q - (s / q) * (s / q))) : null; }); }
  /* o MVRV dos primeiros meses de 2010 (capitalização realizada ainda se formando) passa de 70: a régua de todo o histórico começa em 2011 */
  function ini2011(d){ for(var i = 0; i < d.length; i++) if(d[i][0] >= "2011-01-01") return i; return 0; }
  function mme(v, n){ var k = 2 / (n + 1), e = null, q = 0; return v.map(function(x){ if(x != null){ e = e == null ? x : e + k * (x - e); q++; } return q >= n ? e : null; }); }
  function banda(m, s, k){ return m.map(function(x, i){ return x == null || s[i] == null ? null : x + k * s[i]; }); }
  var pp = function(v){ return v == null || isNaN(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 2) + " p.p."; };
  var de8 = function(v){ return v == null || isNaN(v) ? "sem dado" : num(v, 0) + " de 8"; };
  /* sinal de extremo de cada oscilador: +1 acima da faixa de cima, −1 abaixo da de baixo, 0 dentro */
  function fora(v, cima, baixo){ return v.map(function(x, i){ return x == null || cima[i] == null || baixo[i] == null ? null : x > cima[i] ? 1 : x < baixo[i] ? -1 : 0; }); }
  function extremos(d, c){ var mv = c(0), i0 = ini2011(d), ma = mediaAcum(mv, i0), sa = desvioAcum(mv, i0), as = mme(c(1), 30), am = media(as, 1460), asd = desvio(as, 1460),
      pu = media(c(2), 7), pm = media(pu, 1460), psd = desvio(pu, 1460), rr = razaoV(c(3), media(c(3), 365)), rm = media(rr, 1460), rsd = desvio(rr, 1460);
    return {mvrv:fora(mv, banda(ma, sa, 1), banda(ma, sa, -1)), asopr:fora(as, banda(am, asd, 1), banda(am, asd, -1)), puell:fora(pu, banda(pm, psd, 1), banda(pm, psd, -.8)), rr:fora(rr, banda(rm, rsd, 1), banda(rm, rsd, -1)), rrv:rr, rrm:rm, rrs:rsd}; }
  function eixoDias(o){ o.semCorte = true; o.eixoDias = true; return o; }

  var NOVAS = [
    /* ---------- Mercado à vista ---------- */
    BVM({id:"retornos-curtos", lugar:["Mercado", "À vista", "Desempenho"], nome:"Retorno em 24 horas e em 1 semana", fmt:sinal, zero:true, bvd:[["price_return_24h", "24 horas", C.cinza, 1], ["price_return_1w", "1 semana", C.ouro]], texto:"Quanto o preço mudou no último dia e na última semana, dia a dia. Junto com o retorno de 1, 3 e 12 meses, mostra a força do movimento em cada prazo."}),
    BVM({id:"faixa-curta", destaque:0, lugar:["Mercado", "À vista", "Desempenho"], nome:"Faixa de preço de 7 e de 30 dias", fmt:usd, log:true, bvd:[["price_close", "Preço", C.branco, 1], ["price_max_1w", "Máxima de 7 dias", C.verde, 1], ["price_min_1w", "Mínima de 7 dias", C.verm, 1], ["price_max_1m", "Máxima de 30 dias", C.verde], ["price_min_1m", "Mínima de 30 dias", C.verm]], texto:"O preço entre a máxima e a mínima da última semana e do último mês. Faixas que se fecham mostram mercado parado; o rompimento de uma faixa de 30 dias costuma puxar o movimento seguinte."}),
    APIM(eixoDias({id:"ciclos-fundo", nivel:2, lugar:["Mercado", "À vista", "Desempenho"], nome:"Ciclos comparados: desde o fundo", fmt:sinal, fonteTxt:"Bitview (bitview.space), CC BY 4.0; cálculo do EB",
      carga:function(){ return bvMapa("price_close", 0).then(function(M){ return ciclosRows(M, FUNDOS, "min", 1200); }); },
      calc:function(d, c){ var cores = [C.cinza, C.azul, C.roxo, C.ouro]; return FUNDOS.map(function(f, j){ return {nome:"Desde o fundo de " + f[1], cor:cores[j], v:c(j)}; }); },
      texto:"Quanto o preço subiu a partir do fundo de cada ciclo (2011, 2015, 2018 e 2022), dia a dia, em %. Mostra se o ciclo atual anda mais rápido ou mais devagar que os anteriores. O eixo de baixo conta os dias desde o fundo."})),
    APIM(eixoDias({id:"ciclos-topo", nivel:2, lugar:["Mercado", "À vista", "Desempenho"], nome:"Ciclos comparados: desde o topo", fmt:sinal, fonteTxt:"Bitview (bitview.space), CC BY 4.0; cálculo do EB",
      carga:function(){ return bvMapa("price_close", 0).then(function(M){ return ciclosRows(M, TOPOS, "max", 1100, true); }); },
      calc:function(d, c){ var cores = ["#a1a1aa", C.cinza, C.azul, C.roxo, C.verm]; return TOPOS.map(function(f, j){ return {nome:"Desde o topo de " + f[1], cor:cores[j], v:c(j)}; }); },
      texto:"Quanto o preço caiu a partir da máxima de cada ciclo (2011, 2013, 2017, 2021 e 2025), dia a dia, em %. É a comparação dos mercados de baixa: a profundidade e a duração de cada queda. Cada linha para no dia em que o preço voltou à máxima daquele ciclo. O eixo de baixo conta os dias desde o topo."})),
    BVC({id:"repiques", nivel:2, lugar:["Mercado", "À vista", "Técnica"], nome:"Repiques dentro dos mercados de baixa", fmt:sinal, tudo:true, barras:true, bvd:[["price_close", "Preço", C.branco]],
      calc:function(d, c){ var p = c(0), out = p.map(function(){ return null; });
        janelasCiclo(d, p, TOPOS, FUNDOS, "max").forEach(function(w){ var mn = null; for(var i = w[0]; i <= w[1]; i++){ if(p[i] == null) continue; mn = mn == null ? p[i] : Math.min(mn, p[i]); out[i] = (p[i] / mn - 1) * 100; } });
        return [{nome:"Alta desde o menor fechamento da queda", cor:C.verde, v:out}]; },
      texto:"Em cada mercado de baixa (da máxima do ciclo até o fundo seguinte: 2011, 2013 a 2015, 2017 a 2018, 2021 a 2022 e a queda desde outubro de 2025), quanto o preço estava acima do menor fechamento da queda até aquele dia. Volta a zero a cada nova mínima. Mostra o tamanho dos repiques: altas fortes dentro da queda foram comuns e não marcaram o fim dela."}),
    BVC({id:"correcoes-alta", nivel:2, lugar:["Mercado", "À vista", "Técnica"], nome:"Correções dentro dos mercados de alta", fmt:sinal, tudo:true, barras:true, bvd:[["price_close", "Preço", C.branco]],
      calc:function(d, c){ var p = c(0), out = p.map(function(){ return null; });
        janelasCiclo(d, p, [["2010-07-17", "2010"]].concat(FUNDOS), TOPOS, "min").forEach(function(w){ var mx = null; for(var i = w[0]; i <= w[1]; i++){ if(p[i] == null) continue; mx = mx == null ? p[i] : Math.max(mx, p[i]); out[i] = (p[i] / mx - 1) * 100; } });
        return [{nome:"Queda desde o maior fechamento do ciclo de alta", cor:C.verm, v:out}]; },
      texto:"Em cada mercado de alta (do fundo do ciclo até a máxima seguinte: 2010 a 2011, 2011 a 2013, 2015 a 2017, 2018 a 2021 e 2022 a 2025), quanto o preço estava abaixo do maior fechamento do ciclo até aquele dia. Nenhuma alta subiu sem tombos no meio do caminho; o gráfico mostra o tamanho de cada um. O tamanho da queda, sozinho, não diz se a alta acabou. Fora dos mercados de alta o gráfico fica vazio."}),
    BVC({id:"estocastico", lugar:["Mercado", "À vista", "Técnica"], nome:"Oscilador estocástico (14, 3)", fmt:dois, min:0, max:100, antes:20, bvd:[["price_close", "Fechamento", C.branco], ["price_high", "Máxima", C.verde], ["price_low", "Mínima", C.verm]],
      faixas:[[null, 20, "rgba(22,163,74,.14)", "Abaixo de 20"], [80, null, "rgba(248,113,113,.14)", "Acima de 80"]],
      calc:function(d, c){ var p = c(0), h = c(1), l = c(2), k = p.map(function(x, i){ if(x == null || i < 13) return null; var mx = -Infinity, mn = Infinity; for(var j = i - 13; j <= i; j++){ if(h[j] != null) mx = Math.max(mx, h[j]); if(l[j] != null) mn = Math.min(mn, l[j]); } return mx > mn ? (x - mn) / (mx - mn) * 100 : null; });
        return [{nome:"%K (14 dias)", cor:C.ouro, v:k}, {nome:"%D (média de 3 dias)", cor:C.branco, v:media(k, 3), fina:true}]; },
      texto:"Onde o preço fecha dentro da faixa entre a máxima e a mínima dos últimos 14 dias, de 0 a 100 (a regra clássica: 14 dias para a faixa e média de 3 dias para a linha de sinal). Acima de 80, perto do teto da faixa; abaixo de 20, perto do chão. Numa tendência forte ele fica semanas no extremo; o cruzamento da linha amarela com a média dela costuma marcar a virada do momento."}),
    BVC({id:"fibonacci", destaque:0, lugar:["Mercado", "À vista", "Técnica"], nome:"Retração de Fibonacci do ciclo", fmt:usd, log:true, tudo:true, bvd:[["price_close", "Preço", C.branco], ["price_high", "Máxima do dia", C.verde], ["price_low", "Mínima do dia", C.verm]],
      calc:function(d, c){ var p = c(0), h = c(1), l = c(2), i0 = marcoIdx(d, l, FUNDOS[FUNDOS.length - 1][0], "min");
        if(i0 < 0) return [{nome:"Preço", cor:C.branco, v:p}];
        var baixo = l[i0], mx = null, alto = p.map(function(_, i){ if(i >= i0 && h[i] != null) mx = mx == null ? h[i] : Math.max(mx, h[i]); return i >= i0 ? mx : null; }), topo = mx;
        var ls = [{nome:"Preço", cor:C.branco, v:p.map(function(x, i){ return i >= i0 ? x : null; })}];
        [[0, "#a1a1aa", "0% (máxima)"], [.236, C.verde], [.382, C.azul], [.5, C.roxo], [.618, C.ouro], [.786, C.verm], [1, "#a1a1aa", "100% (fundo de " + FUNDOS[FUNDOS.length - 1][1] + ")"]].forEach(function(n){ var hoje = topo - (topo - baixo) * n[0];
          ls.push({nome:(n[2] || num(n[0] * 100, 1) + "%") + " · hoje US$ " + num(hoje / 1000, 1) + " mil", cor:n[1], v:alto.map(function(a){ return a == null ? null : a - (a - baixo) * n[0]; }), fina:true}); });
        return ls; },
      texto:"Os níveis de Fibonacci (23,6%, 38,2%, 50%, 61,8% e 78,6%) entre a mínima do fundo do ciclo (21 de novembro de 2022) e a maior máxima diária desde então. Os níveis sobem a cada nova máxima histórica e ficam parados quando ela para de subir. Muitos operadores olham esses níveis como suporte nas quedas; é uma régua de referência, não uma previsão."}),

    /* ---------- Volume à vista ---------- */
    APIM({id:"volume-spot", lugar:["Mercado", "Volume e derivativos", "Volume à vista"], nome:"Volume à vista (Binance, Coinbase, Bitstamp e Bybit)", fmt:usbi, destaque:0, fonteTxt:"APIs públicas da Binance (BTC/USDT), Coinbase e Bitstamp (BTC/USD) e Bybit (BTC/USDT), lidas pelo seu navegador; cálculo do EB",
      carga:function(jan){ return Promise.all([spotBinance(jan), coinbase(jan), bitstamp(jan), bybitVelas("spot", jan)]).then(function(r){ return juntaDias(r.map(function(M){ return campo(M, 5); })); }); },
      calc:function(d, c){ var t = d.map(function(r){ var s = 0, ok = false; for(var k = 1; k < r.length; k++) if(r[k] != null){ s += r[k]; ok = true; } return ok ? s / 1e9 : null; }); return [{nome:"Volume total, média de 7 dias", cor:C.ouro, v:media(t, 7)}, {nome:"Volume do dia", cor:C.cinza, v:t, fina:true}]; },
      texto:"Quanto bitcoin foi negociado à vista, em dólares, somando quatro das maiores corretoras com dado público. Não é o volume do mundo todo, mas mostra quando o interesse sobe e cai. Volume alto em queda forte costuma marcar capitulação."}),
    APIM({id:"volume-corretoras", destaque:0, lugar:["Mercado", "Volume e derivativos", "Volume à vista"], nome:"Volume à vista por corretora", fmt:usbi, fonteTxt:"APIs públicas da Binance, Coinbase, Bitstamp e Bybit, lidas pelo seu navegador",
      carga:function(jan){ return Promise.all([spotBinance(jan), coinbase(jan), bitstamp(jan), bybitVelas("spot", jan)]).then(function(r){ return juntaDias(r.map(function(M){ return campo(M, 5); })); }); },
      calc:function(d, c){ var nomes = [["Binance", C.ouro], ["Coinbase", C.azul], ["Bitstamp", C.verde], ["Bybit", C.roxo]]; return nomes.map(function(n, j){ return {nome:n[0] + " (média de 7 dias)", cor:n[1], v:media(vezes(c(j), 1e-9), 7)}; }); },
      texto:"O volume à vista de cada corretora, em dólares, na média de 7 dias. A Binance negocia em USDT; Coinbase e Bitstamp, em dólar. Mostra para onde o volume está indo."}),
    APIM({id:"volume-delta", nivel:2, lugar:["Mercado", "Volume e derivativos", "Volume à vista"], nome:"Compras menos vendas agressivas (Binance)", fmt:btcS, barras:true, zero:true, fonteTxt:"API pública da Binance (BTC/USDT, volume de quem compra a mercado), lida pelo seu navegador; cálculo do EB",
      carga:function(jan){ return spotBinance(jan).then(function(M){ var R = {}; for(var d in M){ var k = M[d]; R[d] = 2 * k[6] - k[4]; } return juntaDias([R]); }); },
      calc:function(d, c){ return [{nome:"Saldo do dia (BTC)", cor:C.ouro, v:c(0)}]; },
      texto:"Em cada dia, o bitcoin comprado a mercado (quem aceita o preço de quem vende) menos o vendido a mercado, na Binance à vista. Saldo positivo: compradores apressados; negativo: vendedores apressados."}),
    APIM({id:"cvd-30d", nivel:2, lugar:["Mercado", "Volume e derivativos", "Volume à vista"], nome:"CVD à vista em 30 dias (Binance)", fmt:btcS, zero:true, antes:40, fonteTxt:"API pública da Binance (BTC/USDT), lida pelo seu navegador; cálculo do EB",
      carga:function(jan){ return spotBinance(jan ? jan + 40 : 0).then(function(M){ var R = {}; for(var d in M){ var k = M[d]; R[d] = 2 * k[6] - k[4]; } return juntaDias([R]); }); },
      calc:function(d, c){ return [{nome:"Soma de 30 dias das compras menos vendas agressivas (BTC)", cor:C.ouro, v:somaJan(c(0), 30)}]; },
      texto:"A soma, nos últimos 30 dias, das compras menos as vendas agressivas na Binance à vista. Subindo, o fluxo de compra a mercado domina; caindo, o de venda. Quando o preço sobe com o CVD caindo, a alta vem de outro lugar (futuros, por exemplo)."}),
    APIM({id:"volume-mcap", lugar:["Mercado", "Volume e derivativos", "Volume à vista"], nome:"Volume à vista sobre o valor de mercado", fmt:pct2, fonteTxt:"APIs públicas da Binance, Coinbase, Bitstamp e Bybit; valor de mercado do Bitview (CC BY 4.0); cálculo do EB",
      carga:function(jan){ return Promise.all([spotBinance(jan), coinbase(jan), bitstamp(jan), bybitVelas("spot", jan), bvMapa("market_cap", jan)]).then(function(r){ return juntaDias(r.slice(0, 4).map(function(M){ return campo(M, 5); }).concat([r[4]])); }); },
      calc:function(d){ var v = d.map(function(r){ var s = 0, ok = false; for(var k = 1; k < 5; k++) if(r[k] != null){ s += r[k]; ok = true; } return ok && r[5] ? s / r[5] * 100 : null; }); return [{nome:"Volume do dia ÷ valor de mercado (média de 7 dias)", cor:C.ouro, v:media(v, 7)}]; },
      texto:"Quanto do valor de todo o bitcoin troca de mãos por dia nas corretoras somadas. Picos aparecem nas capitulações e nas euforias; vales, nos mercados parados."}),

    /* ---------- Derivativos: futuros ---------- */
    APIM({id:"funding", lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Funding dos perpétuos (média ponderada das corretoras)", fmt:anoPct, zero:true, destaque:0, fonteTxt:"APIs públicas da Binance, Bybit e OKX (contrato perpétuo BTC/USDT e contrato em aberto), lidas pelo seu navegador; cálculo do EB",
      carga:function(jan){ return Promise.all([fundBinance(jan), fundBybit(jan), fundOkx(), oiPesos()]).then(function(r){ var w = r[3]; return juntaDias(r.slice(0, 3)).map(function(x){ return [x[0], fundPond(x, w)]; }); }); },
      calc:function(d, c){ var m = c(0); return [{nome:"Média de 7 dias", cor:C.ouro, v:media(m, 7)}, {nome:"Do dia", cor:C.cinza, v:m, fina:true}]; },
      faixas:[[null, 0, "rgba(248,113,113,.08)", "Vendidos pagam"], [0, null, "rgba(22,163,74,.05)", "Comprados pagam"]],
      texto:"O juro que quem está comprado em contrato perpétuo paga a quem está vendido (ou o contrário, quando negativo), em % ao ano (a taxa de 8 em 8 horas × 3 × 365). É a média da Binance, Bybit e OKX, cada corretora pesando o tamanho do seu contrato em aberto hoje. Funding alto mostra muita alavancagem na compra; negativo, aposta na queda."}),
    APIM({id:"funding-corretoras", destaque:0, lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Funding por corretora", fmt:anoPct, zero:true, fonteTxt:"APIs públicas da Binance, Bybit e OKX, lidas pelo seu navegador; a OKX só publica os últimos 3 meses",
      carga:function(jan){ return Promise.all([fundBinance(jan), fundBybit(jan), fundOkx()]).then(juntaDias); },
      calc:function(d, c){ return [{nome:"Binance (média de 7 dias)", cor:C.ouro, v:media(c(0), 7)}, {nome:"Bybit (média de 7 dias)", cor:C.roxo, v:media(c(1), 7)}, {nome:"OKX (média de 7 dias)", cor:C.azul, v:media(c(2), 7)}]; },
      texto:"O funding do perpétuo BTC/USDT em cada corretora, em % ao ano. Diferenças grandes entre elas mostram onde a alavancagem está concentrada."}),
    APIM({id:"base-3m", destaque:0, lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Base anualizada de 3 meses (futuros trimestrais)", fmt:anoPct, zero:true, fonteTxt:"API pública da Binance (futuro trimestral BTC/USDT e preço à vista), lida pelo seu navegador; cálculo do EB",
      carga:function(jan){ return baseTrim(jan).then(function(M){ return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Base anualizada (média de 7 dias)", cor:C.ouro, v:media(c(0), 7)}, {nome:"Do dia", cor:C.cinza, v:c(0), fina:true}]; },
      texto:"Quanto um futuro com vencimento em exatos 90 dias estaria acima do preço à vista, em % ao ano. Como nenhum contrato vence sempre em 90 dias, o EB traça a reta entre os dois futuros trimestrais da Binance (o atual e o seguinte) e lê o ponto de 90 dias. É o \"juro\" que o mercado paga para ter bitcoin no futuro: alto na euforia, perto de zero ou negativo no medo."}),
    APIM({id:"funding-base", nivel:2, destaque:0, lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Funding anual contra a base de 3 meses", fmt:anoPct, zero:true, fonteTxt:"APIs públicas da Binance, Bybit e OKX, lidas pelo seu navegador; cálculo do EB",
      carga:function(jan){ return Promise.all([fundBinance(jan), fundBybit(jan), fundOkx(), baseTrim(jan), oiPesos()]).then(function(r){ var F = {}; juntaDias(r.slice(0, 3)).forEach(function(x){ var v = fundPond(x, r[4]); if(v != null) F[x[0]] = v; }); return juntaDias([F, r[3]]); }); },
      calc:function(d, c){ return [{nome:"Funding (média de 30 dias)", cor:C.ouro, v:media(c(0), 30)}, {nome:"Base de 3 meses (média de 30 dias)", cor:C.azul, v:media(c(1), 30)}]; },
      texto:"Os dois jeitos de pagar para ficar comprado em bitcoin com alavancagem: o funding do perpétuo e a base do futuro de 3 meses, em % ao ano. Quando um fica muito acima do outro, os arbitradores entram e as duas linhas voltam a andar juntas."}),
    APIM({id:"volume-futuros", lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Volume dos futuros perpétuos (Binance e Bybit)", fmt:usbi, destaque:0, fonteTxt:"APIs públicas da Binance e da Bybit (perpétuo BTC/USDT), lidas pelo seu navegador",
      carga:function(jan){ return Promise.all([perpBinance(jan), bybitVelas("linear", jan)]).then(function(r){ return juntaDias(r.map(function(M){ return campo(M, 5); })); }); },
      calc:function(d, c){ var t = d.map(function(r){ var s = 0, ok = false; for(var k = 1; k < r.length; k++) if(r[k] != null){ s += r[k]; ok = true; } return ok ? s / 1e9 : null; }); return [{nome:"Volume somado, média de 7 dias", cor:C.ouro, v:media(t, 7)}, {nome:"Binance (média de 7 dias)", cor:C.cinza, v:media(vezes(c(0), 1e-9), 7), fina:true}]; },
      texto:"Quanto se negocia em contratos perpétuos de bitcoin por dia, em dólares, na Binance e na Bybit. O volume de derivativos é várias vezes o do mercado à vista."}),
    APIM({id:"razao-vista-futuros", nivel:2, lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Volume à vista sobre volume de futuros (Binance)", fmt:pct, fonteTxt:"API pública da Binance (BTC/USDT à vista e perpétuo), lida pelo seu navegador; cálculo do EB",
      carga:function(jan){ return Promise.all([spotBinance(jan), perpBinance(jan)]).then(function(r){ return juntaDias([campo(r[0], 5), campo(r[1], 5)]); }); },
      calc:function(d, c){ return [{nome:"À vista ÷ futuros (média de 7 dias)", cor:C.ouro, v:media(razaoV(c(0), c(1), 100), 7)}]; },
      texto:"O volume à vista em proporção do volume em perpétuos, na mesma corretora. Subindo, o mercado à vista ganha peso (compra de verdade); caindo, os movimentos vêm da alavancagem."}),
    FOTO({id:"estrutura-termo", lugar:["Mercado", "Volume e derivativos", "Futuros"], nome:"Estrutura a termo dos futuros (Deribit)", fmt:anoPct, fonteTxt:"API pública da Deribit (futuros de bitcoin e índice de preço), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return deribit("future").then(function(D){ var L = D.L.map(function(x){ return {venc:vencDe(x.instrument_name), p:x.mark_price || x.mid_price || x.last, oi:x.open_interest}; }).filter(function(x){ return x.venc && x.venc > Date.now(); }).sort(function(a, b){ return a.venc - b.venc; });
        return {cats:L.map(function(x){ return rotVenc(x.venc); }), series:[{nome:"Base anualizada (% ao ano)", cor:C.ouro, v:L.map(function(x){ var dd = (x.venc - Date.now()) / 864e5; return dd > 1 ? (x.p / D.indice - 1) * 365 / dd * 100 : null; })}], dica:L.map(function(x){ return "Em aberto: US$ " + num(x.oi / 1e6, 0) + " mi"; }), fy:function(v){ return num(v, 1) + "%"; }}; }); },
      valorTxt:function(f){ var v = f.series[0].v.filter(function(x){ return x != null; }); return v.length ? "Mais longo: " + anoPct(v[v.length - 1]) : "sem dado"; },
      texto:"A base anualizada de cada vencimento de futuro na Deribit, do mais curto ao mais longo, agora. Curva subindo é o normal (contango); curva caindo ou abaixo de zero (backwardation) aparece em pânico ou em aperto de oferta."}),

    /* ---------- Derivativos: opções ---------- */
    APIM({id:"dvol", lugar:["Mercado", "Volume e derivativos", "Opções"], nome:"Volatilidade implícita de 30 dias (DVOL)", fmt:vol, fonteTxt:"Índice DVOL da Deribit (API pública), lido pelo seu navegador",
      carga:function(){ return dvolMapa().then(function(M){ return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"DVOL", cor:C.roxo, v:c(0)}]; },
      texto:"Quanto o mercado de opções espera que o bitcoin oscile nos próximos 30 dias, em % ao ano (índice DVOL da Deribit, desde 2021). Sobe no medo e nas vésperas de eventos; cai nas calmarias. Compare com a volatilidade realizada, a que de fato aconteceu."}),
    FOTO({id:"opcoes-strike", lugar:["Mercado", "Volume e derivativos", "Opções"], nome:"Opções em aberto por preço de exercício (Deribit)", fmt:btc0, fonteTxt:"API pública da Deribit (opções de bitcoin, todos os vencimentos), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return opcoes().then(function(O){ var spot = O.length ? O[0].spot : 0, por = {}; O.forEach(function(o){ if(o.strike < spot * .4 || o.strike > spot * 2) return; var k = o.strike; por[k] = por[k] || [0, 0]; por[k][o.tipo === "C" ? 0 : 1] += o.oi; });
        var ks = Object.keys(por).map(Number).sort(function(a, b){ return a - b; }).filter(function(k){ return por[k][0] + por[k][1] >= 50; });
        var c = O.reduce(function(s, o){ return s + (o.tipo === "C" ? o.oi : 0); }, 0), p = O.reduce(function(s, o){ return s + (o.tipo === "P" ? o.oi : 0); }, 0);
        return {cats:ks.map(function(k){ return num(k / 1000, k % 1000 ? 1 : 0) + " mil"; }), pilha:true, marca:{v:spot, t:"Preço: US$ " + num(spot / 1000, 1) + " mil", ks:ks}, series:[{nome:"Compra (calls), BTC", cor:C.verde, v:ks.map(function(k){ return por[k][0]; })}, {nome:"Venda (puts), BTC", cor:C.verm, v:ks.map(function(k){ return por[k][1]; })}], resumo:{calls:c, puts:p}, fy:function(v){ return num(v / 1000, 1) + " mil"; }}; }); },
      valorTxt:function(f){ return f.resumo && f.resumo.calls ? "Puts ÷ calls: " + num(f.resumo.puts / f.resumo.calls, 2) : "sem dado"; },
      texto:"Quantas opções de bitcoin estão em aberto em cada preço de exercício, somando todos os vencimentos da Deribit, a maior bolsa de opções de bitcoin. Montanhas de calls acima do preço e de puts abaixo mostram onde o mercado se protegeu ou apostou."}),
    FOTO({id:"iv-vencimentos", lugar:["Mercado", "Volume e derivativos", "Opções"], nome:"Volatilidade implícita por vencimento (Deribit)", fmt:vol, fonteTxt:"API pública da Deribit (opções de bitcoin), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return opcoes().then(function(O){ var por = {}; O.forEach(function(o){ if(!o.iv || o.venc < Date.now()) return; var a = por[o.venc]; var dist = Math.abs(o.strike - o.spot); if(!a || dist < a.dist){ por[o.venc] = {dist:dist, ivs:[o.iv], k:o.strike}; } else if(dist === a.dist) a.ivs.push(o.iv); });
        var vs = Object.keys(por).map(Number).sort(function(a, b){ return a - b; });
        return {cats:vs.map(rotVenc), linha:true, series:[{nome:"Volatilidade implícita no dinheiro (% ao ano)", cor:C.roxo, v:vs.map(function(v){ var x = por[v].ivs; return x.reduce(function(s, y){ return s + y; }, 0) / x.length; })}], fy:function(v){ return num(v, 0) + "%"; }}; }); },
      valorTxt:function(f){ var v = f.series[0].v; return v.length ? "Mais curto: " + vol(v[0]) : "sem dado"; },
      texto:"A volatilidade que as opções embutem em cada vencimento, no preço de exercício mais perto do preço de agora. Curva subindo é o normal; vencimentos curtos mais caros que os longos mostram medo no curto prazo."}),
    FOTO({id:"iv-sorriso", lugar:["Mercado", "Volume e derivativos", "Opções"], nome:"Sorriso da volatilidade (vencimento de cerca de 30 dias)", fmt:vol, fonteTxt:"API pública da Deribit (opções de bitcoin), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return opcoes().then(function(O){ var alvo = Date.now() + 30 * 864e5, vs = {}; O.forEach(function(o){ vs[o.venc] = 1; }); var venc = Object.keys(vs).map(Number).sort(function(a, b){ return Math.abs(a - alvo) - Math.abs(b - alvo); })[0];
        var L = O.filter(function(o){ return o.venc === venc && o.iv && o.strike > o.spot * .5 && o.strike < o.spot * 1.8 && ((o.tipo === "C") === (o.strike >= o.spot)); }).sort(function(a, b){ return a.strike - b.strike; });
        return {cats:L.map(function(o){ return num(o.strike / 1000, o.strike % 1000 ? 1 : 0) + " mil"; }), linha:true, titulo:"Vencimento de " + rotVenc(venc), series:[{nome:"Volatilidade implícita (% ao ano), vencimento de " + rotVenc(venc), cor:C.roxo, v:L.map(function(o){ return o.iv; })}], fy:function(v){ return num(v, 0) + "%"; }}; }); },
      valorTxt:function(f){ return f.titulo || "sem dado"; },
      texto:"A volatilidade implícita em cada preço de exercício de um mesmo vencimento, perto de 30 dias (puts abaixo do preço, calls acima). O lado mais alto mostra o medo do mercado: puts caras, medo de queda; calls caras, corrida para a alta."}),
    FOTO({id:"opcoes-negociadas", lugar:["Mercado", "Volume e derivativos", "Opções"], nome:"Preços de exercício mais negociados nas últimas 24 horas (Deribit)", fmt:btc0, fonteTxt:"API pública da Deribit (volume de 24 horas de cada opção), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return opcoes().then(function(O){ var por = {}; O.forEach(function(o){ por[o.strike] = por[o.strike] || [0, 0]; por[o.strike][o.tipo === "C" ? 0 : 1] += o.vol; });
        var ks = Object.keys(por).map(Number).sort(function(a, b){ return (por[b][0] + por[b][1]) - (por[a][0] + por[a][1]); }).slice(0, 15).sort(function(a, b){ return a - b; });
        return {cats:ks.map(function(k){ return num(k / 1000, k % 1000 ? 1 : 0) + " mil"; }), pilha:true, series:[{nome:"Calls (BTC)", cor:C.verde, v:ks.map(function(k){ return por[k][0]; })}, {nome:"Puts (BTC)", cor:C.verm, v:ks.map(function(k){ return por[k][1]; })}], fy:function(v){ return num(v, 0); }}; }); },
      valorTxt:function(f){ var t = 0; f.series.forEach(function(s){ s.v.forEach(function(x){ t += x || 0; }); }); return num(t, 0) + " BTC nos 15 mais negociados"; },
      texto:"Os 15 preços de exercício com mais opções negociadas nas últimas 24 horas, somando os vencimentos, separados em calls e puts. Mostra onde está a atenção do mercado de opções hoje."}),

    /* ---------- Derivativos: CME contra ETFs ---------- */
    {id:"cme-etf-30d", nivel:2, lugar:["Mercado", "Futuros da CME", null], fonte:"bv", fonteTxt:COT_FONTE + "; saldo dos ETFs pela fonte da página de ETFs; cálculo do EB", nome:"Variação em 30 dias: CME contra ETFs", fmt:btcS, zero:true, destaque:0,
     linhas:function(d){ var oi = cme(d, "cot_oi"), dias = d.map(function(r){ return r[0]; }), E = {}; (estado.etfs || []).forEach(function(r){ E[r[0]] = r[1]; });
       function v30(get){ return dias.map(function(dd, i){ var a = get(dd, i); if(a == null) return null; var t = new Date(Date.parse(dd + "T00:00:00Z") - 30 * 864e5).toISOString().slice(0, 10), j = i; while(j > 0 && dias[j] > t) j--; for(var k = j; k >= Math.max(0, j - 10); k--){ var b = get(dias[k], k); if(b != null) return a - b; } return null; }); }
       return [{nome:"Open interest da CME, variação em 30 dias", cor:C.azul, v:v30(function(_, i){ return oi[i]; })}, {nome:"Saldo dos ETFs, variação em 30 dias", cor:C.ouro, v:v30(function(dd){ return E[dd] == null ? null : E[dd]; })}]; },
     texto:"Quanto o open interest do futuro da CME e o saldo dos ETFs à vista mudaram em 30 dias, em BTC. Quando os dois sobem juntos, muito do dinheiro novo dos ETFs pode ser arbitragem (comprado no ETF e vendido no futuro), não aposta na alta."},

    /* ---------- Rede, mempool e Lightning ---------- */
    BVC({id:"oferta-tipo", valorTxt:function(){ var u = ultimaLinha("oferta-tipo"); return u && u[4] != null ? "SegWit (bc1q): " + num(u[4], 1) + "%" : "sem dado"; }, lugar:["On-chain", "Oferta", null], nome:"Oferta por tipo de endereço", fmt:pct, pilha:true, min:0, max:100,
      bvd:[["p2pk_supply_share", "P2PK (chave exposta, o mais antigo)", "#a855f7"], ["p2pkh_supply_share", "P2PKH (começa com 1)", "#60a5fa"], ["p2sh_supply_share", "P2SH (começa com 3)", "#14b8a6"], ["p2wpkh_supply_share", "P2WPKH (bc1q, SegWit)", "#16a34a"], ["p2wsh_supply_share", "P2WSH (bc1q, SegWit de script)", "#fddd10"], ["p2tr_supply_share", "P2TR (bc1p, Taproot)", "#f97316"]],
      calc:function(d, c){ return this.bvd.map(function(s, j){ return {nome:s[1], cor:s[2], v:c(j)}; }); },
      texto:"Que parte do bitcoin em circulação está em cada tipo de endereço. Mostra a migração para formatos novos (SegWit e Taproot) e quanto ainda está em endereços antigos, com a chave pública à vista, os mais expostos a um computador quântico no futuro."}),
    BVC({id:"tx-faixa-taxa", valorTxt:function(){ var u = ultimaLinha("tx-faixa-taxa"); if(!u) return "sem dado"; var t = 0, b = 0; u.slice(1).forEach(function(v, j){ t += v || 0; if(j < 5) b += v || 0; }); return t ? num(b / t * 100, 0) + "% pagaram menos de 2 sat/vB" : "sem dado"; }, lugar:["On-chain", "Taxas", null], nome:"Transações por faixa de taxa", fmt:pct, pilha:true, min:0, max:100,
      bvd:[["fee_rate_under_0p1_sat_vb_tx_count", "Menos de 1 sat/vB", "#3f3f46"], ["fee_rate_0p1_to_0p25_sat_vb_tx_count", "", ""], ["fee_rate_0p25_to_0p5_sat_vb_tx_count", "", ""], ["fee_rate_0p5_to_1_sat_vb_tx_count", "", ""], ["fee_rate_1_to_2_sat_vb_tx_count", "1 a 2", "#60a5fa"], ["fee_rate_2_to_5_sat_vb_tx_count", "2 a 5", "#14b8a6"], ["fee_rate_5_to_10_sat_vb_tx_count", "5 a 10", "#16a34a"], ["fee_rate_10_to_25_sat_vb_tx_count", "10 a 25", "#fddd10"], ["fee_rate_25_to_50_sat_vb_tx_count", "25 a 50", "#f97316"], ["fee_rate_50_to_100_sat_vb_tx_count", "50 ou mais", "#f87171"], ["fee_rate_100_to_250_sat_vb_tx_count", "", ""], ["fee_rate_250_to_500_sat_vb_tx_count", "", ""], ["fee_rate_500_to_1k_sat_vb_tx_count", "", ""], ["fee_rate_over_1k_sat_vb_tx_count", "", ""]],
      calc:function(d, c){ var g = [[0, 1, 2, 3], [4], [5], [6], [7], [8], [9, 10, 11, 12, 13]], cols = this.bvd.map(function(_, j){ return c(j); });
        var tot = d.map(function(_, i){ var s = 0, ok = false; cols.forEach(function(v){ if(v[i] != null){ s += v[i]; ok = true; } }); return ok && s ? s : null; });
        var bvd = this.bvd; return g.map(function(ix){ var s0 = bvd[ix[0]]; return {nome:s0[1], cor:s0[2], v:d.map(function(_, i){ if(!tot[i]) return null; var s = 0; ix.forEach(function(j){ s += cols[j][i] || 0; }); return s / tot[i] * 100; })}; }); },
      texto:"Que parte das transações de cada dia pagou cada faixa de taxa, em satoshis por byte virtual. Mostra quanto a rede está disputada: com a fila vazia, quase tudo passa pagando menos de 2 sat/vB."}),
    APIM({id:"mempool-tamanho", lugar:["On-chain", "Mempool e Lightning", null], nome:"Tamanho da fila de transações (mempool)", fmt:mvb, fonteTxt:"API pública do mempool.space (estatísticas da fila), lida pelo seu navegador; média de cada dia pelo EB",
      carga:function(jan){ return mempoolStats(jan).then(function(L){ var por = {}; L.forEach(function(x){ var d = diaDe(x.added * 1000), s = 0; (x.vsizes || []).forEach(function(v){ s += v; }); por[d] = por[d] || [0, 0]; por[d][0] += s / 1e6; por[d][1]++; }); var M = {}; for(var d in por) M[d] = por[d][0] / por[d][1]; return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Tamanho médio da fila no dia (milhões de vbytes)", cor:C.ouro, v:c(0)}]; },
      texto:"Quanto espaço as transações à espera de um bloco ocupam, em média no dia, em milhões de bytes virtuais. Cada bloco leva cerca de 1 milhão: uma fila de 30 MvB precisa de uns 30 blocos (5 horas) para esvaziar, se ninguém mandar mais nada."}),
    APIM({id:"mempool-faixas", valorTxt:function(){ var u = ultimaLinha("mempool-faixas"); if(!u) return "sem dado"; var t = 0; u.slice(1).forEach(function(v){ t += v || 0; }); return "Fila: " + mvb(t); }, lugar:["On-chain", "Mempool e Lightning", null], nome:"Fila por faixa de taxa", fmt:mvb, pilha:false, fonteTxt:"API pública do mempool.space (estatísticas da fila), lida pelo seu navegador; média de cada dia pelo EB",
      carga:function(jan){ return mempoolStats(jan).then(function(L){ var por = {}; L.forEach(function(x){ var d = diaDe(x.added * 1000), g = MPG.map(function(){ return 0; }); (x.vsizes || []).forEach(function(v, i){ var f = MPF[i] || 0; MPG.forEach(function(G, k){ if(f >= G[1] && f < G[2]) g[k] += v / 1e6; }); }); if(!por[d]) por[d] = {n:0, g:MPG.map(function(){ return 0; })}; por[d].n++; g.forEach(function(v, k){ por[d].g[k] += v; }); });
        return Object.keys(por).sort().map(function(d){ return [d].concat(por[d].g.map(function(v){ return v / por[d].n; })); }); }); },
      calc:function(d, c){ return MPG.map(function(G, j){ return {nome:G[0] + (j ? " sat/vB" : ""), cor:G[3], v:c(j)}; }); },
      texto:"A fila do mempool separada pela taxa que cada transação oferece, em milhões de bytes virtuais, média do dia. As faixas de cima entram primeiro; o que fica na faixa de menos de 1 sat/vB pode esperar dias."}),
    APIM({id:"ln-capacidade", lugar:["On-chain", "Mempool e Lightning", null], nome:"Capacidade da Lightning Network", fmt:btc0, fonteTxt:"API pública do mempool.space e, depois de 30/08/2026, do mempool.emzy.de (estatísticas da Lightning), lida pelo seu navegador; só canais públicos",
      carga:function(){ return lightning().then(function(L){ var M = {}; L.forEach(function(x){ if(x.total_capacity > 1e11) M[diaDe(x.added * 1000)] = x.total_capacity / 1e8; }); return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Capacidade dos canais públicos (BTC)", cor:C.ouro, v:c(0)}]; },
      texto:"Quanto bitcoin está travado nos canais públicos da Lightning Network, a rede de pagamentos rápidos em cima do bitcoin. Canais privados não aparecem, então é um piso do tamanho real."}),
    APIM({id:"ln-canais", lugar:["On-chain", "Mempool e Lightning", null], nome:"Canais e nós da Lightning", fmt:qtd, destaque:0, fonteTxt:"API pública do mempool.space e, depois de 30/08/2026, do mempool.emzy.de (estatísticas da Lightning), lida pelo seu navegador; só canais e nós públicos",
      carga:function(){ return lightning().then(function(L){ var C1 = {}, N = {}; L.forEach(function(x){ if(!(x.total_capacity > 1e11) || !x.channel_count) return; var d = diaDe(x.added * 1000); C1[d] = x.channel_count; N[d] = (x.tor_nodes || 0) + (x.clearnet_nodes || 0) + (x.clearnet_tor_nodes || 0) + (x.unannounced_nodes || 0); }); return juntaDias([C1, N]); }); },
      calc:function(d, c){ return [{nome:"Canais públicos", cor:C.ouro, v:c(0)}, {nome:"Nós", cor:C.azul, v:c(1)}]; },
      texto:"Quantos canais e quantos nós a Lightning tem, contando os públicos. Menos canais com mais capacidade mostra a rede se concentrando em nós maiores."}),
    APIM({id:"ln-canal-medio", lugar:["On-chain", "Mempool e Lightning", null], nome:"Tamanho médio dos canais da Lightning", fmt:btcq, fonteTxt:"API pública do mempool.space e, depois de 30/08/2026, do mempool.emzy.de (estatísticas da Lightning), lida pelo seu navegador; cálculo do EB",
      carga:function(){ return lightning().then(function(L){ var M = {}; L.forEach(function(x){ if(x.channel_count && x.total_capacity > 1e11) M[diaDe(x.added * 1000)] = x.total_capacity / 1e8 / x.channel_count; }); return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Capacidade ÷ canais (BTC)", cor:C.ouro, v:c(0)}]; },
      texto:"O tamanho médio de um canal público da Lightning, em BTC. Canais maiores aguentam pagamentos maiores e mostram empresas e corretoras usando a rede."}),

    /* ---------- Oferta ---------- */
    BVM({id:"lth-variacao", nivel:2, lugar:["On-chain", "Longo e curto prazo", null], nome:"Variação da oferta de longo prazo em 30 dias", fmt:btcS, barras:true, zero:true, bvd:[["lth_supply_delta_1m", "Longo prazo, variação em 30 dias (BTC)", C.verde]],
      texto:"Quanto a oferta de quem segura há 155 dias ou mais cresceu ou encolheu no último mês. Subindo, as moedas envelhecem nas mãos de quem guarda (acumulação); caindo, os antigos estão vendendo (distribuição), o que costuma acontecer nos topos e nas capitulações."}),
    BVM({id:"sth-variacao", nivel:2, lugar:["On-chain", "Longo e curto prazo", null], nome:"Variação da oferta de curto prazo em 30 dias", fmt:btcS, barras:true, zero:true, bvd:[["sth_supply_delta_1m", "Curto prazo, variação em 30 dias (BTC)", C.verm]],
      texto:"O espelho da variação do longo prazo: quanto a oferta de quem comprou nos últimos 155 dias mudou no mês. Cresce quando moedas antigas trocam de mãos e encolhe quando os novatos seguram até virar longo prazo."}),
    BVM({id:"oferta-1a", nivel:2, lugar:["On-chain", "Idade das moedas", null], nome:"Oferta parada há 1 ano ou mais", fmt:pct, bvd:[[["age_1y_to_18m_supply_share", "age_18m_to_2y_supply_share", "age_2y_to_3y_supply_share", "age_3y_to_4y_supply_share", "age_4y_to_5y_supply_share", "age_5y_to_6y_supply_share", "age_6y_to_7y_supply_share", "age_7y_to_8y_supply_share", "age_8y_to_10y_supply_share", "age_10y_to_12y_supply_share", "age_12y_to_15y_supply_share", "age_over_15y_supply_share"], "Parado há 1 ano ou mais (% da oferta)", C.verde]],
      texto:"Que parte de todo o bitcoin não se mexe há pelo menos um ano. Sobe nos mercados de baixa, quando quem guarda não vende, e cai nas altas, quando moedas antigas voltam ao mercado. Recordes dessa linha apareceram perto dos fundos."}),
    BVM({id:"oferta-guardada", nivel:2, lugar:["On-chain", "Idade das moedas", null], nome:"Moedas guardadas ou perdidas", fmt:btcm, bvd:[["hodled_or_lost_supply", "Guardadas ou perdidas (BTC)", C.ouro]],
      texto:"A parte da oferta que, pela conta da liveliness (quanto as moedas já se mexeram na vida delas), está guardada há muito tempo ou perdida de vez. Crescendo, o mercado guarda; caindo, as moedas antigas voltam a circular."}),
    BVC({id:"hodlers-variacao", nivel:2, lugar:["On-chain", "Idade das moedas", null], nome:"Variação das moedas guardadas em 30 dias", fmt:btcS, barras:true, zero:true, antes:35, bvd:[["hodled_or_lost_supply", "Guardadas ou perdidas", C.ouro]],
      calc:function(d, c){ return [{nome:"Variação em 30 dias (BTC)", cor:C.ouro, v:dif(c(0), 30)}]; },
      texto:"Quanto a oferta guardada ou perdida mudou nos últimos 30 dias. Positivo: os holders estão juntando; negativo: estão gastando. É a nossa versão do \"hodler net position change\"."}),
    BVC({id:"cdd-ajustado", nivel:2, destaque:0, lugar:["On-chain", "Idade das moedas", null], nome:"Moedas-dia destruídas ajustadas pela oferta", fmt:quatro, bvd:[["coindays_destroyed_sum_24h", "CDD", C.ouro], ["circulating_supply", "Oferta", C.cinza]],
      calc:function(d, c){ var v = razaoV(c(0), c(1)); return [{nome:"CDD ÷ oferta (média de 30 dias)", cor:C.ouro, v:media(v, 30)}, {nome:"Do dia", cor:C.cinza, v:v, fina:true}]; },
      texto:"As moedas-dia destruídas (moedas antigas se mexendo, pesadas pelo tempo que ficaram paradas) divididas pela oferta em circulação, para comparar épocas com quantidades diferentes de bitcoin. Picos mostram moedas muito antigas voltando ao mercado."}),

    /* ---------- Lucro e prejuízo ---------- */
    BVM({id:"lucro-relativo", nivel:2, lugar:["On-chain", "Lucro e prejuízo", "Não realizado"], nome:"Lucro e prejuízo não realizados em % do valor de mercado", fmt:pct, bvd:[["unrealized_profit", "Lucro não realizado", C.verde, 0, 100, "market_cap"], ["unrealized_loss", "Prejuízo não realizado", C.verm, 0, 100, "market_cap"]],
      texto:"Quanto lucro e quanto prejuízo estão parados nas carteiras (cada moeda pelo preço em que se mexeu da última vez contra o preço de hoje), em % do valor de mercado. Prejuízo acima do lucro só aconteceu nos mercados de baixa mais fundos."}),
    BVC({id:"sth-lp", nivel:2, lugar:["On-chain", "Lucro e prejuízo", "Não realizado"], nome:"Curto prazo: moedas no lucro sobre moedas no prejuízo", fmt:dois, bvd:[["sth_supply_in_profit", "No lucro", C.verde], ["sth_supply_in_loss", "No prejuízo", C.verm]],
      faixas:[[null, 1, "rgba(248,113,113,.10)", "Mais novatos no prejuízo"], [1, null, "rgba(22,163,74,.06)", "Mais novatos no lucro"]],
      calc:function(d, c){ return [{nome:"Lucro ÷ prejuízo do curto prazo", cor:C.ouro, v:razaoV(c(0), c(1))}]; },
      texto:"Quantas moedas de quem comprou nos últimos 155 dias estão no lucro para cada uma no prejuízo. Abaixo de 1, a maioria dos novatos está no vermelho; a volta para cima de 1 costuma marcar o fim de uma correção."}),
    BVC({id:"rpv", nivel:2, destaque:0, lugar:["On-chain", "Lucro e prejuízo", "Realizado"], nome:"Lucro realizado sobre a capitalização realizada (RPV)", fmt:pct2, antes:7, bvd:[["realized_profit_sum_24h", "Lucro realizado do dia", C.ouro], ["realized_cap", "Capitalização realizada", C.cinza]],
      calc:function(d, c){ var r = razaoV(c(0), c(1), 100); return [{nome:"Média de 7 dias", cor:C.ouro, v:media(r, 7)}, {nome:"Do dia", cor:C.cinza, v:r, fina:true}]; },
      texto:"O lucro que o mercado embolsou no dia, em % de tudo o que foi pago pelo bitcoin (a capitalização realizada), na média de 7 dias. Picos aparecem quando muita gente realiza lucro grande ao mesmo tempo, o que aconteceu perto dos topos."}),
    BVC({id:"nrpl-mcap", nivel:2, destaque:0, lugar:["On-chain", "Lucro e prejuízo", "Realizado"], nome:"Resultado realizado em % do valor de mercado (média de 30 dias)", fmt:pct2, zero:true, antes:30, bvd:[["net_realized_pnl_sum_24h", "Lucro menos prejuízo realizados do dia", C.ouro], ["market_cap", "Valor de mercado", C.cinza]],
      calc:function(d, c){ var r = razaoV(c(0), c(1), 100); return [{nome:"Média de 30 dias", cor:C.ouro, v:media(r, 30)}, {nome:"Do dia", cor:C.cinza, v:r, fina:true}]; },
      texto:"O lucro menos o prejuízo realizados no dia, em % do valor de mercado, na média de 30 dias, para comparar épocas com preços muito diferentes. Negativo forte: capitulação, gente vendendo no prejuízo."}),
    BVM({id:"volume-lucro-pct", nivel:2, lugar:["On-chain", "Lucro e prejuízo", "Realizado"], nome:"% do bitcoin gasto que saiu no lucro", fmt:pct, min:0, max:100, bvd:[["transfer_volume_in_profit_sum_24h", "Gasto no lucro (% do gasto no dia)", C.ouro, 0, 100, "transfer_volume_sum_24h"]],
      faixas:[[null, 50, "rgba(248,113,113,.10)", "Mais gasto no prejuízo"]],
      texto:"De todo o bitcoin que se mexeu no dia, que parte saiu com lucro em relação ao preço da última vez que se mexeu. Abaixo de 50%, o mercado entrega mais moedas no prejuízo do que no lucro."}),

    /* ---------- Ciclo ---------- */
    BVC({id:"mvrv-extremos", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"MVRV e bandas de desvio extremo", fmt:dois, tudo:true, bvd:[["mvrv", "MVRV", C.ouro]],
      calc:function(d, c){ var v = c(0), i0 = ini2011(d), m = mediaAcum(v, i0), s = desvioAcum(v, i0); return [{nome:"MVRV", cor:C.ouro, v:v}, {nome:"Média + 1 desvio", cor:C.verm, v:banda(m, s, 1), fina:true}, {nome:"Média + 0,5 desvio", cor:"#f97316", v:banda(m, s, .5), fina:true}, {nome:"Média de todo o histórico (desde 2011)", cor:C.cinza, v:m, fina:true}, {nome:"Média − 0,5 desvio", cor:C.azul, v:banda(m, s, -.5), fina:true}, {nome:"Média − 1 desvio", cor:C.verde, v:banda(m, s, -1), fina:true}]; },
      texto:"O MVRV com a régua de todo o histórico: a média de tudo desde 2011 até cada dia, e as faixas a meio e a um desvio-padrão dela (os primeiros meses de 2010, quando a capitalização realizada ainda se formava, ficam fora da conta). Acima de +1 desvio, lucro não realizado fora do normal, típico dos topos; abaixo de −1 desvio, prejuízo fora do normal, típico dos fundos. Como a média e o desvio usam todo o passado, as faixas mudam devagar."}),
    BVC({id:"puell-extremos", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Puell e bandas de desvio extremo", fmt:dois, zero:true, antes:1470, bvd:[["puell_multiple", "Puell", C.ouro]],
      calc:function(d, c){ var v = media(c(0), 7).map(function(x){ return x == null ? null : x - 1; }), m = media(v, 1460), s = desvio(v, 1460); return [{nome:"Puell − 1 (média de 7 dias)", cor:C.ouro, v:v}, {nome:"Média de 4 anos + 1 desvio", cor:C.verm, v:banda(m, s, 1), fina:true}, {nome:"Média de 4 anos", cor:C.cinza, v:m, fina:true}, {nome:"Média de 4 anos − 0,8 desvio", cor:C.verde, v:banda(m, s, -.8), fina:true}]; },
      texto:"O Múltiplo de Puell (receita dos mineradores contra a média de 1 ano) menos 1, na média de 7 dias: zero é a receita igual à do último ano. As faixas são a média de 4 anos mais 1 desvio e menos 0,8 desvio (o lado de baixo é mais estreito porque o Puell cai menos do que sobe). Fora delas, a receita dos mineradores está fora do normal: muito alta perto dos topos, apertada perto dos fundos."}),
    BVC({id:"asopr-extremos", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"aSOPR e bandas de desvio extremo", fmt:quatro, antes:1500, bvd:[["adjusted_sopr_24h", "aSOPR", C.ouro]],
      calc:function(d, c){ var v = mme(c(0), 30), m = media(v, 1460), s = desvio(v, 1460); return [{nome:"aSOPR, média exponencial de 30 dias", cor:C.ouro, v:v}, {nome:"Média de 4 anos + 1 desvio", cor:C.verm, v:banda(m, s, 1), fina:true}, {nome:"Média de 4 anos", cor:C.cinza, v:m, fina:true}, {nome:"Média de 4 anos − 1 desvio", cor:C.verde, v:banda(m, s, -1), fina:true}]; },
      texto:"O aSOPR (lucro de quem vende) na média exponencial de 30 dias, com faixas de 1 desvio em volta da média de 4 anos. Acima da faixa, realização de lucro fora do normal; abaixo, venda no prejuízo fora do normal, a cara das capitulações."}),
    BVC({id:"rr-extremos", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Reserve Risk (múltiplo de 1 ano) e bandas de desvio extremo", fmt:dois, antes:1830, bvd:[["reserve_risk", "Reserve Risk", C.ouro]],
      calc:function(d, c){ var v = razaoV(c(0), media(c(0), 365)), m = media(v, 1460), s = desvio(v, 1460); return [{nome:"Reserve Risk ÷ média de 1 ano", cor:C.ouro, v:v}, {nome:"Média de 4 anos + 1 desvio", cor:C.verm, v:banda(m, s, 1), fina:true}, {nome:"Média de 4 anos", cor:C.cinza, v:m, fina:true}, {nome:"Média de 4 anos − 1 desvio", cor:C.verde, v:banda(m, s, -1), fina:true}]; },
      texto:"O Reserve Risk dividido pela média dele no último ano: mostra se a convicção dos holders de longo prazo, contra o preço, está fora do normal do ano. As faixas são a média de 4 anos mais e menos 1 desvio. Acima da faixa de cima, preço caro para a convicção; abaixo da de baixo, os antigos seguram muito mesmo com o preço baixo."}),
    BVC({id:"extremos-confluencia", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Confluência dos extremos de ciclo (MVRV, aSOPR, Puell e Reserve Risk)", fmt:dois, zero:true, tudo:true, min:-4, max:4,
      bvd:[["mvrv", "MVRV", C.ouro], ["adjusted_sopr_24h", "aSOPR", C.azul], ["puell_multiple", "Puell", C.roxo], ["reserve_risk", "Reserve Risk", C.verm]],
      faixas:[[null, -2, "rgba(22,163,74,.14)", "Dois ou mais no extremo de baixo"], [2, null, "rgba(248,113,113,.14)", "Dois ou mais no extremo de cima"]],
      calc:function(d, c){ var e = extremos(d, c), soma = e.mvrv.map(function(_, i){ var t = 0, q = 0; [e.mvrv, e.asopr, e.puell, e.rr].forEach(function(v){ if(v[i] != null){ t += v[i]; q++; } }); return q === 4 ? t : null; });
        return [{nome:"Soma dos quatro sinais (média exponencial de 7 dias)", cor:C.ouro, v:mme(soma, 7)}]; },
      texto:"Junta os quatro gráficos de bandas de desvio extremo (MVRV, aSOPR, Puell e Reserve Risk). Cada um vale +1 quando está acima da faixa de cima, −1 abaixo da de baixo e 0 no meio; a linha é a soma, na média exponencial de 7 dias, de −4 a +4. Quanto mais indicadores no mesmo extremo ao mesmo tempo, mais a leitura se parece com as de topo (positivo) ou de fundo (negativo) dos ciclos passados."}),
    BVC({id:"inflexao-lucro", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Ponto de inflexão: oferta em lucro", fmt:pp, barras:true, zero:true, antes:130, bvd:[["supply_in_profit_share", "Oferta em lucro", C.ouro]],
      calc:function(d, c){ return [{nome:"Variação em 30 dias da oferta em lucro (média exponencial de 90 dias)", cor:C.ouro, v:dif(mme(c(0), 90), 30)}]; },
      texto:"A parte da oferta no lucro, suavizada pela média exponencial de 90 dias, comparada com 30 dias antes, em pontos percentuais. Verde: a lucratividade do mercado está melhorando; vermelho: piorando. A troca de cor marca o ponto de inflexão."}),
    BVC({id:"inflexao-aviv", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Ponto de inflexão: AVIV", fmt:dois, antes:400, bvd:[["aviv", "AVIV", C.ouro]],
      calc:function(d, c){ var v = c(0); return [{nome:"Média de 30 dias", cor:C.ouro, v:media(v, 30)}, {nome:"Média de 365 dias", cor:C.azul, v:media(v, 365)}]; },
      marcas:function(rows){ var out = [], ant = null; rows.forEach(function(r, i){ if(r.a0 == null || r.a1 == null) return; var s = r.a0 > r.a1; if(ant !== null && s !== ant) out.push({i:i, k:"a0", c:s ? "#16a34a" : "#f87171", f:s ? "^" : "v", r:6}); ant = s; }); return out; },
      texto:"O AVIV (preço contra o custo das moedas ativas) em médias de 30 e de 365 dias. Cruzamentos para cima marcaram a saída dos mercados de baixa; para baixo, a perda de força das altas."}),
    BVC({id:"inflexao-nupl", nivel:2, destaque:0, lugar:["On-chain", "Indicadores", null], nome:"Ponto de inflexão: NUPL", fmt:pct, antes:400, bvd:[["nupl", "NUPL", C.ouro]],
      calc:function(d, c){ var v = vezes(c(0), 100); return [{nome:"Média de 30 dias", cor:C.ouro, v:media(v, 30)}, {nome:"Média de 365 dias", cor:C.azul, v:media(v, 365)}]; },
      marcas:function(rows){ var out = [], ant = null; rows.forEach(function(r, i){ if(r.a0 == null || r.a1 == null) return; var s = r.a0 > r.a1; if(ant !== null && s !== ant) out.push({i:i, k:"a0", c:s ? "#16a34a" : "#f87171", f:s ? "^" : "v", r:6}); ant = s; }); return out; },
      texto:"O lucro não realizado líquido do mercado (NUPL, em % do valor de mercado) em médias de 30 e de 365 dias. Quando a curta cruza a longa para cima, o lucro em papel volta a crescer; para baixo, começa a encolher. As setas marcam os cruzamentos."}),
    BVC({id:"topcap", lugar:["On-chain", "Indicadores", null], nome:"Modelo Top Cap", fmt:usd, log:true, tudo:true, bvd:[["price_close", "Preço", C.branco], ["market_cap", "Valor de mercado", C.cinza], ["circulating_supply", "Oferta", C.cinza]],
      calc:function(d, c){ var p = c(0), m = c(1), s = c(2), soma = 0, q = 0, tc = m.map(function(x, i){ if(x != null){ soma += x; q++; } return q && s[i] ? soma / q * 35 / s[i] : null; }); return [{nome:"Preço", cor:C.branco, v:p, fina:true}, {nome:"Top Cap (média histórica do valor de mercado × 35, por moeda)", cor:C.verm, v:tc}]; },
      texto:"Um modelo antigo de teto de ciclo: a média de todo o histórico do valor de mercado vezes 35, dividida pela oferta. O preço encostou nele nos topos de 2011, 2013 e 2017, mas ficou longe em 2021 e 2025. Serve de referência histórica."}),
    APIM({id:"ciclo-sinais", pro:true, destaque:0, lugar:["Modelos EB", "Leituras do EB", null], nome:"Sinais de fundo, de topo e de recuperação acesos", fmt:de8, min:0, max:8, fonteTxt:"Bitview (bitview.space), CC BY 4.0; condições e cálculo do EB (página Ciclo)",
      carga:function(){ return uma("ciclo", function(){ return getJ(EB.raiz + "painel/ciclo.json?d=" + new Date().toISOString().slice(0, 10)); }).then(function(j){ var cs = j.cols || [], i = function(k){ return cs.indexOf(k); };
        return (j.serie || []).map(function(r){ return [r[i("d")], r[i("fundo")], r[i("topo")], r[i("rec")]]; }); }); },
      calc:function(d, c){ return [{nome:"Sinais de fundo acesos", cor:C.verde, v:c(0)}, {nome:"Sinais de topo acesos", cor:C.verm, v:c(1)}, {nome:"Sinais de recuperação acesos", cor:C.azul, v:c(2)}]; },
      valorTxt:function(){ var r = ultimaLinha("ciclo-sinais"); return r ? "Fundo " + r[1] + " · topo " + r[2] + " · recuperação " + r[3] + " (de 8)" : "sem dado"; },
      texto:"Quantas das 8 condições de fundo, das 8 de topo e das 8 de recuperação do mercado de baixa estavam acesas em cada dia desde 2011, com as regras da página Ciclo do EB (MVRV, preço contra as médias longas, Puell, lucro dos holders de curto e de longo prazo, SOPR, mineradores e técnicos semanais). Muitas acesas ao mesmo tempo apareceram nos fundos e nos topos dos ciclos passados."}),

    /* ---------- Stablecoins ---------- */
    APIM({id:"st-todas", lugar:["Mercado", "Stablecoins", null], nome:"Todas as stablecoins em dólar (DefiLlama)", fmt:usbi, fonteTxt:"API pública da DefiLlama (stablecoins atreladas ao dólar), lida pelo seu navegador",
      carga:function(){ return stTotal().then(function(M){ return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Em circulação (US$ bi)", cor:C.verde, v:c(0)}]; },
      texto:"Quanto dólar digital existe, somando todas as stablecoins atreladas ao dólar que a DefiLlama acompanha. É o dinheiro que já está dentro do mundo cripto, pronto para comprar."}),
    APIM({id:"st-variacao", lugar:["Mercado", "Stablecoins", null], nome:"Variação das stablecoins em 30 dias", fmt:usbiS, barras:true, zero:true, fonteTxt:"API pública da DefiLlama, lida pelo seu navegador; cálculo do EB",
      carga:function(){ return stTotal().then(function(M){ return juntaDias([M]); }); },
      calc:function(d, c){ return [{nome:"Variação em 30 dias (US$ bi)", cor:C.verde, v:dif(c(0), 30)}]; },
      texto:"Quanto dinheiro em stablecoin entrou ou saiu do mercado nos últimos 30 dias. Emissão forte costuma vir antes ou junto das altas; resgates líquidos, nas quedas."}),
    APIM({id:"st-variacao-pct", lugar:["Mercado", "Stablecoins", null], nome:"Variação das stablecoins em 30 dias (%)", fmt:sinal, barras:true, zero:true, fonteTxt:"API pública da DefiLlama, lida pelo seu navegador; cálculo do EB",
      carga:function(){ return stTotal().then(function(M){ return juntaDias([M]); }); },
      calc:function(d, c){ var v = c(0); return [{nome:"Variação em 30 dias (%)", cor:C.verde, v:v.map(function(x, i){ return i >= 30 && x != null && v[i - 30] >= 2 ? (x / v[i - 30] - 1) * 100 : null; })}]; },
      texto:"A mesma variação de 30 dias das stablecoins, em % do total de 30 dias antes. Em porcentagem dá para comparar épocas com totais muito diferentes: o mesmo valor em dólares pesa menos hoje do que quando o mercado de stablecoins era menor."}),
    APIM({id:"ssr-oscilador", nivel:2, lugar:["Mercado", "Stablecoins", null], nome:"Oscilador do SSR", fmt:dois, zero:true, fonteTxt:"Bitview (valor de mercado, CC BY 4.0) e DefiLlama (stablecoins), lidos pelo seu navegador; cálculo do EB",
      carga:function(){ return Promise.all([stTotal(), bvMapa("market_cap", 0)]).then(function(r){ return juntaDias(r); }); },
      calc:function(d, c){ var ssr = razaoV(c(1), vezes(c(0), 1e9)), x = media(ssr, 200), m = media(x, 200), s = desvio(x, 200); return [{nome:"Média de 200 dias do SSR, em desvios dentro das bandas de Bollinger (200, 2)", cor:C.ouro, v:x.map(function(y, i){ return y == null || m[i] == null || !s[i] ? null : (y - m[i]) / s[i]; })}]; },
      faixas:[[null, -2, "rgba(22,163,74,.12)", "Abaixo da banda de baixo"], [2, null, "rgba(248,113,113,.10)", "Acima da banda de cima"]],
      texto:"O SSR é o valor de mercado do bitcoin dividido pelo total de stablecoins. O oscilador pega a média de 200 dias do SSR e mede onde ela está dentro das próprias bandas de Bollinger (200 dias, 2 desvios): −2 e +2 são as bordas das bandas. Valores baixos mostram muito dólar digital parado perto do bitcoin, com poder de compra alto."}),
    FOTO({id:"st-participacao", lugar:["Mercado", "Stablecoins", null], nome:"Participação de cada stablecoin", fmt:pct, fonteTxt:"API pública da DefiLlama (stablecoins atreladas ao dólar), lida pelo seu navegador",
      carga:function(){ return uma("stp", function(){ return getJ("https://stablecoins.llama.fi/stablecoins?includePrices=false"); }).then(function(j){ var L = (j.peggedAssets || []).filter(function(a){ return a.pegType === "peggedUSD" && a.circulating && a.circulating.peggedUSD; }).map(function(a){ return [a.symbol, a.circulating.peggedUSD]; }).sort(function(a, b){ return b[1] - a[1]; });
        var tot = L.reduce(function(s, a){ return s + a[1]; }, 0), top = L.slice(0, 8), resto = L.slice(8).reduce(function(s, a){ return s + a[1]; }, 0);
        return {cats:top.map(function(a){ return a[0]; }).concat(["Outras"]), series:[{nome:"% do total de stablecoins em dólar", cor:C.verde, v:top.map(function(a){ return a[1] / tot * 100; }).concat([resto / tot * 100])}], dica:top.map(function(a){ return "US$ " + num(a[1] / 1e9, 1) + " bi"; }).concat(["US$ " + num(resto / 1e9, 1) + " bi"]), fy:function(v){ return num(v, 0) + "%"; }}; }); },
      valorTxt:function(f){ return f.cats.length ? f.cats[0] + ": " + num(f.series[0].v[0], 1) + "%" : "sem dado"; },
      texto:"Que parte do total de stablecoins em dólar cada uma tem hoje. O USDT domina há anos; a fatia do USDC e das novas mostra a concorrência e a regulação mudando o mercado."})
  ];
  /* Onde cada métrica fica no menu, como no Glassnode Studio: [seção, pasta, subpasta] */
  var LUGAR = {"mvrv": ["Modelos EB", "Escala de Richter", null], "custos": ["Modelos EB", "Escala de Richter", null], "tempo-zona": ["Modelos EB", "Escala de Richter", null], "mvrv-pct": ["Modelos EB", "Escala de Richter", null], "osc": ["Modelos EB", "Leituras do EB", null], "tendencia": ["Modelos EB", "Leituras do EB", null], "viradas": ["Modelos EB", "Leituras do EB", null], "sharpe": ["Modelos EB", "Leituras do EB", null], "premio": ["Brasil", "Brasil", null], "btc-brl": ["Brasil", "Brasil", null], "queda-reais": ["Brasil", "Brasil", null], "btc-cdi": ["Brasil", "Brasil", null], "juros-br": ["Brasil", "Brasil", null], "juro-real-br": ["Brasil", "Brasil", null], "dolar": ["Brasil", "Brasil", null], "fundos-fluxo": ["Brasil", "Fundos brasileiros", null], "fundos-pl": ["Brasil", "Fundos brasileiros", null], "fundos-ranking": ["Brasil", "Fundos brasileiros", null], "fundos-pl-fundo": ["Brasil", "Fundos brasileiros", null], "velas": ["Mercado", "À vista", "Preço"], "queda": ["Mercado", "À vista", "Preço"], "mm200s": ["Mercado", "À vista", "Modelos de preço"], "pi": ["Mercado", "À vista", "Modelos de preço"], "lei": ["Mercado", "À vista", "Modelos de preço"], "mayer": ["Mercado", "À vista", "Modelos de preço"], "mm2a": ["Mercado", "À vista", "Modelos de preço"], "golden": ["Mercado", "À vista", "Modelos de preço"], "vol": ["Mercado", "À vista", "Volatilidade"], "rsi": ["Mercado", "À vista", "Técnica"], "macd": ["Mercado", "À vista", "Técnica"], "bollinger": ["Mercado", "À vista", "Técnica"], "bollinger-largura": ["Mercado", "À vista", "Técnica"], "medias-21-55": ["Mercado", "À vista", "Técnica"], "z200": ["Mercado", "À vista", "Técnica"], "cot": ["Mercado", "Futuros da CME", null], "cme-oi": ["Mercado", "Futuros da CME", null], "cme-alav": ["Mercado", "Futuros da CME", null], "cme-fundos": ["Mercado", "Futuros da CME", null], "cme-quem": ["Mercado", "Futuros da CME", null], "etf-fluxo": ["Mercado", "ETFs dos EUA", null], "etf-saldo": ["Mercado", "ETFs dos EUA", null], "etf-custo": ["Mercado", "ETFs dos EUA", null], "st-oferta": ["Mercado", "Stablecoins", null], "ssr": ["Mercado", "Stablecoins", null], "usdt-premio": ["Mercado", "Stablecoins", null], "juros-eua": ["Mercado", "Macro", null], "m2": ["Mercado", "Macro", null], "balanco": ["Mercado", "Macro", null], "liquidez": ["Mercado", "Macro", null], "juro-real-eua": ["Mercado", "Macro", null], "inflacao-eua": ["Mercado", "Macro", null], "pib-eua": ["Mercado", "Macro", null], "divida-eua": ["Mercado", "Macro", null], "bce": ["Mercado", "Macro", null], "juros-bce": ["Mercado", "Macro", null], "dxy": ["Mercado", "Mercado tradicional", null], "curva-eua": ["Mercado", "Mercado tradicional", null], "petroleo": ["Mercado", "Mercado tradicional", null], "euro": ["Mercado", "Mercado tradicional", null], "atividade": ["On-chain", "Endereços", null], "adocao": ["On-chain", "Endereços", null], "enderecos": ["On-chain", "Endereços", null], "novos": ["On-chain", "Endereços", null], "inteiros": ["On-chain", "Endereços", null], "baleias": ["On-chain", "Endereços", null], "realizado": ["On-chain", "Custo e valuation", "Preço realizado"], "rcv": ["On-chain", "Custo e valuation", "Preço realizado"], "rp-idades": ["On-chain", "Custo e valuation", "Preço realizado"], "bandas": ["On-chain", "Custo e valuation", "Preço realizado"], "zscore": ["On-chain", "Custo e valuation", "MVRV"], "sth-mvrv": ["On-chain", "Custo e valuation", "MVRV"], "lth-mvrv": ["On-chain", "Custo e valuation", "MVRV"], "delta": ["On-chain", "Custo e valuation", "Modelos on-chain"], "tmm": ["On-chain", "Custo e valuation", "Modelos on-chain"], "urpd": ["On-chain", "Custo e valuation", "Distribuição do custo"], "lucro": ["On-chain", "Lucro e prejuízo", "Oferta em lucro"], "nupl": ["On-chain", "Lucro e prejuízo", "Não realizado"], "lucro-prejuizo": ["On-chain", "Lucro e prejuízo", "Realizado"], "nrpl": ["On-chain", "Lucro e prejuízo", "Realizado"], "lp-razao": ["On-chain", "Lucro e prejuízo", "Realizado"], "sopr": ["On-chain", "Lucro e prejuízo", "SOPR"], "asopr": ["On-chain", "Lucro e prejuízo", "SOPR"], "oferta-coortes": ["On-chain", "Longo e curto prazo", null], "sopr-coortes": ["On-chain", "Longo e curto prazo", null], "nupl-coortes": ["On-chain", "Longo e curto prazo", null], "lucro-coortes": ["On-chain", "Longo e curto prazo", null], "ondas": ["On-chain", "Idade das moedas", null], "moedas-antigas": ["On-chain", "Idade das moedas", null], "cdd": ["On-chain", "Idade das moedas", null], "dormencia": ["On-chain", "Idade das moedas", null], "vida": ["On-chain", "Idade das moedas", null], "puell": ["On-chain", "Indicadores", null], "rhodl": ["On-chain", "Indicadores", null], "reserve-risk": ["On-chain", "Indicadores", null], "termocap": ["On-chain", "Indicadores", null], "nvt": ["On-chain", "Indicadores", null], "carteiras": ["On-chain", "Oferta", null], "taproot": ["On-chain", "Transações", null], "taxas-part": ["On-chain", "Taxas", null], "hashrate": ["On-chain", "Mineração", null], "dificuldade": ["On-chain", "Mineração", null], "pools": ["On-chain", "Mineração", null], "receita-min": ["On-chain", "Mineração", null], "hashprice": ["On-chain", "Mineração", null], "maxima": ["Mercado", "À vista", "Preço"], "dias-maxima": ["Mercado", "À vista", "Preço"], "retornos": ["Mercado", "À vista", "Desempenho"], "retornos-longos": ["Mercado", "À vista", "Desempenho"], "faixa-ano": ["Mercado", "À vista", "Desempenho"], "leis-potencia": ["Mercado", "À vista", "Modelos de preço"], "s2f-preco": ["Mercado", "À vista", "Modelos de preço"], "medias-moveis": ["Mercado", "À vista", "Modelos de preço"], "valor-mercado": ["Mercado", "À vista", "Valor de mercado"], "end-envio": ["On-chain", "Endereços", null], "end-reativados": ["On-chain", "Endereços", null], "end-total": ["On-chain", "Endereços", null], "end-faixas": ["On-chain", "Endereços", null], "end-saldo-medio": ["On-chain", "Endereços", null], "cap-realizada": ["On-chain", "Custo e valuation", "Preço realizado"], "realizado-mediano": ["On-chain", "Custo e valuation", "Preço realizado"], "preco-investido": ["On-chain", "Custo e valuation", "Preço realizado"], "mvrv-6m": ["On-chain", "Custo e valuation", "MVRV"], "precos-modelo": ["On-chain", "Custo e valuation", "Modelos on-chain"], "percentis-custo": ["On-chain", "Custo e valuation", "Distribuição do custo"], "densidade": ["On-chain", "Custo e valuation", "Distribuição do custo"], "oferta-lucro-btc": ["On-chain", "Lucro e prejuízo", "Oferta em lucro"], "capital-lucro": ["On-chain", "Lucro e prejuízo", "Oferta em lucro"], "faixas-lucro": ["On-chain", "Lucro e prejuízo", "Oferta em lucro"], "lucro-nao-realizado": ["On-chain", "Lucro e prejuízo", "Não realizado"], "volume-lucro": ["On-chain", "Lucro e prejuízo", "Realizado"], "resultado-coortes": ["On-chain", "Longo e curto prazo", null], "razao-coortes": ["On-chain", "Longo e curto prazo", null], "risco-coortes": ["On-chain", "Longo e curto prazo", null], "volume-coortes": ["On-chain", "Longo e curto prazo", null], "cdd-coortes": ["On-chain", "Longo e curto prazo", null], "dormencia-coortes": ["On-chain", "Longo e curto prazo", null], "oferta-jovem-antiga": ["On-chain", "Longo e curto prazo", null], "aviv": ["On-chain", "Indicadores", null], "exaustao": ["On-chain", "Indicadores", null], "risco-venda": ["On-chain", "Indicadores", null], "velocidade": ["On-chain", "Indicadores", null], "s2f": ["On-chain", "Indicadores", null], "circulante": ["On-chain", "Oferta", null], "inflacao-btc": ["On-chain", "Oferta", null], "queimado": ["On-chain", "Oferta", null], "patoshi": ["On-chain", "Oferta", null], "quantica": ["On-chain", "Oferta", null], "pagamentos": ["On-chain", "Transações", null], "volume-transf": ["On-chain", "Transações", null], "tx-vbytes": ["On-chain", "Transações", null], "taxas-total": ["On-chain", "Taxas", null], "taxa-media": ["On-chain", "Taxas", null], "inscricoes": ["On-chain", "Inscrições e Runes", null], "inscricoes-parte": ["On-chain", "Inscrições e Runes", null], "runes": ["On-chain", "Inscrições e Runes", null], "hash-value": ["On-chain", "Mineração", null], "hashrate-queda": ["On-chain", "Mineração", null], "blocos-dia": ["On-chain", "Mineração", null], "intervalo": ["On-chain", "Mineração", null], "tamanho-bloco": ["On-chain", "Mineração", null], "concentracao": ["On-chain", "Mineração", null], "utxos": ["On-chain", "UTXOs", null], "utxos-gastos": ["On-chain", "UTXOs", null], "gini": ["On-chain", "UTXOs", null], "precos-cointime": ["On-chain", "Cointime", null], "mvrv-cointime": ["On-chain", "Cointime", null], "oferta-ativa": ["On-chain", "Cointime", null], "investidor-produtor": ["On-chain", "Cointime", null], "inflacao-cointime": ["On-chain", "Cointime", null], "caps-cointime": ["On-chain", "Cointime", null]};
  /* Ordem das pastas no menu (seção › pasta), como a coluna da esquerda do Glassnode Studio */
  var PASTAS = [["Modelos EB","Escala de Richter"],["Modelos EB","Leituras do EB"],["Brasil","Brasil"],["Brasil","Fundos brasileiros"],
    ["Mercado","À vista"],["Mercado","Volume e derivativos"],["Mercado","Futuros da CME"],["Mercado","ETFs dos EUA"],["Mercado","Stablecoins"],["Mercado","Macro"],["Mercado","Mercado tradicional"],
    ["On-chain","Endereços"],["On-chain","Custo e valuation"],["On-chain","Lucro e prejuízo"],["On-chain","Longo e curto prazo"],["On-chain","Idade das moedas"],["On-chain","Indicadores"],
    ["On-chain","Oferta"],["On-chain","Transações"],["On-chain","Taxas"],["On-chain","Mempool e Lightning"],["On-chain","Inscrições e Runes"],["On-chain","Mineração"],["On-chain","UTXOs"],["On-chain","Cointime"]];
  var SUBS = ["Volume à vista","Futuros","Opções","Preço","Desempenho","Modelos de preço","Valor de mercado","Volatilidade","Técnica","Preço realizado","MVRV","Modelos on-chain","Distribuição do custo","Oferta em lucro","Não realizado","Realizado","SOPR"];
  (function(){
    var todas = [].concat.apply([], GRUPOS.map(function(g){ return g.itens; })).concat(MAIS).concat(NOVAS);
    var novos = PASTAS.map(function(p){ return {secao:p[0], nome:p[1], itens:[]}; });
    todas.forEach(function(m){
      var l = LUGAR[m.id] || m.lugar || ["On-chain", "Indicadores", null];
      m.secao = l[0]; m.pasta = l[1]; m.sub = l[2] || null;
      var g = novos.filter(function(x){ return x.secao === l[0] && x.nome === l[1]; })[0];
      if(!g){ g = {secao:l[0], nome:l[1], itens:[]}; novos.push(g); }
      g.itens.push(m);
    });
    novos.forEach(function(g){ g.itens.sort(function(a, b){ var sa = a.sub ? SUBS.indexOf(a.sub) : -1, sb = b.sub ? SUBS.indexOf(b.sub) : -1; return sa - sb; }); });
    GRUPOS = novos.filter(function(g){ return g.itens.length; });
  })();
  var SECOES = ["Modelos EB", "Brasil", "Mercado", "On-chain"];
  var TODAS = [].concat.apply([], GRUPOS.map(function(g){ return g.itens; }));
  var CORES_F = ["#fddd10", "#16a34a", "#60a5fa", "#f87171", "#c084fc", "#f97316", "#14b8a6", "#a3a3a3", "#e879f9", "#84cc16"];
  var EM_BREVE = ["Derivativos das corretoras: funding, juros em aberto, liquidações e opções", "Corretoras, entidades e baleias rotuladas (dependem de rótulos pagos)", "Fluxo e saldo de cada ETF (BlackRock, Fidelity e os outros)", "Mempool e Lightning com histórico", "ETFs de bitcoin da B3 e volume de cripto declarado à Receita"];
  var PERIODOS = [["1 ano",365],["2 anos",730],["4 anos",1461],["Tudo",0]];
  var estado = {m:TODAS[0], dias:1461, pro:false, essencial:false, conta:false, ess:[], on:[], rede:[], faixas:[], s:[], scols:[], sd:[], br:[], fundos:[], fundos2:[], nomesFundos:[], ranking:[], etf:[], etff:[], etfs:[], mensal:[], reais:[], mx:{}, bv:[], bvcols:[], bvPro:false, urpd:null, vir:[], virMeta:{}, bvd:{}, bvdErro:{}};

  // Séries públicas do site que, no EB Pro, ganham o gráfico com todo o histórico.
  function quantil(v, p){ var s = v.filter(function(x){ return x != null && isFinite(x); }).sort(function(a, b){ return a - b; }); return s.length ? s[Math.floor((s.length - 1) * p)] : null; }
  function mediana(v){ return quantil(v, .5); }
  /* o banco do Pro recebe o prêmio duas vezes por dia; os dias que só o arquivo público já tem entram no fim */
  function premioAteHoje(pro, pub){
    if(!pro || !pro.premio || !pro.premio.linhas.length) return pub;
    if(!pub || !pub.premio) return pro;
    var a = pro.premio, b = pub.premio, fim = a.linhas[a.linhas.length - 1][0];
    return {premio:{cols:a.cols, linhas:a.linhas.concat(b.linhas.filter(function(r){ return r[0] > fim; }).map(function(r){ return a.cols.map(function(c){ var i = b.cols.indexOf(c); return i < 0 ? null : r[i]; }); }))}};
  }
  function publicas(S, P, B){
    if(S && S.semanal){ estado.scols = S.cols; estado.s = S.semanal.filter(function(r){ return r[1] != null && r[1] > 0; }); estado.sd = S.diario || []; }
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
  function nomeCurto(n){
    n = String(n || "").replace(/FUNDO DE INVESTIMENTO.*$/i, "").replace(/\b(FI|FIF|FIM|MULTIMERCADO|RESPONSABILIDADE LIMITADA|RESP LIMITADA|CLASSE)\b/gi, "").replace(/\s+/g, " ").trim();
    var w = n.split(" ").filter(function(x){ return x && x !== "-"; }).slice(0, 4); while(w.length > 1 && /^(de|da|do|-)$/i.test(w[w.length - 1])) w.pop();
    return w.map(function(w){ return /^(BB|BTG|QR|BTC|XP)$/i.test(w) ? w.toUpperCase() : w.charAt(0) + w.slice(1).toLowerCase(); }).join(" ");
  }
  /* séries mensais (Bitcoin × CDI/IPCA/dólar, base 100) e macro (Banco Central, IBGE, FRED) */
  function mensais(P, T, M2){
    if(P && P.reais && P.reais.linhas){ estado.reais = P.reais.linhas; }
    var M = P && P.mensal; if(M && M.linhas){ var c = M.cols, ib = c.indexOf("btc_brl"), icd = c.indexOf("cdi"), id = c.indexOf("dolar"), ii = c.indexOf("ipca");
      var b0 = null, d0 = null, cdi = 100, ip = 100;
      estado.mensal = M.linhas.map(function(r, k){
        if(b0 == null){ b0 = r[ib]; d0 = r[id]; }
        if(k > 0){ cdi *= 1 + (Number(r[icd]) || 0) / 100; if(r[ii] != null) ip *= 1 + Number(r[ii]) / 100; }
        return [r[0], b0 ? r[ib] / b0 * 100 : null, cdi, d0 ? r[id] / d0 * 100 : null, r[ii] != null || k === 0 ? ip : null, r[ib]];
      });
    }
    var X = T && T.macro; if(X){
      function junta(chaves){ var por = {}; chaves.forEach(function(k, j){ (X[k] || []).forEach(function(p){ var r = por[p.d] = por[p.d] || [p.d].concat(chaves.map(function(){ return null; })); r[j + 1] = p.v; }); });
        return Object.keys(por).sort().map(function(d){ return por[d]; }); }
      ["selic+ipca12", "dolar", "fed+us10y", "m2", "balanco", "dxy", "juro_real_eua+infl_esp_eua", "liquidez", "juro_real+ipca_esp"].forEach(function(k){ estado.mx[k] = junta(k.split("+")); });
    }
    /* painel/macro.json (scripts/macro_mais.py): {series:{chave:[[data, valor], ...]}} */
    var Y = M2 && M2.series; if(Y){
      function junta2(chaves){ var por = {}; chaves.forEach(function(k, j){ (Y[k] || []).forEach(function(p){ var r = por[p[0]] = por[p[0]] || [p[0]].concat(chaves.map(function(){ return null; })); r[j + 1] = p[1]; }); });
        return Object.keys(por).sort().map(function(d){ return por[d]; }); }
      ["cpi+nucleo_cpi", "pib_eua", "divida_pib", "bce_balanco", "bce_juro+fed_s", "us2y+us10y_s+curva", "petroleo", "euro"].forEach(function(k){ estado.mx[k] = junta2(k.split("+")); });
    }
  }
  function extras(E, B){
    if(E && E.fluxos){ var c = E.cols, ip = c.indexOf("preco"), iff = c.indexOf("fluxo_btc"), q = 0, custo = 0;
      estado.etf = E.fluxos.map(function(r){ var f = Number(r[iff] || 0), pr = Number(r[ip]);
        if(f > 0){ custo += f * pr; q += f; } else if(q > 0){ var m = custo / q; q = Math.max(0, q + f); custo = m * q; }
        return [r[0], pr, q > 0 ? custo / q : null]; });
      estado.etff = E.fluxos.map(function(r){ return [r[0], Number(r[iff])]; });
      estado.etfs = (E.saldo || []).map(function(r){ return [r[0], r[1]]; }); }
    if(B && B.serie_fundos && B.fundos){
      var lista = B.fundos.map(function(f){ return f.cnpj; }), porDia = {};
      estado.nomesFundos = B.fundos.map(function(f){ return nomeCurto(f.nome); });
      lista.forEach(function(cnpj, k){ (B.serie_fundos[cnpj] || []).forEach(function(r){ var row = porDia[r[0]] = porDia[r[0]] || [r[0]].concat(lista.map(function(){ return null; })); row[k + 1] = r[3]; }); });
      estado.fundos2 = Object.keys(porDia).sort().map(function(d){ return porDia[d]; });
      var total = B.fundos.reduce(function(s, f){ return s + (f.pl || 0); }, 0);
      estado.ranking = B.fundos.map(function(f, k){
        var s = B.serie_fundos[f.cnpj] || [], ult = s.length ? s[s.length - 1][0] : null, liq = function(dias){ if(!ult) return null; var c = new Date(new Date(ult + "T12:00:00Z").getTime() - dias * 864e5).toISOString().slice(0, 10); return s.filter(function(r){ return r[0] > c; }).reduce(function(a, r){ return a + (r[1] || 0) - (r[2] || 0); }, 0); };
        return {nome:estado.nomesFundos[k], pl:f.pl, part:total ? f.pl / total * 100 : null, cot:f.cotistas, l30:liq(30), l90:liq(90), data:f.data};
      });
      estado.dataFundos = B.fundos.reduce(function(m, f){ return f.data > m ? f.data : m; }, "");
    }
  }
  function json(u){ return fetch(u + "?h=" + Math.floor(Date.now()/36e5)).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).catch(function(){ return null; }); }
  var FONTES = {
    "no-proprio": "nó próprio do EB",
    "coinmetrics-community": "Coin Metrics Community (CC BY-NC 4.0)",
    "bitview": "Bitview (bitview.space), CC BY 4.0"
  };
  var FONTES_PUB = {bvd:"Bitview (bitview.space), CC BY 4.0", ess:"Bitview (bitview.space), CC BY 4.0", "mx:cpi+nucleo_cpi":"FRED (CPIAUCSL e CPILFESL, Bureau of Labor Statistics); variação em 12 meses calculada pelo EB", "mx:pib_eua":"FRED (A191RL1Q225SBEA, Bureau of Economic Analysis)", "mx:divida_pib":"FRED (GFDEGDQ188S, Tesouro dos EUA e Fed de St. Louis)", "mx:bce_balanco":"Banco Central Europeu (Data Portal, ativos do Eurosistema; reserva: FRED ECBASSETSW)", "mx:bce_juro+fed_s":"Banco Central Europeu (Data Portal, facilidade de depósito) e FRED (DFF, Federal Reserve)", "mx:us2y+us10y_s+curva":"FRED (DGS2 e DGS10, Federal Reserve); curva calculada pelo EB", "mx:petroleo":"FRED (DCOILWTICO, U.S. Energy Information Administration)", "mx:euro":"FRED (DEXUSEU, Federal Reserve)", vir:"preço semanal do Bitview; viradas calculadas pelo EB com o ruptures", bv:"Bitview (bitview.space), CC BY 4.0", urpd:"Bitview (bitview.space), CC BY 4.0", s:"Bitview (bitview.space), CC BY 4.0, uma leitura por semana; cálculo do EB", etff:"BGeometrics (fluxo dos ETFs dos EUA)", etfs:"BGeometrics (saldo dos ETFs dos EUA)",
    mensal:"Bitview e PTAX, CDI do Banco Central (SGS) e IPCA do IBGE", reais:"Bitview (bitview.space, CC BY 4.0) × PTAX do Banco Central", "mx:juro_real+ipca_esp":"Banco Central: Selic meta (SGS 432) e pesquisa Focus (licença ODbL); cálculo do EB", "mx:dxy":"FRED (DTWEXBGS, Federal Reserve)", "mx:juro_real_eua+infl_esp_eua":"FRED (DFII10 e T10YIE)", "mx:liquidez":"FRED (WALCL, WTREGEN e RRPONTSYD); cálculo do EB", "mx:selic+ipca12":"Banco Central (SGS 432) e IBGE", "mx:dolar":"Banco Central, PTAX de venda", "mx:fed+us10y":"FRED (Federal Reserve de St. Louis)", "mx:m2":"FRED (M2SL)", "mx:balanco":"FRED (WALCL)", br:"Mercado Bitcoin, Bitview e PTAX do Banco Central", fundos:"CVM, Informe Diário (licença ODbL)", fundos2:"CVM, Informe Diário (licença ODbL)", ranking:"CVM, Informe Diário (licença ODbL)", etf:"fluxo dos ETFs (BGeometrics) e preço (Bitview); custo estimado pelo EB"};
  function fonteDe(m){
    if(m && m.fonteTxt) return m.fonteTxt;
    var fe = fonteEf(m); if(fe === "br") return estado.pro ? "Mercado Bitcoin, Bitview e PTAX do Banco Central, desde 2020" : "Mercado Bitcoin, Bitview e PTAX do Banco Central, últimos 45 dias";
    if(FONTES_PUB[fe]) return FONTES_PUB[fe];
    var f = m.fonte === "rede" ? estado.fonteRede : estado.fonteOn, nome = FONTES[f] || f || "nó próprio do EB";
    if(m.id === "custos" && f === "coinmetrics-community") nome += " e BGeometrics";
    return nome;
  }

  /* Métrica com versão grátis: usa o dado do EB Pro (diário) quando ele veio; senão, a série pública (semanal). */
  /* Fonte de cada métrica: o dado do EB Pro (diário) quando veio; senão o Bitview; senão a série pública semanal. */
  function fonteEf(m){
    if(!m) return "";
    if(m.bvd) return "bvd";
    if(m.fonte === "bv") return "bv";
    if(m.essencial && !estado.on.length && estado.ess.length) return "ess";   // Essencial: os últimos 12 meses (painel_richter)
    if(estado[m.fonte] && estado[m.fonte].length) return m.fonte;
    if(m.bv && estado.bv.length) return "bv";
    if(m.livre) return "s";
    return m.fonte;
  }
  function usaLivre(m){ return fonteEf(m) === "s"; }
  function linhasDe(m, d){ var f = fonteEf(m); return f === m.fonte || f === "ess" ? m.linhas(d) : f === "bv" ? m.bv(d) : m.livre(d); }
  function dadosDe(m){ var f = fonteEf(m); if(f === "bvd") return estado.bvd[m.id] || []; if(f === "urpd") return (estado.urpd && estado.urpd.faixas) || []; return f.slice(0, 3) === "mx:" ? (estado.mx[f.slice(3)] || []) : (estado[f] || []); }
  function ehPro(m){ return !!(m && m.pro); }
  function ehEssencial(m){ return !!(m && m.essencial); }
  function ehConta(m){ return !!(m && m.nivel === 2); }
  /* selo da métrica: o plano mais barato que a abre. Só existem três: grátis, essencial e pro. */
  function selo(m){ return ehPro(m) ? {classe:"pro", texto:"Pro"} : ehEssencial(m) ? {classe:"essencial", texto:"Essencial"} : {classe:"gratis", texto:"Grátis"}; }
  /* "pro" = precisa do EB Pro; "essencial" = precisa do Essencial ou do Pro; "conta" = precisa da conta grátis; null = aberta */
  function trava(m){ if(ehPro(m) && !estado.pro) return "pro"; if(ehEssencial(m) && !estado.pro && !estado.essencial) return "essencial"; if(ehConta(m) && !estado.conta) return "conta"; return null; }
  function bloqueada(m){ return !!trava(m); }
  function disponivel(m){ return bloqueada(m) || temDado(m) || !!(m && m.bvd && !estado.bvdErro[m.id]); }
  function porId(id){ return TODAS.filter(function(m){ return m.id === id; })[0] || null; }
  function temDado(m){
    if(!m) return false;
    var d = dadosDe(m); if(!d.length) return false;
    if(m.ondas) return d.some(function(r){ return r[7] && r[7].length; });
    if(m.tabela) return true;
    if(m.urpd) return !!(estado.urpd && estado.urpd.faixas && estado.urpd.faixas.length);
    if(m.foto) return !!(d[0] && d[0][1]);
    return linhasDe(m, d).some(function(l){ return l.v.some(function(v){ return v != null && isFinite(v); }); });
  }
  function ultimo(l){ for(var i = l.v.length - 1; i >= 0; i--) if(l.v[i] != null && isFinite(l.v[i])) return l.v[i]; return null; }
  function valor(id){
    var m = porId(id); if(bloqueada(m)) return {texto:trava(m) === "essencial" ? "EB Essencial" : "EB Pro", data:null};
    if(m && m.foto){ var df = dadosDe(m); return df[0] && df[0][1] ? {texto:m.valorTxt(df[0][1]), data:df[0][0]} : {texto:"sem dado", data:null}; }
    /* ciclos comparados: o valor é o do ciclo atual (última linha), no dia do ciclo em que ele está; o eixo não é de datas */
    if(m && m.eixoDias && temDado(m)){ var de = dadosDe(m), le = linhasDe(m, de), la = le[le.length - 1], ka = la.v.length - 1; while(ka >= 0 && la.v[ka] == null) ka--;
      return {texto:ka >= 0 ? m.fmt(la.v[ka]) + " no dia " + num(Math.round((Date.parse(de[ka][0] + "T00:00:00Z") - Date.UTC(2000, 0, 1)) / 864e5), 0) : "sem dado", data:null}; }
    if(m && m.valorTxt && temDado(m)){ var dv = dadosDe(m); return {texto:m.valorTxt(), data:dv.length ? dv[dv.length - 1][0] : null}; }
    var d = m ? dadosDe(m) : [], ult = d[d.length - 1];
    if(!ult) return {texto:"sem dado", data:null};
    if(m.tabela) return {texto:d.length + " fundos", data:estado.dataFundos || null};
    if(m.urpd){ var u = estado.urpd || {}; return {texto:u.preco ? "Preço US$ " + Math.round(u.preco).toLocaleString("pt-BR") : "sem dado", data:u.dia || null}; }
    if(m.ondas){ var v = 0; (ult[7] || []).forEach(function(x, k){ if(k >= 6) v += Number(x); }); return {texto:pct(v) + " parado há 1 ano ou mais", data:ult[0]}; }
    var ls = linhasDe(m, d), l = ls[m.destaque != null ? m.destaque : ls.length - 1];
    /* data do último valor de verdade (séries semanais, como o COT, ficam vazias nos dias do meio) */
    var k = l.v.length - 1; while(k >= 0 && (l.v[k] == null || !isFinite(l.v[k]))) k--;
    return {texto:m.fmt(k >= 0 ? l.v[k] : null), data:k >= 0 && d[k] ? d[k][0] : ult[0]};
  }
  function eixo(m){
    return function(v){
      if(m.fmt === usd) return v >= 1000 ? num(v / 1000, v >= 1e5 ? 0 : 1) + " mil" : num(v, v < 10 ? 2 : 0);
      if(m.fmt === ehs) return num(v, v < 10 ? 2 : 0);
      if(m.fmt === tri) return num(v / 1e12, 1) + " T";
      if(m.fmt === pct) return num(v, 0) + "%";
      if(m.fmt === pct2) return num(v, Math.abs(v) < 1 ? 2 : 1) + "%";
      if(m.fmt === sinal) return (v > 0 ? "+" : "") + num(v, Math.abs(v) < 10 ? 1 : 0) + "%";
      if(m.fmt === reais) return reais(v).replace("R$ ", "");
      if(m.fmt === mil) return num(v / 1000, 0) + " mil";
      if(m.fmt === btc || m.fmt === btc0) return Math.abs(v) >= 1000 ? num(v / 1000, 0) + " mil" : num(v, 0);
      if(m.fmt === brl) return v >= 1000 ? num(v / 1000, 0) + " mil" : num(v, 0);
      if(m.fmt === b100) return v >= 1000 ? num(v / 1000, 0) + " mil" : num(v, 0);
      if(m.fmt === pctaa) return num(v, 1) + "%";
      if(m.fmt === tri2) return num(v, 1);
      if(m.fmt === usdg || m.fmt === qtd || m.fmt === btcm) return escala(v, "");
      if(m.fmt === sinal && Math.abs(v) >= 1000) return (v > 0 ? "+" : "") + num(v / 1000, 0) + " mil%";
      return num(v, Math.abs(v) < 10 ? 2 : 0);
    };
  }
  /* Monta as linhas e as opções do EBG.chart para uma métrica (e, se pedir, uma segunda no eixo da esquerda). */
  function montar(id, op){
    op = op || {};
    var m = porId(id); if(!temDado(m)) return null;
    var cmp = op.cmp && op.cmp !== id ? porId(op.cmp) : null; if(cmp && (bloqueada(cmp) || !temDado(cmp) || cmp.ondas || m.ondas || cmp.tabela || cmp.pilha || m.pilha || cmp.urpd)) cmp = null;
    var porData = {}, datas = [], series = [], leg = [];
    function linha(d){ if(!porData[d]){ porData[d] = {d:d}; datas.push(d); } return porData[d]; }
    var d = dadosDe(m);
    if(m.ondas){
      d.forEach(function(r){ var o = r[7] || [], s = 0, row = linha(r[0]); ONDAS_COR.forEach(function(_, k){ s += Number(o[k] || 0); row["o" + k] = o.length ? s : null; }); });
      for(var k = ONDAS_COR.length - 1; k >= 0; k--){
        var nomeF = (estado.faixas[k] || "faixa " + (k + 1)).replace("<", "menos de ").replace(">", "mais de ");
        series.push({k:"o" + k, n:nomeF, c:ONDAS_COR[k], area:true, f:function(v){ return pct(v); }});
        leg.unshift({nome:nomeF, cor:ONDAS_COR[k], bloco:true});
      }
    } else if(m.pilha){
      var ls = linhasDe(m, d);
      d.forEach(function(r, i){ var s = 0, row = linha(r[0]), ok = ls.some(function(l){ return l.v[i] != null; }); ls.forEach(function(l, k){ s += Number(l.v[i] || 0); row["p" + k] = ok ? s : null; }); });
      for(var kk = ls.length - 1; kk >= 0; kk--){
        (function(l, k){ series.push({k:"p" + k, n:l.nome, c:l.cor, area:true, f:function(v){ return pct(v); }}); leg.unshift({nome:l.nome, cor:l.cor, bloco:true}); })(ls[kk], kk);
      }
    } else {
      linhasDe(m, d).forEach(function(l, j){
        d.forEach(function(r, i){ var row = linha(r[0]); row["a" + j] = l.v[i]; if(l.velas){ row["a" + j + "_o"] = l.velas.o[i]; row["a" + j + "_h"] = l.velas.h[i]; row["a" + j + "_l"] = l.velas.l[i]; } });
        series.push({k:"a" + j, n:l.nome, c:l.cor, w:l.fina ? 1.2 : 2, f:m.fmt, fy:eixo(m), velas:!!l.velas});
        leg.push({nome:l.nome, cor:l.cor});
      });
    }
    if(cmp){
      var dc = dadosDe(cmp);
      linhasDe(cmp, dc).forEach(function(l, j){
        dc.forEach(function(r, i){ linha(r[0])["b" + j] = l.v[i]; });
        series.push({k:"b" + j, n:cmp.nome + " · " + l.nome, c:l.cor, w:l.fina ? 1.2 : 1.8, dash:true, escala:"left", f:cmp.fmt, fy:eixo(cmp)});
        leg.push({nome:cmp.nome + " · " + l.nome + " (eixo da esquerda)", cor:l.cor, tracejado:true});
      });
    }
    datas.sort();
    var rows = datas.map(function(x){ return porData[x]; });
    /* Visitante: os últimos 12 meses. Conta grátis: os últimos 4 anos (um ciclo). EB Pro: o histórico inteiro desde 2010, dia a dia. */
    var cortado = false, janelaPlano = estado.pro ? 0 : estado.conta ? 1461 : 365;
    if(janelaPlano && !m.semCorte && rows.length){ var ultD = String(datas[datas.length - 1]); if(ultD.length === 7) ultD += "-01"; var lim = new Date(new Date(ultD.slice(0, 10) + "T00:00:00Z").getTime() - janelaPlano * 864e5).toISOString().slice(0, 10);
      var antes = rows.length; rows = rows.filter(function(r){ return String(r.d).length === 7 ? r.d + "-01" >= lim : r.d >= lim; }); cortado = rows.length < antes; }
    if(fonteEf(m) === "ess") cortado = true;
    if(op.dias){ var corte = new Date(new Date(datas[datas.length - 1] + "T00:00:00Z").getTime() - op.dias * 864e5).toISOString().slice(0, 10); rows = rows.filter(function(r){ return r.d >= corte; }); }
    var faixas = cmp || m.ondas || m.pilha ? null : (m.faixas || []).map(function(f){ return {de:f[0] == null ? -1e9 : f[0], ate:f[1] == null ? 1e15 : f[1], cor:f[2]}; });
    (m.faixas || []).forEach(function(f){ if(!cmp) leg.push({nome:f[3], cor:f[2], bloco:true}); });
    var o = {roda:!!op.roda, bars:!!(m.barras && !cmp), series:series, log:!!m.log, logEsq:!!(cmp && cmp.log), faixas:faixas, fy:eixo(m), zero:!!m.zero};
    if(m.marcas && !cmp) o.marcas = m.marcas(rows);
    if(m.eixoDias){ var dn = function(x){ return Math.round((Date.parse(String(x).slice(0, 10) + "T00:00:00Z") - Date.UTC(2000, 0, 1)) / 864e5); };
      o.fmtData = function(x){ return "Dia " + num(dn(x), 0); }; o.fmtEixo = function(x){ return num(dn(x), 0) + " dias"; }; }
    if(m.ondas || m.pilha){ o.min = 0; o.max = 100; o.fy = function(v){ return num(v, 0) + "%"; }; }
    else if(!cmp){ if(m.min != null) o.min = m.min; if(m.max != null) o.max = m.max; }
    return {m:m, cmp:cmp, rows:rows, opcoes:o, legenda:leg, cortado:cortado};
  }
  function tabelaFundos(caixa){
    var R = estado.ranking.slice().sort(function(a, b){ return (b.pl || 0) - (a.pl || 0); });
    function cel(v, f, cls){ return "<td class='num " + (cls || "") + "'>" + (v == null ? "sem dado" : f(v)) + "</td>"; }
    function sr(v){ return (v > 0 ? "+" : "") + reais(v); }
    caixa.innerHTML = "<div class='tab-wrap' style='margin:0'><table><thead><tr><th>Fundo</th><th>Patrimônio</th><th>Participação</th><th>Cotistas</th><th>Entrada em 30 dias</th><th>Entrada em 90 dias</th></tr></thead><tbody>" +
      R.map(function(r, i){ return "<tr><td>" + (i + 1) + ". " + r.nome.replace(/[<>&]/g, "") + "</td>" + cel(r.pl, reais) + cel(r.part, function(v){ return num(v, 1) + "%"; }) + cel(r.cot, function(v){ return num(v, 0); }) +
        cel(r.l30, sr, r.l30 > 0 ? "pos" : r.l30 < 0 ? "neg" : "") + cel(r.l90, sr, r.l90 > 0 ? "pos" : r.l90 < 0 ? "neg" : "") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  /* URPD: barras empilhadas por faixa de preço (curto prazo em vermelho, longo prazo em verde) e a linha do preço de hoje */
  function desenhaUrpd(caixa){
    if(caixa._eb){ try{ caixa._eb.remove(); }catch(e){} caixa._eb = null; }
    if(caixa._ebBar){ try{ caixa._ebBar.remove(); }catch(e){} caixa._ebBar = null; }
    var u = estado.urpd || {}, por = {}, F = [], topoF = Math.max(140000, Math.ceil(((u.preco || 0) * 1.6) / 20000) * 20000);
    (u.faixas || []).forEach(function(f){ por[f[0]] = f; });
    for(var fx = 0; fx < topoF; fx += 2000) F.push(por[fx] || [fx, 0, 0, 0]);
    if(!F.length){ caixa.innerHTML = "<p class='suave' style='padding:16px'>Sem dados para este gráfico.</p>"; return; }
    var W = 1000, H = 400, pe = 40, esq = 8, dir = 80, topo = 24, max = 0;
    F.forEach(function(f){ max = Math.max(max, f[1] + f[2]); });
    var bw = (W - esq - dir) / F.length, y = function(v){ return topo + (H - topo - pe) * (1 - v / max); };
    var svg = "<svg class='eb-foto' viewBox='0 0 " + W + " " + H + "' preserveAspectRatio='none' style='width:100%;height:100%;display:block' role='img' aria-label='Mapa de custo do bitcoin por faixa de preço'>";
    for(var t = 0; t <= 4; t++){ var v = max * t / 4, yy = y(v); svg += "<line x1='" + esq + "' x2='" + (W - dir) + "' y1='" + yy + "' y2='" + yy + "' stroke='#2b2b2b'/><text x='" + (W - dir + 6) + "' y='" + (yy + 4) + "' fill='#8a8a8a' font-size='17'>" + num(v / 1000, 0) + " mil</text>"; }
    F.forEach(function(f, i){ var x = esq + i * bw, l = y(f[2]), s = y(f[1] + f[2]);
      svg += "<rect x='" + (x + .5) + "' y='" + l + "' width='" + Math.max(1, bw - 1) + "' height='" + (H - pe - l) + "' fill='#16a34a'><title>US$ " + num(f[0] / 1000, 0) + " mil a " + num((f[0] + 2000) / 1000, 0) + " mil: " + num(f[2], 0) + " BTC de longo prazo</title></rect>";
      svg += "<rect x='" + (x + .5) + "' y='" + s + "' width='" + Math.max(1, bw - 1) + "' height='" + (l - s) + "' fill='#f87171'><title>US$ " + num(f[0] / 1000, 0) + " mil a " + num((f[0] + 2000) / 1000, 0) + " mil: " + num(f[1], 0) + " BTC de curto prazo</title></rect>";
      if(f[0] % 20000 === 0) svg += "<text x='" + (x + bw / 2) + "' y='" + (H - 10) + "' fill='#8a8a8a' font-size='17' text-anchor='middle'>" + num(f[0] / 1000, 0) + " mil</text>"; });
    if(u.preco){ var xp = esq + (u.preco / 2000) * bw; svg += "<line x1='" + xp + "' x2='" + xp + "' y1='" + topo + "' y2='" + (H - pe) + "' stroke='#fddd10' stroke-width='2' stroke-dasharray='5 4'/><text x='" + (xp + 6) + "' y='" + (topo + 12) + "' fill='#fddd10' font-size='18' font-weight='600'>Hoje: US$ " + num(u.preco / 1000, 1) + " mil</text>"; }
    svg += "</svg>";
    caixa.innerHTML = svg;
  }
  /* FOTO: barras (lado a lado ou empilhadas) ou linha por categoria (vencimento, preço de exercício), em SVG como o URPD */
  function escH(t){ return String(t).replace(/[&<>']/g, function(c){ return {"&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;"}[c]; }); }
  function desenhaFoto(caixa, m){
    if(caixa._eb){ try{ caixa._eb.remove(); }catch(e){} caixa._eb = null; }
    if(caixa._ebBar){ try{ caixa._ebBar.remove(); }catch(e){} caixa._ebBar = null; }
    var dd = dadosDe(m), f = dd[0] && dd[0][1];
    if(!f || !f.cats || !f.cats.length){ caixa.innerHTML = "<p class='suave' style='padding:16px'>Sem dados para este gráfico agora.</p>"; return []; }
    var W = 1000, H = 400, pe = 64, esq = 10, dir = 88, topo = 22, n = f.cats.length, S = f.series, fy = f.fy || function(v){ return num(v, 2); };
    var mx = -Infinity, mn = Infinity;
    f.cats.forEach(function(_, i){ var tot = 0; S.forEach(function(s){ var v = s.v[i]; if(v == null) return; if(f.pilha) tot += v; else { mx = Math.max(mx, v); mn = Math.min(mn, v); } }); if(f.pilha){ mx = Math.max(mx, tot); mn = Math.min(mn, 0); } });
    if(!isFinite(mx)){ caixa.innerHTML = "<p class='suave' style='padding:16px'>Sem dados para este gráfico agora.</p>"; return []; }
    if(!f.linha) mn = Math.min(mn, 0); else { var folga = (mx - mn) * .15 || 1; mn -= folga; mx += folga; }
    if(mx === mn) mx = mn + 1; mx += (mx - mn) * .05;
    var y = function(v){ return topo + (H - topo - pe) * (1 - (v - mn) / (mx - mn)); }, bw = (W - esq - dir) / n, passo = Math.max(1, Math.ceil(n / 22));
    var svg = "<svg class='eb-foto' viewBox='0 0 " + W + " " + H + "' preserveAspectRatio='none' style='width:100%;height:100%;display:block' role='img' aria-label='" + escH(m.nome) + "'>";
    for(var t = 0; t <= 4; t++){ var v = mn + (mx - mn) * t / 4, yy = y(v); svg += "<line x1='" + esq + "' x2='" + (W - dir) + "' y1='" + yy + "' y2='" + yy + "' stroke='#2b2b2b'/><text x='" + (W - dir + 6) + "' y='" + (yy + 5) + "' fill='#8a8a8a' font-size='16'>" + escH(fy(v)) + "</text>"; }
    if(mn < 0 && mx > 0) svg += "<line x1='" + esq + "' x2='" + (W - dir) + "' y1='" + y(0) + "' y2='" + y(0) + "' stroke='#6b6b6b'/>";
    f.cats.forEach(function(c, i){ var x = esq + i * bw, base = 0;
      if(!f.linha) S.forEach(function(s, k){ var v = s.v[i]; if(v == null) return; var w = f.pilha ? bw - 2 : (bw - 2) / S.length, xx = f.pilha ? x + 1 : x + 1 + k * w, a = f.pilha ? base + v : Math.max(v, 0), b = f.pilha ? base : Math.min(v, 0);
        svg += "<rect x='" + xx + "' y='" + y(a) + "' width='" + Math.max(1, w) + "' height='" + Math.max(.5, y(b) - y(a)) + "' fill='" + s.cor + "'><title>" + escH(c + " · " + s.nome + ": " + fy(v) + (f.dica && f.dica[i] ? " · " + f.dica[i] : "")) + "</title></rect>"; if(f.pilha) base += v; });
      if(i % passo === 0) svg += "<text x='" + (x + bw / 2) + "' y='" + (H - pe + 18) + "' fill='#8a8a8a' font-size='15' text-anchor='end' transform='rotate(-35 " + (x + bw / 2) + " " + (H - pe + 18) + ")'>" + escH(c) + "</text>"; });
    if(f.linha) S.forEach(function(s){ var pts = []; s.v.forEach(function(v, i){ if(v != null) pts.push([esq + i * bw + bw / 2, y(v), v, i]); });
      svg += "<polyline fill='none' stroke='" + s.cor + "' stroke-width='3' points='" + pts.map(function(p){ return p[0] + "," + p[1]; }).join(" ") + "'/>";
      pts.forEach(function(p){ svg += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='5' fill='" + s.cor + "'><title>" + escH(f.cats[p[3]] + ": " + fy(p[2]) + (f.dica && f.dica[p[3]] ? " · " + f.dica[p[3]] : "")) + "</title></circle>"; }); });
    if(f.marca && f.marca.ks && f.marca.ks.length > 1){ var ks = f.marca.ks, j = 0; while(j < ks.length - 2 && ks[j + 1] < f.marca.v) j++;
      var fr = Math.max(0, Math.min(1, (f.marca.v - ks[j]) / ((ks[j + 1] - ks[j]) || 1))), xm = esq + (j + fr) * bw + bw / 2;
      svg += "<line x1='" + xm + "' x2='" + xm + "' y1='" + topo + "' y2='" + (H - pe) + "' stroke='#fddd10' stroke-width='2' stroke-dasharray='5 4'/><text x='" + (xm + 6) + "' y='" + (topo + 14) + "' fill='#fddd10' font-size='16' font-weight='600'>" + escH(f.marca.t) + "</text>"; }
    svg += "</svg>";
    caixa.innerHTML = svg;
    return S.map(function(s){ return {nome:s.nome, cor:s.cor, bloco:!f.linha}; });
  }
  function grafico(caixa, id, op){
    var m0 = porId(id);
    if(caixa && caixa.setAttribute) caixa.setAttribute("data-ebm", id);
    if(m0 && m0.bvd && !estado.bvd[m0.id]){
      if(caixa._eb){ try{ caixa._eb.remove(); }catch(e){} caixa._eb = null; }
      if(caixa._ebBar){ try{ caixa._ebBar.remove(); }catch(e){} caixa._ebBar = null; }
      caixa.classList.remove("grafico-tab");
      caixa.innerHTML = "<p class='suave' style='padding:16px'>" + (m0.api ? "Carregando o gráfico..." : "Carregando o gráfico do Bitview...") + "</p>";
      var p = quando(id);
      if(!op || op.auto !== false) p.then(function(){ if(caixa.getAttribute("data-ebm") === id) grafico(caixa, id, op); }).catch(function(){ if(caixa.getAttribute("data-ebm") === id) caixa.innerHTML = "<p class='suave' style='padding:16px'>Não deu para carregar este gráfico agora. Tente de novo em alguns minutos.</p>"; });
      return {m:m0, carregando:true, legenda:[], rows:[], opcoes:{series:[]}};
    }
    if(m0 && m0.foto){ caixa.classList.remove("grafico-tab"); var fl = desenhaFoto(caixa, m0); return {m:m0, tabela:true, legenda:fl, rows:[], opcoes:{series:[]}}; }
    if(m0 && m0.tabela){ caixa.classList.add("grafico-tab"); tabelaFundos(caixa); return {m:m0, tabela:true, legenda:[], rows:[], opcoes:{series:[]}}; }
    if(m0 && m0.urpd){ caixa.classList.remove("grafico-tab"); desenhaUrpd(caixa); return {m:m0, tabela:true, legenda:[{nome:"Curto prazo", cor:C.verm, bloco:true}, {nome:"Longo prazo", cor:C.verde, bloco:true}, {nome:"Preço de hoje", cor:C.ouro}], rows:[], opcoes:{series:[]}}; }
    caixa.classList.remove("grafico-tab");
    var g = montar(id, op);
    if(!g){ caixa.innerHTML = "<p class='suave' style='padding:16px'>Sem dados para este gráfico.</p>"; return null; }
    /* barra de opções reduzida: link para o gráfico completo, título e fonte da imagem, período inicial */
    g.opcoes.link = EB.raiz + "graficos/?m=" + id + (op && op.cmp ? "&cmp=" + op.cmp : "");
    g.opcoes.titulo = g.m ? g.m.nome : ""; g.opcoes.fonte = g.m ? fonteDe(g.m) : "";
    if(op && op.janela) g.opcoes.per = op.janela;
    if(op && op.vis) Object.keys(op.vis).forEach(function(k){ g.opcoes[k] = op.vis[k]; });
    window.EBG.chart(caixa, g.rows, g.opcoes);
    /* janela: o histórico inteiro fica no gráfico e só os últimos N dias aparecem; arrastar mostra o resto */
    if(op && op.janela && g.rows.length && caixa._eb){
      var ult = g.rows[g.rows.length - 1].d.slice(0, 10), de = new Date(new Date(ult + "T00:00:00Z").getTime() - op.janela * 864e5).toISOString().slice(0, 10);
      if(de > g.rows[0].d.slice(0, 10)){ try{ caixa._eb.timeScale().setVisibleRange({from:de, to:ult}); }catch(e){} }
    }
    return g;
  }
  /* ===== Bitview direto: baixa as séries de uma métrica na hora em que ela abre =====
     A API aceita até ~320 mil de "peso" por pedido (8 a 16 por ponto, conforme o tipo): as séries vão em lotes de até 18 mil pontos. Visitante: 13 meses; conta grátis: 4 anos; EB Pro: tudo. */
  var BVD_URL = "https://bitview.space/api/series/bulk", DIA0 = Date.UTC(2009, 0, 1), bvdProm = {};
  function bvdIds(m){ var ids = []; m.bvd.forEach(function(s){ (Array.isArray(s[0]) ? s[0] : [s[0]]).concat(s[5] ? [s[5]] : []).forEach(function(x){ if(ids.indexOf(x) < 0) ids.push(x); }); }); return ids; }
  function quando(id){
    var m = porId(id); if(!m || !m.bvd) return Promise.resolve(m);
    if(estado.bvd[m.id]) return Promise.resolve(m);
    var jan = estado.pro ? 0 : estado.conta ? 1461 + 45 : 365 + 45;
    if(m.tudo || m.foto) jan = 0; else if(jan && m.antes) jan += m.antes;
    var chave = m.id + ":" + jan;
    if(bvdProm[chave]) return bvdProm[chave];
    /* métrica de API pública (APIM) ou retrato do dia (FOTO): a própria métrica busca */
    if(m.carga){
      bvdProm[chave] = m.carga(jan).then(function(r){ estado.bvd[m.id] = m.foto ? [[new Date().toISOString().slice(0, 10), r]] : r; delete estado.bvdErro[m.id]; return m; })
        .catch(function(e){ delete bvdProm[chave]; estado.bvdErro[m.id] = true; throw e; });
      return bvdProm[chave];
    }
    var ids = bvdIds(m), pontos = jan || 7000, porLote = Math.max(1, Math.floor(18000 / pontos)), lotes = [];
    for(var i = 0; i < ids.length; i += porLote) lotes.push(ids.slice(i, i + porLote));
    bvdProm[chave] = Promise.all(lotes.map(function(l){
      return getJ(BVD_URL + "?series=" + l.join(",") + "&index=day1&start=" + (jan ? -jan : 0));
    })).then(function(res){
      var por = {}, k = 0, ini = Infinity, fim = -Infinity;
      res.forEach(function(lote){ lote.forEach(function(sd){ var nome = ids[k++]; por[nome] = sd; ini = Math.min(ini, sd.start); fim = Math.max(fim, sd.end); }); });
      function val(nome, ix){ var sd = por[nome]; if(!sd) return null; var v = sd.data[ix - sd.start]; return v == null || !isFinite(v) ? null : Number(v); }
      var precoZero = m.log, rows = [];
      /* contagem por dia do calendário (UTC): hoje ainda está incompleto e fica de fora */
      if(m.diaFechado) fim = Math.min(fim, Math.floor((Date.now() - DIA0) / 864e5));
      for(var ix = ini; ix < fim; ix++){
        var row = [new Date(DIA0 + ix * 864e5).toISOString().slice(0, 10)], algum = false;
        m.bvd.forEach(function(s){
          var lista = Array.isArray(s[0]) ? s[0] : [s[0]], t = 0, ok = false;
          lista.forEach(function(n){ var v = val(n, ix); if(v != null){ t += v; ok = true; } });
          var v = ok ? t : null;
          if(v != null && s[5]){ var den = val(s[5], ix); v = den ? v / den : null; }
          if(v != null && precoZero && v <= 0) v = null;
          if(v != null) algum = true;
          row.push(v);
        });
        if(algum) rows.push(row);
      }
      estado.bvd[m.id] = rows;
      return m;
    }).catch(function(e){ delete bvdProm[chave]; estado.bvdErro[m.id] = true; throw e; });
    return bvdProm[chave];
  }

  /* Carrega o público sempre; o dado do EB Pro só quando há sessão de assinante (sem sessão, nada é pedido ao servidor). */
  function carregar(){
    var R = EB.raiz;
    var pub = Promise.all([json(R + "painel/series.json"), json(R + "ferramentas/painel_brasil.json"), json(R + "ferramentas/brasil.json"), json(R + "ferramentas/etf.json"), json(R + "termometro/dados.json"), json(R + "painel/viradas.json"), json(R + "painel/macro.json")]);
    var pro = (EB.configurado() ? EB.sessao() : Promise.resolve(null)).then(function(s){
      if(!s) return null;
      return Promise.all([
        EB.rpc("serie_indicadores", {p_dias:0}),
        EB.rpc("serie_rede", {p_dias:0}).catch(function(){ return null; }),
        EB.rpc("serie_premio").then(function(p){ return p && p.linhas ? {premio:p} : null; }).catch(function(){ return null; })
      ]).catch(function(){
        /* sem Pro: o Essencial recebe os níveis da Escala dos últimos 12 meses */
        try{ if(localStorage.getItem("eb-nivel") === "conta") return null; }catch(e){}
        return EB.rpc("painel_richter", {p_dias:365}).then(function(d){ return [null, null, null, d]; }).catch(function(){ return null; });
      });
    }).catch(function(){ return null; });
    /* Bitview: o visitante e a conta grátis leem o arquivo do dia (painel/bitview.json, servido pela Cloudflare, rápido);
       o EB Pro lê do banco, que tem as séries do nível 3. Se o arquivo faltar ou tiver mais de 36 horas, vai ao banco. */
    var rpcBv = function(){ return EB.configurado() ? EB.rpc("serie_bitview").catch(function(){ return null; }) : null; };
    var bvp = (EB.configurado() ? EB.sessao() : Promise.resolve(null)).catch(function(){ return null; }).then(function(s){
      if(s) return rpcBv();
      return json(R + "painel/bitview.json").then(function(j){
        var velho = !j || !j.serie || !j.serie.length || (j.feito_em && Date.now() - Date.parse(j.feito_em) > 36 * 36e5);
        return velho ? rpcBv() : j;
      });
    });
    var urp = pro.then(function(x){ return x && x[0] && x[0].serie && x[0].serie.length ? EB.rpc("urpd").catch(function(){ return null; }) : null; });
    return Promise.all([pub, pro, bvp, urp]).then(function(r){
      var P = r[0], X = r[1] || [], B = r[2];
      if(B && B.serie && B.chaves){ estado.bv = B.serie; estado.bvcols = B.chaves; estado.bvPro = !!B.pro; }
      estado.urpd = r[3] || null;
      publicas(P[0], premioAteHoje(X[2], P[1]), P[2]); extras(P[3], P[2]); mensais(P[1], P[4], P[6]);
      if(P[5] && P[5].serie){ estado.vir = P[5].serie; estado.virMeta = {viradas:P[5].viradas || [], trechos:P[5].trechos || [], metodo:P[5].metodo}; }
      var on = X[0], rede = X[1];
      estado.on = (on && on.serie) || []; estado.faixas = (on && on.faixas) || []; estado.rede = (rede && rede.serie) || [];
      estado.fonteOn = on && on.fonte; estado.fonteRede = rede && rede.fonte;
      estado.pro = !!(on && on.serie && on.serie.length);
      estado.ess = (!estado.pro && X[3] && X[3].serie) || []; estado.essencial = estado.ess.length > 0;
      try{ estado.conta = estado.pro || !!localStorage.getItem("eb-conta") || !!localStorage.getItem("eb-sessao"); }catch(e){ estado.conta = estado.pro; }
      return estado;
    });
  }
  /* Painel que o membro vê antes de montar o dele */
  var PADRAO = [{id:"realizado", dias:1461}, {id:"custos", dias:730}, {id:"mvrv", dias:0}, {id:"premio", dias:730}];

  window.EBCAT = {GRUPOS:GRUPOS, SECOES:SECOES, quando:quando, TODAS:TODAS, EM_BREVE:EM_BREVE, PERIODOS:PERIODOS, PADRAO:PADRAO, ONDAS_COR:ONDAS_COR, estado:estado,
    carregar:carregar, porId:porId, temDado:temDado, dadosDe:dadosDe, ehPro:ehPro, ehEssencial:ehEssencial, ehConta:ehConta, selo:selo, trava:trava, bloqueada:bloqueada, disponivel:disponivel, usaLivre:usaLivre, valor:valor, montar:montar, grafico:grafico, fonteDe:fonteDe, FONTES_PUB:FONTES_PUB};
})();
