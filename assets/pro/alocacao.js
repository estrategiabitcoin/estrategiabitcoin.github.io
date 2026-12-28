/* EB Pro · /membros/alocacao/: simulador de alocação em reais.
   Quanto da carteira em bitcoin, com rebalanceamento, contra 100% no CDI. Mensal, desde ago/2015.
   Dado: ferramentas/painel_brasil.json, parte "mensal" (BTC em reais no fim do mês e CDI do mês, Banco Central).
   A conta roda no navegador; nada é gravado. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("alocacao-box");
  if(!box) return;

  var MES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  function br(v, d){ return Number(v).toLocaleString("pt-BR", {minimumFractionDigits:d || 0, maximumFractionDigits:d || 0}); }
  function reais(v){ var a = Math.abs(v), s = v < 0 ? "−" : ""; if(a >= 1e9) return s + "R$ " + br(a / 1e9, 2) + " bi"; if(a >= 1e6) return s + "R$ " + br(a / 1e6, 2) + " mi"; if(a >= 1e3) return s + "R$ " + br(a / 1e3, 1) + " mil"; return s + "R$ " + br(a, 0); }
  function pct(v, d){ return v == null || !isFinite(v) ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + br(Math.abs(v), d == null ? 1 : d) + "%"; }
  function mesNome(m){ return MES[+m.slice(5, 7) - 1] + "/" + m.slice(0, 4); }

  /* Simulação mensal. linhas: [{m, btc (R$), cdi (% no mês)}] em ordem. */
  function simular(L, i0, peso, cada, valor){
    var b = valor * peso, c = valor * (1 - peso), bench = valor, out = [], pico = valor, picoB = valor;
    out.push({m:L[i0].m, v:valor, bench:bench, dd:0, ddB:0, rb:false});
    for(var i = i0 + 1; i < L.length; i++){
      var r = L[i];
      b *= r.btc / L[i - 1].btc;
      c *= 1 + (r.cdi || 0) / 100;
      bench *= 1 + (r.cdi || 0) / 100;
      var v = b + c, rb = false;
      if(cada && (i - i0) % cada === 0 && peso > 0 && peso < 1){ b = v * peso; c = v * (1 - peso); rb = true; }
      pico = Math.max(pico, v); picoB = Math.max(picoB, bench);
      out.push({m:r.m, v:v, bench:bench, dd:(v / pico - 1) * 100, ddB:(bench / picoB - 1) * 100, rb:rb, pb:v ? b / v * 100 : 0});
    }
    return out;
  }
  function metricas(S, L, i0){
    var n = S.length - 1, anos = n / 12, rs = [], ex = [];
    for(var i = 1; i < S.length; i++){ var r = S[i].v / S[i - 1].v - 1, cdi = (L[i0 + i].cdi || 0) / 100; rs.push(r); ex.push(r - cdi); }
    function media(a){ return a.reduce(function(s, x){ return s + x; }, 0) / (a.length || 1); }
    function dp(a){ var m = media(a); return Math.sqrt(media(a.map(function(x){ return (x - m) * (x - m); }))); }
    var f = S[S.length - 1];
    return {
      final:f.v, bench:f.bench, total:(f.v / S[0].v - 1) * 100, totalB:(f.bench / S[0].bench - 1) * 100,
      aa:anos > 0 ? (Math.pow(f.v / S[0].v, 1 / anos) - 1) * 100 : null, aaB:anos > 0 ? (Math.pow(f.bench / S[0].bench, 1 / anos) - 1) * 100 : null,
      vol:dp(rs) * Math.sqrt(12) * 100, pior:Math.min.apply(null, S.map(function(x){ return x.dd; })),
      sharpe:dp(ex) > 1e-9 ? media(ex) / dp(ex) * Math.sqrt(12) : 0, anos:anos
    };
  }
  function anoAno(S, L, i0){
    var porAno = {}, ordem = [];
    S.forEach(function(x, k){ var a = x.m.slice(0, 4); if(!porAno[a]){ porAno[a] = {a:a, ini:k ? S[k - 1] : x, iniBtc:k ? L[i0 + k - 1].btc : L[i0].btc}; ordem.push(a); } porAno[a].fim = x; porAno[a].fimBtc = L[i0 + k].btc; });
    return ordem.map(function(a, k){ var o = porAno[a]; return {a:a, cart:(o.fim.v / o.ini.v - 1) * 100, cdi:(o.fim.bench / o.ini.bench - 1) * 100, btc:(o.fimBtc / o.iniBtc - 1) * 100, parcial:k === 0 || o.fim.m.slice(5) !== "12"}; });
  }

  function montar(D){
    var c = D.mensal.cols, L = D.mensal.linhas.map(function(a){ var o = {}; c.forEach(function(k, i){ o[k] = a[i]; }); return {m:o.m, btc:o.btc_brl, cdi:o.cdi}; }).filter(function(r){ return r.btc > 0 && r.cdi != null; });
    var ult = L[L.length - 1];
    box.appendChild(el("p", {class:"rotulo", text:"EB Pro · simulador de alocação"}));
    box.appendChild(el("h1", {class:"disp", text:"Quanto da carteira em bitcoin?"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:72ch", text:"Uma parte da carteira em bitcoin e o resto no CDI, com rebalanceamento de tempos em tempos, comparada com a carteira toda no CDI. Em reais, mês a mês, desde " + mesNome(L[0].m) + ". É a conta que o cliente pergunta antes de alocar."}));

    var fPeso = el("input", {type:"range", min:"0", max:"30", step:"1", value:"5", id:"f-peso"}), lPeso = el("label", {for:"f-peso"});
    var fReb = el("select", {id:"f-reb"}); [["3","A cada trimestre"],["6","A cada semestre"],["12","Uma vez por ano"],["1","Todo mês"],["0","Nunca (comprar e segurar)"]].forEach(function(o){ fReb.appendChild(el("option", {value:o[0], text:o[1]})); });
    var fIni = el("select", {id:"f-ini"}); L.slice(0, -12).forEach(function(r, i){ if(r.m.slice(5) === "01" || i === 0) fIni.appendChild(el("option", {value:String(i), text:mesNome(r.m)})); });
    var iAnt = L.findIndex(function(r){ return r.m === "2018-01"; }); fIni.value = String(iAnt >= 0 ? iAnt : 0);
    var fVal = el("input", {type:"number", id:"f-val", min:"1000", step:"1000", value:"1000000", inputmode:"decimal"});
    box.appendChild(el("form", {class:"fp-form", onsubmit:function(e){ e.preventDefault(); }}, [
      el("div", {}, [lPeso, fPeso]),
      el("div", {}, [el("label", {for:"f-reb", text:"Rebalancear"}), fReb]),
      el("div", {}, [el("label", {for:"f-ini", text:"Começar em"}), fIni]),
      el("div", {}, [el("label", {for:"f-val", text:"Valor da carteira (R$)"}), fVal])
    ]));
    var kpis = el("div", {class:"fp-kpis"}), veredito = el("p", {style:"max-width:80ch;font-size:1.02rem"});
    var g1 = el("div", {class:"grafico", style:"height:380px"}), g2 = el("div", {class:"grafico", style:"height:220px;margin-top:12px"});
    var tabPesos = el("table", {}), tabAnos = el("table", {});
    box.appendChild(kpis); box.appendChild(veredito);
    box.appendChild(el("h2", {class:"fp-h2", text:"A carteira e o CDI"})); box.appendChild(g1);
    box.appendChild(el("ul", {class:"legenda"}, [el("li", {}, [el("i", {style:"background:#fddd10"}), "Carteira com bitcoin"]), el("li", {}, [el("i", {style:"background:#60a5fa"}), "100% no CDI"])]));
    box.appendChild(el("h2", {class:"fp-h2", text:"Queda desde o maior valor"})); box.appendChild(g2);
    box.appendChild(el("h2", {class:"fp-h2", text:"Cada fatia de bitcoin, no mesmo período"}));
    box.appendChild(el("p", {class:"suave pequeno", text:"Mesma regra de rebalanceamento, mudando só o peso. A linha marcada é a que você escolheu."}));
    box.appendChild(el("div", {class:"tab-wrap"}, [tabPesos]));
    box.appendChild(el("h2", {class:"fp-h2", text:"Ano a ano"})); box.appendChild(el("div", {class:"tab-wrap"}, [tabAnos]));
    box.appendChild(el("p", {class:"fp-nota", text:"Como a conta é feita: bitcoin pelo preço em reais no fim de cada mês (Bitview × dólar do Banco Central); a parte em renda fixa rende o CDI do mês (Banco Central, série 4391). Rebalancear é voltar ao peso escolhido no fim do período. Sem imposto, taxas, IOF e custódia. O mês de " + mesNome(ult.m) + " ainda está em andamento. Volatilidade e índice de Sharpe calculados com retornos mensais, anualizados; o Sharpe usa o CDI como taxa livre de risco. Resultado passado não garante resultado futuro; conteúdo educativo, não é recomendação de investimento."}));

    function linhaPeso(p, i0, cada, valor, marcado){
      var S = simular(L, i0, p / 100, cada, valor), M = metricas(S, L, i0);
      return el("tr", {class:marcado ? "atual" : ""}, [el("td", {text:p + "% em bitcoin"}), el("td", {class:"num", text:pct(M.aa) + " ao ano"}), el("td", {class:"num", text:reais(M.final)}),
        el("td", {class:"num neg", text:pct(M.pior, 1)}), el("td", {class:"num", text:br(M.vol, 1) + "%"}), el("td", {class:"num", text:M.sharpe == null ? "sem dado" : br(M.sharpe, 2)})]);
    }
    function calcular(){
      var peso = +fPeso.value, cada = +fReb.value, i0 = +fIni.value, valor = Math.max(1000, +fVal.value || 1000000);
      lPeso.textContent = "Bitcoin na carteira: " + peso + "%";
      var S = simular(L, i0, peso / 100, cada, valor), M = metricas(S, L, i0);
      var difAa = M.aa - M.aaB;
      kpis.innerHTML = "";
      [["Valor no fim", reais(M.final), "100% no CDI: " + reais(M.bench)], ["Por ano", pct(M.aa), "CDI: " + pct(M.aaB) + " ao ano"],
       ["Pior queda", pct(M.pior, 1), "do maior valor até o fundo seguinte"], ["Volatilidade", br(M.vol, 1) + "% ao ano", "quanto a carteira oscila"],
       ["Índice de Sharpe", M.sharpe == null ? "sem dado" : br(M.sharpe, 2), "retorno acima do CDI por unidade de risco"]].forEach(function(k, j){
        kpis.appendChild(el("div", {}, [el("p", {class:"rotulo", text:k[0]}), el("div", {class:"v " + (j === 2 ? "neg" : ""), text:k[1]}), el("p", {class:"d", text:k[2]})])); });
      veredito.textContent = peso === 0 ? "Com 0% em bitcoin a carteira é o próprio CDI." :
        "Com " + peso + "% em bitcoin desde " + mesNome(L[i0].m) + ", a carteira rendeu " + pct(M.aa) + " ao ano, " + (difAa >= 0 ? br(difAa, 1) + " ponto" + (Math.abs(difAa) >= 2 ? "s" : "") + " acima" : br(-difAa, 1) + " ponto" + (Math.abs(difAa) >= 2 ? "s" : "") + " abaixo") + " do CDI, e chegou a cair " + br(-M.pior, 1) + "% do pico no pior momento" + (M.pior > -0.5 ? "" : ". A questão é se o cliente aguenta essa queda sem vender") + ".";
      var rows = S.map(function(x){ return {d:x.m + "-01", v:x.v, b:x.bench, dd:x.dd, ddB:x.ddB}; });
      window.EBG.chart(g1, rows, {log:true, grupo:"aloc", series:[{k:"v", n:"Carteira com bitcoin", c:"#fddd10", w:2.4, f:reais}, {k:"b", n:"100% no CDI", c:"#60a5fa", w:2, f:reais}], fy:function(v){ return reais(v).replace("R$ ", ""); }, rotulo:function(r){ return mesNome(r.d.slice(0, 7)); }});
      window.EBG.chart(g2, rows, {grupo:"aloc", max:0, series:[{k:"dd", n:"Carteira com bitcoin", c:"#f87171", w:2, f:function(v){ return pct(v, 1); }}], fy:function(v){ return br(v, 0) + "%"; }, rotulo:function(r){ return mesNome(r.d.slice(0, 7)); }});
      tabPesos.innerHTML = "";
      tabPesos.appendChild(el("thead", {}, [el("tr", {}, ["Peso", "Por ano", "Valor no fim", "Pior queda", "Volatilidade", "Sharpe"].map(function(t){ return el("th", {text:t}); }))]));
      var pesos = [0, 1, 2, 3, 5, 10, 15, 20, 30]; if(pesos.indexOf(peso) < 0){ pesos.push(peso); pesos.sort(function(a, b){ return a - b; }); }
      tabPesos.appendChild(el("tbody", {}, pesos.map(function(p){ return linhaPeso(p, i0, cada, valor, p === peso); })));
      tabAnos.innerHTML = "";
      tabAnos.appendChild(el("thead", {}, [el("tr", {}, ["Ano", "Carteira", "100% CDI", "Diferença", "Bitcoin sozinho"].map(function(t){ return el("th", {text:t}); }))]));
      tabAnos.appendChild(el("tbody", {}, anoAno(S, L, i0).reverse().map(function(a){ var d = a.cart - a.cdi;
        return el("tr", {}, [el("td", {text:a.a + (a.parcial ? " (parcial)" : "")}), el("td", {class:"num " + (a.cart >= 0 ? "pos" : "neg"), text:pct(a.cart)}), el("td", {class:"num", text:pct(a.cdi)}),
          el("td", {class:"num " + (d >= 0 ? "pos" : "neg"), text:pct(d) .replace("%", " p.p.")}), el("td", {class:"num " + (a.btc >= 0 ? "pos" : "neg"), text:pct(a.btc, 0)})]); })));
    }
    [fPeso, fReb, fIni, fVal].forEach(function(f){ f.addEventListener("input", calcular); f.addEventListener("change", calcular); });
    calcular();
  }

  window.EBTrava(box, "Simulador de alocação", "essencial").then(function(){
    return fetch(EB.raiz + "ferramentas/painel_brasil.json?h=" + Math.floor(Date.now()/36e5)).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).then(montar);
  }).catch(function(e){ console.error(e); EB.aviso(box, "Não foi possível carregar os dados agora. Tente recarregar a página.", "erro"); });
})();
