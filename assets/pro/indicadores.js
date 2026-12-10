/* EB Pro · /membros/indicadores/: gráficos históricos dos indicadores do nó do EB (estilo Glassnode).
   O dado vem só pela função serie_indicadores (membro Pro). A página desenha; não exporta o dado bruto. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  var COR = {preco:"#ffffff", realizado:"#fddd10", curto:"#f87171", longo:"#16a34a", mvrv:"#fddd10", lucro:"#16a34a"};
  var ONDAS_COR = ["#fef08a","#fde047","#facc15","#f59e0b","#f97316","#ef4444","#a855f7","#6366f1","#3b82f6","#0ea5e9","#14b8a6","#16a34a"];
  var usd = function(v){ return v == null ? "–" : "US$ " + Math.round(v).toLocaleString("pt-BR"); };
  var num = function(v, c){ return v == null ? "–" : Number(v).toLocaleString("pt-BR", {minimumFractionDigits:c, maximumFractionDigits:c}); };
  var pct = function(v){ return v == null ? "–" : num(v, 1) + "%"; };

  // i: posição na linha da série [dia, preço, realizado, curto, longo, mvrv, lucro, ondas[]]
  var METRICAS = [
    {id:"realizado", nome:"Preço realizado", log:true, fmt:usd, linhas:[["Preço",1,COR.preco],["Preço realizado",2,COR.realizado]],
     texto:"Custo médio de todo o bitcoin em circulação: cada moeda vale o preço do dia em que se moveu pela última vez. Quando o preço cai abaixo dele, a rede inteira está, em média, no prejuízo; historicamente foi a zona de acumulação."},
    {id:"custos", nome:"Custo de curto e longo prazo", log:true, fmt:usd, linhas:[["Preço",1,COR.preco],["Curto prazo (< 155 dias)",3,COR.curto],["Longo prazo (155 dias ou mais)",4,COR.longo]],
     texto:"Custo médio de quem mexeu nas moedas nos últimos 155 dias (curto prazo) e de quem segura há mais tempo (longo prazo). O custo do curto prazo costuma virar suporte nas altas e resistência nas quedas."},
    {id:"mvrv", nome:"MVRV e Zona Richter", log:false, fmt:function(v){ return num(v, 2); }, linhas:[["MVRV",5,COR.mvrv]], faixas:[[0,1,"rgba(22,163,74,.14)","Acumulação"],[3,null,"rgba(248,113,113,.14)","Euforia"]],
     texto:"Preço dividido pelo preço realizado. Abaixo de 1: acumulação. Entre 1 e 3: intermediária. Acima de 3: euforia. É a régua da Zona Richter."},
    {id:"lucro", nome:"Oferta em lucro", log:false, fmt:pct, min:0, max:100, linhas:[["Oferta em lucro",6,COR.lucro]], area:true,
     texto:"Parte do bitcoin em circulação que foi comprada abaixo do preço de hoje. Perto de 100% indica mercado aquecido; abaixo de 50%, a maioria está no prejuízo."},
    {id:"ondas", nome:"Ondas HODL", ondas:true, fmt:pct,
     texto:"Quanto da oferta está parado em cada faixa de idade, desde a última vez que as moedas se moveram. Faixas jovens crescendo indicam moedas antigas sendo vendidas; faixas velhas crescendo indicam acumulação."}
  ];
  var PERIODOS = [["1 ano",365],["2 anos",730],["4 anos",1461],["Tudo",0]];
  var estado = {m:METRICAS[0], dias:1461, dados:null, faixas:[]};

  var lista = el("nav", {class:"ind-lista", "aria-label":"Indicadores"});
  var titulo = el("h2", {class:"disp"}), valor = el("div", {class:"ind-valor"}), quando = el("div", {class:"pequeno suave"});
  var periodos = el("div", {class:"periodos", role:"group", "aria-label":"Período"});
  var fig = el("div", {class:"grafico"}), dica = el("div", {class:"dica"}), legenda = el("ul", {class:"legenda"}), texto = el("p", {class:"ind-texto suave"});
  var svgNS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("role", "img");
  fig.appendChild(svg); fig.appendChild(dica);

  METRICAS.forEach(function(m){
    var b = el("button", {type:"button", text:m.nome, "data-id":m.id});
    b.addEventListener("click", function(){ estado.m = m; desenharTudo(); });
    lista.appendChild(b);
  });
  PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1])});
    b.addEventListener("click", function(){ estado.dias = p[1]; desenharTudo(); });
    periodos.appendChild(b);
  });

  function linhasNoPeriodo(){
    var s = estado.dados || [];
    if(!estado.dias || !s.length) return s;
    var fim = new Date(s[s.length - 1][0] + "T00:00:00Z").getTime(), ini = fim - estado.dias * 864e5;
    return s.filter(function(r){ return new Date(r[0] + "T00:00:00Z").getTime() >= ini; });
  }
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }
  function dataCurta(d, longo){ var x = new Date(d + "T12:00:00Z"); return x.toLocaleDateString("pt-BR", longo ? {day:"2-digit", month:"short", year:"numeric"} : {month:"short", year:"2-digit"}); }

  function desenhar(){
    var W = fig.clientWidth, H = fig.clientHeight, m = estado.m, rows = linhasNoPeriodo();
    if(!W || !H) return;
    if(rows.length < 2){ svg.innerHTML = ""; return; }
    var estreito = W < 520, pe = estreito ? 46 : 64, pd = 12, pt = 14, pb = 28;
    var n = rows.length, x = function(i){ return pe + (W - pe - pd) * i / (n - 1); };
    var out = [];
    if(m.ondas){
      var y0 = function(v){ return pt + (H - pt - pb) * (1 - v / 100); };
      var acum = rows.map(function(){ return 0; });
      ONDAS_COR.forEach(function(cor, k){
        var topo = [], base = [];
        rows.forEach(function(r, i){ var o = r[7] || []; base.push(x(i).toFixed(1) + "," + y0(acum[i]).toFixed(1)); acum[i] += Number(o[k] || 0); topo.push(x(i).toFixed(1) + "," + y0(acum[i]).toFixed(1)); });
        out.push('<polygon fill="' + cor + '" fill-opacity=".85" points="' + topo.concat(base.reverse()).join(" ") + '"/>');
      });
      [0,25,50,75,100].forEach(function(v){ out.push('<text x="' + (pe - 6) + '" y="' + (y0(v) + 4) + '" text-anchor="end">' + v + '%</text>'); });
      estado.escala = {y:y0};
    } else {
      var vals = [];
      rows.forEach(function(r){ m.linhas.forEach(function(l){ var v = r[l[1]]; if(v != null && v > 0) vals.push(Number(v)); }); });
      var lo = m.min != null ? m.min : Math.min.apply(null, vals), hi = m.max != null ? m.max : Math.max.apply(null, vals);
      if(m.id === "mvrv"){ lo = Math.min(lo, .5); hi = Math.max(hi, 3.4); }
      var f = m.log ? Math.log10 : function(v){ return v; };
      var a = f(lo) - (m.log ? .05 : 0), b = f(hi) + (m.log ? .05 : 0);
      var y = function(v){ return pt + (H - pt - pb) * (1 - (f(Math.max(v, 1e-9)) - a) / (b - a)); };
      (m.faixas || []).forEach(function(fx){
        var ya = y(fx[1] == null ? hi * 1.2 : fx[1]), yb = y(Math.max(fx[0], lo));
        ya = Math.max(pt, ya); out.push('<rect x="' + pe + '" y="' + ya.toFixed(1) + '" width="' + (W - pe - pd) + '" height="' + Math.max(0, yb - ya).toFixed(1) + '" fill="' + fx[2] + '"/>');
        out.push('<text x="' + (pe + 8) + '" y="' + (ya + 14).toFixed(1) + '">' + esc(fx[3]) + '</text>');
      });
      var marcas = [];
      if(m.log){ for(var e = Math.floor(a); e <= Math.ceil(b); e++) [1,2,5].forEach(function(k){ var v = k * Math.pow(10, e); if(f(v) >= a && f(v) <= b) marcas.push(v); }); }
      else { var passo = (hi - lo) / 4; for(var t = 0; t <= 4; t++) marcas.push(lo + passo * t); }
      if(estreito && marcas.length > 5) marcas = marcas.filter(function(_, i){ return i % 2 === 0; });
      marcas.forEach(function(v){
        var yy = y(v).toFixed(1);
        out.push('<line x1="' + pe + '" x2="' + (W - pd) + '" y1="' + yy + '" y2="' + yy + '" stroke="#333"/>');
        var rot = m.log ? (v >= 1000 ? (v / 1000).toLocaleString("pt-BR") + (estreito ? "k" : " mil") : String(v)) : (m.id === "lucro" ? Math.round(v) + "%" : num(v, 1));
        out.push('<text x="' + (pe - 6) + '" y="' + (Number(yy) + 4) + '" text-anchor="end">' + esc(rot) + '</text>');
      });
      m.linhas.forEach(function(l){
        var pts = [];
        rows.forEach(function(r, i){ var v = r[l[1]]; if(v != null && v > 0) pts.push(x(i).toFixed(1) + "," + y(Number(v)).toFixed(1)); });
        if(m.area && pts.length) out.push('<polygon fill="' + l[2] + '" fill-opacity=".18" points="' + x(0).toFixed(1) + "," + y(lo).toFixed(1) + " " + pts.join(" ") + " " + x(n - 1).toFixed(1) + "," + y(lo).toFixed(1) + '"/>');
        out.push('<polyline fill="none" stroke="' + l[2] + '" stroke-width="' + (l[1] === 1 ? 1.4 : 2) + '" stroke-linejoin="round" points="' + pts.join(" ") + '"/>');
      });
      estado.escala = {y:y};
    }
    var qt = W < 420 ? 2 : estreito ? 3 : 6;
    for(var k = 0; k <= qt; k++){ var i = Math.round((n - 1) * k / qt); out.push('<text x="' + x(i).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="' + (k === 0 ? "start" : k === qt ? "end" : "middle") + '">' + esc(dataCurta(rows[i][0])) + '</text>'); }
    out.push('<line id="mira" x1="0" x2="0" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#a3a3a3" stroke-dasharray="3 3" visibility="hidden"/>');
    svg.innerHTML = out.join("");
    svg.setAttribute("aria-label", m.nome + ", de " + dataCurta(rows[0][0], true) + " a " + dataCurta(rows[n - 1][0], true));
    estado.geo = {x:x, n:n, rows:rows, pe:pe, pd:pd, W:W};
  }

  function mover(ev){
    var g = estado.geo; if(!g) return;
    var r = fig.getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
    var i = Math.round((px - g.pe) / (g.W - g.pe - g.pd) * (g.n - 1)); i = Math.max(0, Math.min(g.n - 1, i));
    var row = g.rows[i], m = estado.m, xx = g.x(i);
    var mira = svg.getElementById ? svg.getElementById("mira") : svg.querySelector("#mira");
    if(mira){ mira.setAttribute("x1", xx); mira.setAttribute("x2", xx); mira.setAttribute("visibility", "visible"); }
    dica.innerHTML = "";
    dica.appendChild(el("b", {text:dataCurta(row[0], true)}));
    if(m.ondas){
      var o = row[7] || [], jovem = 0, velho = 0;
      o.forEach(function(v, k){ if(k < 6) jovem += Number(v); else velho += Number(v); });
      dica.appendChild(el("div", {text:"Menos de 1 ano: " + pct(jovem)}));
      dica.appendChild(el("div", {text:"1 ano ou mais: " + pct(velho)}));
    } else m.linhas.forEach(function(l){ dica.appendChild(el("div", {}, [el("i", {style:"display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:" + l[2]}), l[0] + ": " + m.fmt(row[l[1]])])); });
    dica.style.display = "block";
    var w = dica.offsetWidth; dica.style.left = Math.min(Math.max(8, xx + 12), r.width - w - 8) + "px"; dica.style.top = "12px";
  }
  function sair(){ dica.style.display = "none"; var mira = svg.querySelector("#mira"); if(mira) mira.setAttribute("visibility", "hidden"); }
  fig.addEventListener("mousemove", mover); fig.addEventListener("touchmove", mover, {passive:true});
  fig.addEventListener("mouseleave", sair); fig.addEventListener("touchend", sair);

  function desenharTudo(){
    var m = estado.m, s = estado.dados || [], ult = s[s.length - 1];
    lista.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-id") === m.id)); });
    periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); });
    titulo.textContent = m.nome;
    if(ult){
      if(m.ondas){ var o = ult[7] || []; var v = 0; o.forEach(function(x, k){ if(k >= 6) v += Number(x); }); valor.textContent = pct(v) + " parado há 1 ano ou mais"; }
      else valor.textContent = m.fmt(ult[m.linhas[m.linhas.length > 1 ? 1 : 0][1]]);
      quando.textContent = "Último dado: " + dataCurta(ult[0], true) + " · nó próprio do EB";
    }
    legenda.innerHTML = "";
    (m.ondas ? estado.faixas.map(function(f, k){ return [f.replace("<", "menos de ").replace(">", "mais de "), 0, ONDAS_COR[k]]; }) : m.linhas).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:"background:" + l[2] + (m.ondas ? ";height:10px;width:10px" : "")}), l[0]]));
    });
    texto.textContent = m.texto;
    desenhar();
  }

  function montar(d){
    estado.dados = (d && d.serie) || []; estado.faixas = (d && d.faixas) || [];
    box.innerHTML = "";
    box.appendChild(el("p", {class:"rotulo", text:"EB Pro · indicadores on-chain"}));
    box.appendChild(el("h1", {class:"disp", text:"Indicadores do nó do EB"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:68ch", text:"Calculados todo dia a partir do nó de Bitcoin do próprio EB: cada moeda avaliada pelo preço do dia em que se moveu pela última vez."}));
    if(!estado.dados.length){ box.appendChild(el("div", {class:"aviso-box", style:"margin-top:16px", text:"Os gráficos aparecem aqui assim que o nó do EB entregar o primeiro dia de dados."})); return; }
    var principal = el("div", {}, [el("div", {class:"ind-topo"}, [el("div", {}, [titulo, valor, quando]), periodos]), fig, legenda, texto]);
    box.appendChild(el("div", {class:"ind", style:"margin-top:24px"}, [lista, principal]));
    var ro = new ResizeObserver(function(){ desenhar(); }); ro.observe(fig);
    desenharTudo();
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return EB.rpc("serie_indicadores", {p_dias:0}).then(montar);
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
    box.innerHTML = "";
    if(e && e.codigo === "so_membros_pro"){
      box.appendChild(el("h1", {class:"disp", text:"Indicadores do EB Pro"}));
      box.appendChild(el("p", {text:"Os gráficos históricos do nó do EB são para membros Pro."}));
      box.appendChild(el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text:"Conhecer o EB Pro"}));
      return;
    }
    EB.aviso(box, "Não foi possível carregar os indicadores agora. Tente de novo em instantes.", "erro");
  });
})();
