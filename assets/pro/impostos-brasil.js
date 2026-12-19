/* EB Pro · /membros/impostos-brasil/: impostos do Brasil, no estilo do Impostômetro.
   No topo, o contador ao vivo (estimativa do EB, conta mais abaixo em aoVivo). Depois, quatro blocos: evolução anual da arrecadação federal (nominal e corrigida pelo IPCA), arrecadação total da Receita
   Federal ano a ano (tabela), dias trabalhados para pagar impostos (IBPT) e arrecadação por categoria (tributo a tributo).
   Dado: ferramentas/impostos_brasil.json, montado à mão a partir dos relatórios mensais da Receita Federal e do estudo do IBPT.
   Atualizar: total do ano e tributos no relatório de janeiro (sai em fevereiro); dias trabalhados no fim de maio; o parcial do
   ano a cada relatório mensal; a carga tributária do Tesouro (União, estados e municípios) quando sair o boletim anual (abril). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("impostos-box");
  if(!box) return;

  function br(v, d){ return Number(v).toLocaleString("pt-BR", {minimumFractionDigits:d || 0, maximumFractionDigits:d || 0}); }
  /* valores do JSON em R$ milhões; na tela, o número inteiro em reais (pedido do fundador em 19/12/2026: nada de "tri" ou "bi") */
  function reais(v){ return "R$ " + br(Math.round(v)); }
  function cheio(mi){ return reais(mi * 1e6); }
  var tri = cheio, bi = cheio, grande = cheio;
  function pct(v, d){ return v == null || !isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + br(Math.abs(v), d == null ? 1 : d) + "%"; }
  function dataBR(iso){ var M = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"]; return +iso.slice(8, 10) + " de " + M[+iso.slice(5, 7) - 1]; }
  function ano(r){ return r.d.slice(0, 4); }
  var eixoAno = function(d){ return d.slice(0, 4); };

  function secao(id, rotulo, titulo, texto){
    var s = el("section", {id:id, style:"margin-top:44px"});
    s.appendChild(el("p", {class:"rotulo", text:rotulo}));
    s.appendChild(el("h2", {class:"disp", text:titulo}));
    if(texto) s.appendChild(el("p", {class:"suave", style:"max-width:76ch", text:texto}));
    box.appendChild(s); return s;
  }
  function fonte(s, txt, url){ s.appendChild(el("p", {class:"fp-nota"}, ["Fonte: " + txt + ". ", url ? el("a", {class:"link", href:url, target:"_blank", rel:"noopener", text:"Ver a fonte"}) : null])); }

  /* Contador ao vivo, como o do Impostômetro, mas com a conta do EB a partir de dado oficial:
     1. União: o acumulado do ano no último relatório da Receita (P.nominal, até o fim do mês P.ate) e, dali até 31/12,
        a velocidade que leva ao total do ano projetado (o mesmo peso que esses meses tiveram no ano anterior).
        Ano novo sem relatório ainda: o total projetado do ano passado, crescido no mesmo ritmo, dividido pelo ano.
     2. Brasil inteiro (União, estados e municípios): a parte da Receita que é tributo (administrada pela RFB) vezes
        a carga tributária do governo geral sobre a do governo central, do boletim do Tesouro.
     É estimativa: o número exato do ano só sai nos relatórios oficiais. */
  var MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  function inicioAno(a){ return Date.UTC(a, 0, 1, 3); }            /* 00h de 1º de janeiro em Brasília */
  function aoVivo(D, L, P, T, CT){
    var porAno = {}; L.forEach(function(x){ porAno[x.a] = x.n; });
    var agora = Date.now(), Y = new Date(agora - 3 * 36e5).getUTCFullYear();
    var anoAnt = porAno[P.ano - 1], proj = anoAnt ? P.nominal * anoAnt / P.nominal_ano_anterior : P.nominal * 12 / (MESES.indexOf(P.ate) + 1);
    var base, t0, vel;                                                 /* R$ milhões e milissegundos */
    if(P.ano === Y){
      var m = MESES.indexOf(P.ate);
      t0 = Date.UTC(P.ano, m + 1, 1, 3); base = P.nominal;
      vel = (proj - P.nominal) / (inicioAno(Y + 1) - t0);
    } else {
      var cresc = P.nominal / P.nominal_ano_anterior, projY = proj * Math.pow(cresc, Y - P.ano);
      t0 = inicioAno(Y); base = 0; vel = projY / (inicioAno(Y + 1) - t0);
    }
    var tributo = T.administradas_rfb / T.total, fator = CT.governo_geral / CT.governo_central;
    function uniao(t){ return (base + vel * (t - t0)) * 1e6; }
    function brasil(t){ return uniao(t) * tributo * fator; }

    var caixa = el("div", {class:"eb-vivo"});
    var vB = el("div", {class:"eb-vivo-n"}), vU = el("div", {class:"eb-vivo-n eb-vivo-n2"}), vS = el("p", {class:"eb-vivo-s"});
    caixa.appendChild(el("p", {class:"rotulo"}, [el("span", {class:"eb-vivo-ponto"}), "Ao vivo · impostos pagos em " + Y]));
    caixa.appendChild(el("p", {class:"eb-vivo-t", text:"Brasil inteiro: União, estados e municípios"}));
    caixa.appendChild(vB);
    caixa.appendChild(el("p", {class:"eb-vivo-t", text:"Só a União (arrecadação federal)"}));
    caixa.appendChild(vU);
    caixa.appendChild(vS);
    caixa.appendChild(el("p", {class:"fp-nota", text:"Estimativa do Estratégia Bitcoin, não é número oficial. União: o acumulado de " + P.ano + " até " + P.ate + " na Receita Federal (" + reais(P.nominal * 1e6) + ") e, daí em diante, a velocidade que leva ao total do ano projetado pelo peso desses meses em " + (P.ano - 1) + ". Brasil inteiro: a parte da arrecadação federal que é tributo vezes a carga tributária de União, estados e municípios (" + br(CT.governo_geral, 2) + "% do PIB) sobre a da União (" + br(CT.governo_central, 2) + "%), do boletim de " + CT.ano + " do Tesouro Nacional."}));
    box.appendChild(caixa);
    var segundo = vel * 1e6 * tributo * fator * 1000;
    vS.textContent = "Cerca de " + reais(segundo) + " por segundo no Brasil inteiro, " + reais(segundo * 86400) + " por dia.";
    function pinta(){ var t = Date.now(); vB.textContent = reais(brasil(t)); vU.textContent = reais(uniao(t)); }
    pinta();
    var reduz = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setInterval(pinta, reduz ? 1000 : 120);
  }

  function montar(D){
    var A = D.arrecadacao_anual, L = A.linhas.map(function(l){ return {a:l[0], n:l[1], r:l[2]}; });
    L.forEach(function(x, i){ x.vr = i ? (x.r / L[i - 1].r - 1) * 100 : null; x.vn = i ? (x.n / L[i - 1].n - 1) * 100 : null; });
    var ult = L[L.length - 1], dez = L[L.length - 11], P = D.parcial, DT = D.dias_trabalhados, at = DT.ano_atual, T = D.por_tributo, CT = D.carga_tributaria;

    box.appendChild(el("p", {class:"rotulo", text:"EB Pro · impostos do Brasil"}));
    box.appendChild(el("h1", {class:"disp", text:"Quanto o Estado leva, ano a ano"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:76ch", text:"O tamanho da conta que o brasileiro paga: a arrecadação federal desde " + L[0].a + " (início da série da Receita), em reais de cada ano e corrigida pela inflação, quantos dias do ano se trabalha só para pagar tributos e de onde sai cada real. Dados oficiais da Receita Federal e o estudo anual do IBPT. É o pano de fundo de por que guardar valor fora do alcance da inflação e da tributação importa."}));

    aoVivo(D, L, P, T, CT);

    var k = el("div", {class:"fp-kpis", style:"grid-template-columns:repeat(auto-fit,minmax(250px,1fr))"});
    [["Arrecadação federal " + ult.a, tri(ult.n), pct(ult.vr) + " acima da inflação, recorde da série", ""],
     ["Em " + P.ano + ", até " + P.ate, tri(P.nominal), pct(P.var_real) + " real sobre o mesmo período de " + (P.ano - 1), "pos"],
     ["Dias de trabalho para o imposto", at.dias + " dias", br(at.pct_renda, 1) + "% da renda; livre só em " + dataBR(at.liberdade), "neg"],
     ["Carga tributária " + CT.ano, br(CT.governo_geral, 1) + "% do PIB", "União " + br(CT.governo_central, 1) + "%, estados " + br(CT.estados, 1) + "% e municípios " + br(CT.municipios, 1) + "% (Tesouro Nacional)", "neg"],
     ["Em 10 anos, corrigido pela inflação", pct((ult.r / dez.r - 1) * 100, 0), dez.a + " a " + ult.a + ": " + tri(dez.r) + " para " + tri(ult.r) + " (reais de hoje)", "neg"]
    ].forEach(function(x){ k.appendChild(el("div", {}, [el("p", {class:"rotulo", text:x[0]}), el("div", {class:"v " + x[3], style:/^R\$/.test(x[1]) ? "font-size:1.2rem;overflow-wrap:anywhere" : null, text:x[1]}), el("p", {class:"d", text:x[2]})])); });
    box.appendChild(k);

    /* 1. Evolução anual da arrecadação federal */
    var s1 = secao("evolucao", "Receita Federal · " + L[0].a + " a " + ult.a, "Evolução anual da arrecadação federal",
      "A linha amarela está em reais de " + A.real_base.replace(" (IPCA)", "") + " (corrigida pelo IPCA): é o crescimento de verdade, sem a inflação. A azul é o valor arrecadado em reais de cada ano. De " + L[0].a + " a " + ult.a + ", a arrecadação corrigida cresceu " + pct((ult.r / L[0].r - 1) * 100, 0) + ".");
    var g1 = el("div", {class:"grafico", style:"height:360px"}); s1.appendChild(g1);
    s1.appendChild(el("ul", {class:"legenda"}, [el("li", {}, [el("i", {style:"background:#fddd10"}), "Corrigida pela inflação (reais de " + A.real_base.replace(" (IPCA)", "") + ")"]), el("li", {}, [el("i", {style:"background:#60a5fa"}), "Em reais de cada ano"])]));
    s1.appendChild(el("h3", {text:"Variação real de cada ano"}));
    var g2 = el("div", {class:"grafico", style:"height:220px"}); s1.appendChild(g2);
    var rows = L.map(function(x){ return {d:x.a + "-07-01", n:x.n * 1e6, r:x.r * 1e6, vr:x.vr}; });
    var fTri = reais;
    window.EBG.chart(g1, rows, {grupo:"arrec", series:[{k:"r", n:"Corrigida (IPCA)", c:"#fddd10", w:2.4, f:fTri}, {k:"n", n:"Em reais de cada ano", c:"#60a5fa", w:2, f:fTri}],
      fy:function(v){ return br(Math.round(v)); }, rotulo:ano, fmtData:eixoAno, fmtEixo:eixoAno, titulo:"Arrecadação federal por ano", fonte:"Receita Federal"});
    window.EBG.chart(g2, rows.slice(1), {grupo:"arrec", bars:true, series:[{k:"vr", n:"Variação real", c:"#4cbf7a", f:function(v){ return pct(v); }}],
      fy:function(v){ return br(v, 0) + "%"; }, rotulo:ano, fmtData:eixoAno, fmtEixo:eixoAno, titulo:"Variação real da arrecadação federal", fonte:"Receita Federal"});
    fonte(s1, A.fonte + ". Inclui as receitas administradas por outros órgãos (royalties, dividendos de estatais)", A.fonte_url);

    /* 2. Arrecadação total RFB por ano */
    var s2 = secao("por-ano", "Receita Federal · tabela", "Arrecadação total da Receita Federal por ano",
      "Total geral das receitas federais em cada ano civil, de janeiro a dezembro. " + P.ano + " ainda está em andamento: até " + P.ate + " foram " + tri(P.nominal) + ", contra " + tri(P.nominal_ano_anterior) + " no mesmo período de " + (P.ano - 1) + ".");
    var tab = el("table", {});
    tab.appendChild(el("thead", {}, [el("tr", {}, ["Ano", "Arrecadado", "Variação", "Corrigido pela inflação", "Variação real"].map(function(t){ return el("th", {text:t}); }))]));
    var corpo = [el("tr", {class:"atual"}, [el("td", {text:P.ano + " (até " + P.ate + ")"}), el("td", {class:"num", text:grande(P.nominal)}), el("td", {class:"num", text:pct((P.nominal / P.nominal_ano_anterior - 1) * 100)}), el("td", {class:"num", text:"–"}), el("td", {class:"num pos", text:pct(P.var_real)})])];
    L.slice().reverse().forEach(function(x){ corpo.push(el("tr", {}, [el("td", {text:String(x.a)}), el("td", {class:"num", text:grande(x.n)}), el("td", {class:"num", text:pct(x.vn)}), el("td", {class:"num", text:grande(x.r)}), el("td", {class:"num " + (x.vr == null ? "" : x.vr >= 0 ? "pos" : "neg"), text:pct(x.vr)})])); });
    tab.appendChild(el("tbody", {}, corpo));
    s2.appendChild(el("div", {class:"tab-wrap"}, [tab]));
    fonte(s2, A.fonte + "; parcial de " + P.ano + ": " + P.fonte + ". Valores corrigidos a preços de " + A.real_base, A.fonte_url);

    /* 3. Dias trabalhados para pagar impostos */
    var DL = DT.linhas, d0 = DL[0], pico = Math.max.apply(null, DL.map(function(x){ return x[1]; }));
    var s3 = secao("dias", "IBPT · " + d0[0] + " a " + at.ano, "Dias trabalhados para pagar impostos",
      "Em " + at.ano + ", o brasileiro trabalhou " + at.dias + " dias, de 1º de janeiro a " + dataBR(at.liberdade) + ", só para pagar tributos: " + br(at.pct_renda, 2) + "% da renda bruta. Em " + d0[0] + " eram " + d0[1] + " dias. O pico da série foi " + pico + " dias, de 2016 a 2019.");
    var g3 = el("div", {class:"grafico", style:"height:300px"}); s3.appendChild(g3);
    window.EBG.chart(g3, DL.map(function(x){ return {d:x[0] + "-07-01", dias:x[1]}; }), {estilo:"colunas", series:[{k:"dias", n:"Dias de trabalho", c:"#f87171", f:function(v){ return br(v) + " dias"; }}],
      min:0, fy:function(v){ return br(v); }, rotulo:ano, fmtData:eixoAno, fmtEixo:eixoAno, titulo:"Dias trabalhados para pagar impostos", fonte:"IBPT"});
    var grade = el("div", {class:"grade", style:"margin-top:18px"});
    function barras(titulo, itens){
      var c = el("div", {class:"cartao"}, [el("b", {text:titulo})]);
      itens.forEach(function(x){ c.appendChild(el("div", {style:"margin-top:12px"}, [
        el("div", {style:"display:flex;justify-content:space-between;gap:12px;font-size:.92rem"}, [el("span", {text:x[0]}), el("span", {class:"num", style:"font-family:var(--mono)", text:x[2] + " dias · " + br(x[1], 2) + "%"})]),
        el("div", {style:"height:8px;background:var(--linha);border-radius:4px;margin-top:6px;overflow:hidden"}, [el("div", {style:"height:100%;width:" + (x[2] / 365 * 100 * 2).toFixed(1) + "%;max-width:100%;background:#f87171"})])])); });
      return c;
    }
    grade.appendChild(barras("De onde vêm os dias em " + at.ano, at.por_tipo));
    grade.appendChild(barras("Por faixa de renda em " + at.ano, at.por_faixa));
    s3.appendChild(grade);
    s3.appendChild(el("p", {class:"suave pequeno", style:"margin-top:10px", text:"A barra cheia é meio ano (182 dias). Quem ganha menos paga mais em consumo, embutido no preço; quem ganha mais, mais em imposto de renda."}));
    fonte(s3, DT.fonte);

    /* 4. Arrecadação por categoria */
    var s4 = secao("categorias", "Receita Federal · " + T.ano, "Arrecadação por categoria",
      "De onde saíram os " + tri(T.total) + " arrecadados pela União em " + T.ano + ", tributo a tributo. Em cima, agrupados pelo que é tributado; embaixo, um por um.");
    var G = T.grupos, somaG = {};
    T.itens.forEach(function(x){ somaG[x.g] = (somaG[x.g] || 0) + x.v; });
    var ordemG = Object.keys(G).sort(function(a, b){ return (somaG[b] || 0) - (somaG[a] || 0); });
    var pilha = el("div", {style:"display:flex;height:34px;border-radius:6px;overflow:hidden;margin:16px 0 10px", role:"img", "aria-label":"Participação de cada grupo na arrecadação federal de " + T.ano});
    ordemG.forEach(function(g){ var p = somaG[g] / T.total * 100; pilha.appendChild(el("div", {title:G[g][0] + ": " + br(p, 1) + "%", style:"width:" + p.toFixed(2) + "%;background:" + G[g][2]})); });
    s4.appendChild(pilha);
    var gg = el("div", {class:"grade"});
    ordemG.forEach(function(g){ gg.appendChild(el("div", {class:"cartao", style:"border-top:4px solid " + G[g][2]}, [
      el("p", {class:"rotulo", text:G[g][0]}), el("div", {class:"numero"}, [el("b", {text:bi(somaG[g])}), el("span", {text:br(somaG[g] / T.total * 100, 1) + "% do total · " + G[g][1]})])])); });
    s4.appendChild(gg);
    var H = D.por_grupo_historico;
    if(H){
      var hc = H.cols, ordemH = ordemG.filter(function(g){ return hc.indexOf(g) > 0; }), h0 = H.linhas[0], hU = H.linhas[H.linhas.length - 1];
      var parte = function(l, g){ var t = 0; for(var j = 1; j < l.length; j++) t += l[j]; return l[hc.indexOf(g)] / t * 100; };
      s4.appendChild(el("h3", {text:"Cada grupo desde " + h0[0] + ", corrigido pela inflação"}));
      s4.appendChild(el("p", {class:"suave pequeno", style:"max-width:76ch", text:"Em reais de hoje (IPCA). Renda e lucro passou de " + br(parte(h0, "renda"), 0) + "% da arrecadação em " + h0[0] + " para " + br(parte(hU, "renda"), 0) + "% em " + hU[0] + "; consumo e produção foi de " + br(parte(h0, "consumo"), 0) + "% para " + br(parte(hU, "consumo"), 0) + "%."}));
      var g4 = el("div", {class:"grafico", style:"height:340px"}); s4.appendChild(g4);
      var fBi = reais;
      window.EBG.chart(g4, H.linhas.map(function(l){ var o = {d:l[0] + "-07-01"}; hc.forEach(function(c, j){ if(j) o[c] = l[j] * 1e6; }); return o; }),
        {series:ordemH.map(function(g){ return {k:g, n:G[g][0], c:G[g][2], w:2, f:fBi}; }), fy:function(v){ return br(Math.round(v)); }, rotulo:ano, fmtData:eixoAno, fmtEixo:eixoAno, titulo:"Arrecadação federal por grupo, corrigida pela inflação", fonte:"Receita Federal"});
      s4.appendChild(el("ul", {class:"legenda"}, ordemH.map(function(g){ return el("li", {}, [el("i", {style:"background:" + G[g][2]}), G[g][0]]); })));
      s4.appendChild(el("p", {class:"fp-nota", text:H.nota}));
    }
    s4.appendChild(el("h3", {text:"Tributo a tributo"}));
    var maior = T.itens.reduce(function(m, x){ return Math.max(m, x.v); }, 0), lista = el("div", {style:"max-width:900px"});
    T.itens.slice().sort(function(a, b){ return b.v - a.v; }).forEach(function(x){
      lista.appendChild(el("div", {style:"display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:center;padding:8px 0;border-bottom:1px solid var(--linha)"}, [
        el("span", {style:"font-size:.95rem", text:x.n}),
        el("span", {style:"font-family:var(--mono);font-size:.9rem;white-space:nowrap", text:bi(x.v) + " · " + br(x.v / T.total * 100, 1) + "%"}),
        el("div", {style:"grid-column:1/-1;height:6px;background:var(--linha);border-radius:3px;overflow:hidden"}, [el("div", {style:"height:100%;width:" + (x.v / maior * 100).toFixed(1) + "%;background:" + G[x.g][2]})])])); });
    s4.appendChild(lista);
    var ir = T.itens.filter(function(x){ return /^IR/.test(x.n); }).reduce(function(s, x){ return s + x.v; }, 0);
    s4.appendChild(el("p", {class:"suave pequeno", style:"margin-top:12px", text:"Somado, o imposto de renda (empresas, retido na fonte e declaração) deu " + bi(ir) + ", " + br(ir / T.total * 100, 1) + "% de tudo. As receitas administradas pela Receita Federal foram " + tri(T.administradas_rfb) + "; o resto vem de outros órgãos."}));
    fonte(s4, T.fonte, A.fonte_url);

    box.appendChild(el("p", {class:"fp-nota", style:"margin-top:36px", text:"Dados atualizados em " + D.atualizado.split("-").reverse().join("/") + ". Conteúdo educativo, não é recomendação de investimento nem consultoria tributária."}));
  }

  window.EBTrava(box, "Impostos do Brasil").then(function(){
    return fetch(EB.raiz + "ferramentas/impostos_brasil.json?h=" + Math.floor(Date.now() / 36e5)).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).then(montar);
  }).catch(function(e){ console.error(e); EB.aviso(box, "Não foi possível carregar os dados agora. Tente recarregar a página.", "erro"); });
})();
