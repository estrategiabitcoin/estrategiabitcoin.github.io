/* Estratégia Bitcoin · calculadora aberta de /bitcoin-x-cdi/ (sem conta).
   Mesmo dinheiro, nas mesmas datas, em bitcoin, no CDI e na poupança. Lê ferramentas/painel_brasil.json (mensal, desde ago/2015).
   O primeiro valor entra no fim do mês escolhido; o aporte entra no fim de cada mês seguinte, até o mês passado. */
(function(){
  "use strict";
  var $ = function(i){ return document.getElementById(i); }, sel = $("c-de"); if(!sel) return;
  var MES = "jan fev mar abr mai jun jul ago set out nov dez".split(" "), L = [];
  function num(e){ return Math.min(1e9, Number(String(e.value).replace(/[^0-9]/g, "")) || 0); }
  function rs(v){ return "R$ " + Math.round(v).toLocaleString("pt-BR"); }
  function rot(m){ return MES[Number(m.slice(5)) - 1] + "/" + m.slice(0, 4); }
  function conta(i0, ini, mes){
    var n = L.length - 1, btc = ini / L[i0].btc_brl, cdi = ini, pou = ini, ipc = ini, pos = ini, s = [[L[i0].m, ini, ini, ini]];
    for(var i = i0 + 1; i <= n; i++){
      var l = L[i]; cdi *= 1 + (l.cdi || 0) / 100; pou *= 1 + (l.poupanca || 0) / 100; ipc *= 1 + (l.ipca || 0) / 100;
      if(i < n){ btc += mes / l.btc_brl; cdi += mes; pou += mes; ipc += mes; pos += mes; }
      s.push([l.m, btc * l.btc_brl, cdi, pos]);
    }
    return {btc:btc * L[n].btc_brl, cdi:cdi, pou:pou, ipc:ipc, posto:pos, serie:s};
  }
  function grafico(s){
    var W = Math.max(280, $("c-graf").clientWidth || 800), H = W < 500 ? 240 : 300, X = 8, B = 28, max = Math.max.apply(null, s.map(function(r){ return Math.max(r[1], r[2], r[3]); })) * 1.05 || 1, n = Math.max(1, s.length - 1);
    var x = function(i){ return X + (W - 2 * X) * i / n; }, y = function(v){ return H - B - (H - B - 22) * v / max; };
    var ln = function(c, cor, extra){ return '<polyline fill="none" stroke="' + cor + '" stroke-width="3" stroke-linejoin="round"' + (extra || "") + ' points="' + s.map(function(r, i){ return x(i).toFixed(1) + "," + y(r[c]).toFixed(1); }).join(" ") + '"/>'; };
    $("c-graf").innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Valor mês a mês em bitcoin e no CDI"><line x1="' + X + '" x2="' + (W - X) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--linha)"/>' +
      ln(3, "var(--texto-suave)", ' stroke-dasharray="4 6" opacity=".7"') + ln(2, "var(--cdi)") + ln(1, "var(--btc)") +
      '<g font-size="14" font-weight="600"><text x="' + X + '" y="14" fill="var(--btc)">Bitcoin</text><text x="' + (X + 74) + '" y="14" fill="var(--cdi)">CDI</text><text x="' + (X + 116) + '" y="14" fill="var(--texto-suave)">' + (W < 500 ? "Você pôs" : "Dinheiro que você pôs (tracejado)") + '</text></g>' +
      '<g font-size="13" fill="var(--texto-suave)"><text x="' + X + '" y="' + (H - 8) + '">' + rot(s[0][0]) + '</text><text x="' + (W - X) + '" y="' + (H - 8) + '" text-anchor="end">' + rot(s[s.length - 1][0]) + "</text></g></svg>";
  }
  function atualizar(){
    var ini = num($("c-ini")), mes = num($("c-mes")), r = conta(Number(sel.value), ini, mes);
    $("r-btc").textContent = rs(r.btc); $("r-cdi").textContent = rs(r.cdi); $("r-pou").textContent = rs(r.pou); $("r-ipc").textContent = rs(r.ipc);
    var alto = 0, queda = 0; for(var i = Number(sel.value); i < L.length; i++){ alto = Math.max(alto, L[i].btc_brl); queda = Math.max(queda, 1 - L[i].btc_brl / alto); }
    $("c-frase").textContent = !r.posto ? "Digite um valor para começar." :
      "Você pôs " + rs(r.posto) + ". " + (r.btc > r.cdi ? "O bitcoin rendeu mais" : "O CDI rendeu mais") + " neste período, com " + rs(Math.abs(r.btc - r.cdi)) + " de diferença. No caminho, o preço do bitcoin em reais chegou a cair " + Math.round(queda * 100) + "%.";
    if(r.posto) grafico(r.serie); else $("c-graf").innerHTML = "";
  }
  var tm; window.addEventListener("resize", function(){ clearTimeout(tm); tm = setTimeout(function(){ if(L.length) atualizar(); }, 150); });
  function formatar(e){ var v = num(e); e.value = v ? v.toLocaleString("pt-BR") : ""; }
  fetch("../ferramentas/painel_brasil.json").then(function(r){ return r.json(); }).then(function(d){
    var c = d.mensal.cols; L = d.mensal.linhas.map(function(l){ var o = {}; c.forEach(function(k, i){ o[k] = l[i]; }); return o; });
    for(var i = L.length - 2; i >= 0; i--){ var o = document.createElement("option"); o.value = i; o.textContent = rot(L[i].m); sel.appendChild(o); }
    sel.value = String(Math.max(0, L.length - 61));
    ["c-ini", "c-mes"].forEach(function(i){ $(i).addEventListener("input", function(){ formatar(this); atualizar(); }); }); sel.addEventListener("change", atualizar);
    atualizar();
  }).catch(function(){ $("c-frase").textContent = "Não foi possível carregar os dados agora. Tente de novo em alguns minutos."; });
})();
