/* Tema claro, automático ou escuro (como no SkyNeo). Vem no <head> de toda página, logo depois da linha que aplica
   o tema salvo (sem piscar). O CSS do site usa light-dark(claro, escuro) (scripts/tema.py), então trocar o tema é
   só trocar data-theme no <html>. Este arquivo cuida do resto:
   1. os botões Claro, Auto e Escuro (no menu lateral da Plataforma e no cabeçalho das outras páginas);
   2. as cores dos gráficos (Lightweight Charts não lê CSS): no claro, linha branca vira quase preta, grade e texto
      escurecem, amarelo e verde claro ficam mais fortes; ao trocar de tema os gráficos abertos mudam na hora;
   3. as cores fixas dos gráficos em SVG (grade, eixos, linha branca), por CSS.
   Guardado em localStorage "eb-tema": light, dark ou nada (automático, segue o aparelho).
   Use EBTEMA.claro() para saber o tema e EBTEMA.ao(fn) para ser avisado quando ele mudar. */
(function(){
  "use strict";
  var CH = "eb-tema", R = document.documentElement;
  function salvo(){ try{ var t = localStorage.getItem(CH); return t === "light" || t === "dark" ? t : "auto"; }catch(e){ return "auto"; } }
  function aplicar(v){ if(v === "light" || v === "dark") R.setAttribute("data-theme", v); else R.removeAttribute("data-theme"); }
  aplicar(salvo());
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  function claro(){ var t = R.getAttribute("data-theme"); return t ? t === "light" : !!(mq && mq.matches); }
  var ouvintes = [], ultimo = claro();
  function avisar(){
    var c = claro(); corMeta(c);
    if(c === ultimo) return; ultimo = c;
    redesenhar(c);
    ouvintes.slice().forEach(function(f){ try{ f(c); }catch(e){} });
  }
  function tema(v){
    try{ if(v === "light" || v === "dark") localStorage.setItem(CH, v); else localStorage.removeItem(CH); }catch(e){}
    aplicar(v); marcar(); avisar();
  }
  if(mq){ if(mq.addEventListener) mq.addEventListener("change", avisar); else if(mq.addListener) mq.addListener(avisar); }
  window.addEventListener("storage", function(e){ if(e.key === CH){ aplicar(salvo()); marcar(); avisar(); } });

  /* cor da barra do navegador no celular */
  function corMeta(c){
    var m = document.querySelector('meta[name="theme-color"]');
    if(m){ if(!m.dataset.escuro) m.dataset.escuro = m.getAttribute("content") || "#0d0e10"; m.setAttribute("content", c ? "#f5f6f8" : m.dataset.escuro); }
  }

  /* ===== Cores dos gráficos no claro ===== */
  function ler(c){
    if(typeof c !== "string") return null;
    var s = c.trim(), m;
    if(s.charAt(0) === "#"){
      var h = s.slice(1);
      if(!/^[0-9a-f]+$/i.test(h)) return null;
      if(h.length === 3 || h.length === 4) h = h.split("").map(function(x){ return x + x; }).join("");
      if(h.length !== 6 && h.length !== 8) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    if((m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i))) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
    return null;
  }
  function hx(n){ n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? "0" : "") + n.toString(16); }
  function escreve(r, g, b, a){ return a >= 0.999 ? "#" + hx(r) + hx(g) + hx(b) : "rgba(" + Math.round(r) + "," + Math.round(g) + "," + Math.round(b) + "," + (+a.toFixed(3)) + ")"; }
  function paraHsl(r, g, b){
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if(d){ s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function deHsl(h, s, l){
    function f(p, q, t){ if(t < 0) t += 1; if(t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    if(!s) return [l * 255, l * 255, l * 255];
    var q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }
  function lum(r, g, b){ function c(x){ x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); } return .2126 * c(r) + .7152 * c(g) + .0722 * c(b); }
  var memo = {};
  function paraClaro(c){
    if(memo.hasOwnProperty(c)) return memo[c];
    var v = ler(c), out = c;
    if(v){
      var r = v[0], g = v[1], b = v[2], a = v[3], hsl = paraHsl(r, g, b), neutra = Math.max(r, g, b) - Math.min(r, g, b) < 28, l = hsl[2];
      if(neutra){
        if(a < .999){ out = l > .85 ? escreve(15, 23, 42, a) : l < .2 && a >= .6 ? escreve(255, 255, 255, a) : c; }
        else { var l2 = 1 - l; if(l > .35 && l < .75) l2 = Math.min(l2, .42); l2 = Math.max(.12, Math.min(.9, l2)); var x = deHsl(.6, .06, l2); out = escreve(x[0], x[1], x[2], 1); }
      } else if(a >= .5 && lum(r, g, b) > .3){
        var h = hsl[0], s = hsl[1], k = l;
        while(k > .08){ var y = deHsl(h, s, k); if(lum(y[0], y[1], y[2]) <= .22) break; k -= .02; }
        var z = deHsl(h, Math.min(1, s * 1.05), k); out = escreve(z[0], z[1], z[2], a);
      }
    }
    return (memo[c] = out);
  }
  function plano(o){ return o && typeof o === "object" && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype; }
  function mapa(o){
    if(typeof o === "string") return ler(o) ? paraClaro(o) : o;
    if(Array.isArray(o)) return o.map(mapa);
    if(plano(o)){ var n = {}; for(var k in o) n[k] = mapa(o[k]); return n; }
    return o;
  }
  function soCores(o){
    var n = null;
    if(!plano(o)) return n;
    for(var k in o){ var v = o[k];
      if(typeof v === "string" && ler(v)) (n = n || {})[k] = v;
      else if(Array.isArray(v) && v.length && v.every(function(x){ return plano(x); })){ var arr = v.map(function(x){ return soCores(x) || {}; }); if(arr.some(function(x){ return Object.keys(x).length; })) (n = n || {})[k] = v; }
      else if(plano(v)){ var s = soCores(v); if(s) (n = n || {})[k] = s; } }
    return n;
  }
  function junta(a, b){ for(var k in b){ if(plano(b[k]) && plano(a[k])) junta(a[k], b[k]); else a[k] = b[k]; } return a; }
  function temCorPonto(d){ return d && d.length && plano(d[0]) && ["color", "lineColor", "topColor", "bottomColor", "wickColor", "borderColor"].some(function(k){ return d[0][k] != null || (d[d.length - 1] && d[d.length - 1][k] != null); }); }

  var graficos = [], soltos = [];
  function aplicaCores(reg, c){ try{ var o = c ? mapa(reg.cores) : reg.cores; if(Object.keys(o).length) reg.ap(o); return true; }catch(e){ return false; } }
  function embrulhaOpcoes(obj, op){
    var reg = {cores:soCores(op) || {}, ap:obj.applyOptions.bind(obj)};
    obj.applyOptions = function(o){ var s = soCores(o); if(s) junta(reg.cores, s); return reg.ap(claro() ? mapa(o) : o); };
    return reg;
  }
  function embrulhaSerie(se, op, g){
    var reg = embrulhaOpcoes(se, op); reg.linhas = []; reg.obj = se;
    var sd = se.setData.bind(se), up = se.update ? se.update.bind(se) : null, cpl = se.createPriceLine.bind(se);
    se.setData = function(d){ reg.dados = temCorPonto(d) ? d : null; reg.sd = sd; return sd(reg.dados && claro() ? d.map(mapa) : d); };
    if(up) se.update = function(p){ var r = up(plano(p) && claro() ? mapa(p) : p); if(reg.dados && plano(p)){ try{ var u = reg.dados[reg.dados.length - 1]; if(u && u.time === p.time) reg.dados[reg.dados.length - 1] = p; else reg.dados = reg.dados.concat([p]); }catch(e){} } return r; };
    se.createPriceLine = function(o){ var pl = cpl(claro() ? mapa(o) : o); reg.linhas.push(embrulhaOpcoes(pl, o)); return pl; };
    g.series.push(reg);
    return se;
  }
  function embrulhaGrafico(ch, op){
    var g = embrulhaOpcoes(ch, op); g.series = []; g.obj = ch;
    var as = ch.addSeries.bind(ch), rs = ch.removeSeries.bind(ch), rm = ch.remove.bind(ch);
    ch.addSeries = function(tipo, o, pane){ var se = as(tipo, claro() ? mapa(o || {}) : o, pane); return embrulhaSerie(se, o || {}, g); };
    ch.removeSeries = function(se){ g.series = g.series.filter(function(r){ return r.obj !== se; }); return rs(se); };
    ch.remove = function(){ graficos = graficos.filter(function(x){ return x !== g; }); return rm(); };
    graficos.push(g);
    return ch;
  }
  function redesenhar(c){
    graficos = graficos.filter(function(g){
      if(!aplicaCores(g, c)) return false;
      g.series.forEach(function(s){
        aplicaCores(s, c); s.linhas.forEach(function(l){ aplicaCores(l, c); });
        if(s.dados && s.sd){ try{ s.sd(c ? s.dados.map(mapa) : s.dados); }catch(e){} }
      });
      return true;
    });
    soltos = soltos.filter(function(x){ try{ x.refaz(c); return true; }catch(e){ return false; } });
  }
  function embrulhaLW(L){
    if(!L || L.__ebTema) return L;
    var W = {}, ds = Object.getOwnPropertyNames(L);
    ds.forEach(function(k){ var d = Object.getOwnPropertyDescriptor(L, k); try{ Object.defineProperty(W, k, d.get ? {get:d.get, enumerable:true} : {value:d.value, enumerable:true, writable:true}); }catch(e){} });
    if(L.createChart) W.createChart = function(el, o){ return embrulhaGrafico(L.createChart(el, claro() ? mapa(o || {}) : o), o || {}); };
    if(L.createTextWatermark) W.createTextWatermark = function(p, o){
      var w = L.createTextWatermark(p, claro() ? mapa(o || {}) : o), reg = embrulhaOpcoes(w, o || {});
      soltos.push({refaz:function(c){ if(!aplicaCores(reg, c)) throw 0; }}); if(soltos.length > 120) soltos.shift(); return w; };
    if(L.createSeriesMarkers) W.createSeriesMarkers = function(se, ms, o){
      var orig = ms, mk = L.createSeriesMarkers(se, ms && claro() ? ms.map(mapa) : ms, o), sm = mk.setMarkers.bind(mk);
      mk.setMarkers = function(m){ orig = m; return sm(m && claro() ? m.map(mapa) : m); };
      soltos.push({refaz:function(c){ if(orig) sm(c ? orig.map(mapa) : orig); }}); if(soltos.length > 120) soltos.shift(); return mk; };
    W.__ebTema = true;
    return W;
  }
  var LW = window.LightweightCharts ? embrulhaLW(window.LightweightCharts) : undefined;
  try{ Object.defineProperty(window, "LightweightCharts", {configurable:true, enumerable:true, get:function(){ return LW; }, set:function(v){ LW = embrulhaLW(v); }}); }catch(e){}

  /* ===== Estilo dos botões e das cores fixas dos SVG ===== */
  var css = document.createElement("style");
  css.id = "eb-tema-css";
  css.textContent =
    ".eb-tema{display:inline-grid;grid-template-columns:repeat(3,auto);gap:2px;padding:2px;border-radius:8px;background:light-dark(#e6e8ec,#1e1f23);border:1px solid light-dark(#dcdfe4,#26272c);flex:none}" +
    ".eb-tema button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:28px;min-width:30px;padding:0 9px;border:0;border-radius:6px;background:transparent;color:light-dark(#5b5f68,#a1a3ab);font:700 12px/1 Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}" +
    ".eb-tema button:hover{color:light-dark(#111318,#fff)}" +
    ".eb-tema button[aria-pressed=true]{background:light-dark(#fff,#2c2e35);color:light-dark(#111318,#fff);box-shadow:0 1px 2px light-dark(rgba(15,23,42,.14),rgba(0,0,0,.45))}" +
    ".eb-tema button:focus-visible{outline:2px solid #16a34a;outline-offset:1px}" +
    ".eb-tema svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}" +
    ".eb-tema .eb-meia{fill:currentColor;stroke:none}" +
    ".eb-tema.so-icone button{padding:0;width:30px}" +
    ".eb-tema-caixa{margin-top:auto;padding:16px 6px 2px;display:flex;flex-direction:column;gap:7px}" +
    /* no menu lateral da Plataforma fica preso embaixo, à vista mesmo com a lista longa */
    ".pl-lado .eb-tema-caixa{position:sticky;bottom:-20px;z-index:3;margin:auto -10px -20px;padding:10px 16px 14px;background:light-dark(#f2f3f5,#0f1012);border-top:1px solid light-dark(#e3e5e9,#26272c)}" +
    ".eb-tema-caixa>span{font:500 .64rem/1 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:light-dark(#6d727e,#6e717a);padding:0 4px}" +
    ".eb-tema-caixa .eb-tema{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}" +
    ".top .eb-tema,.cab .eb-tema{margin-left:12px}" +
    "@media (min-width:961px) and (max-width:1120px){.cab .wrap{gap:14px}.cab .wrap>nav a{padding:8px 8px}}" +
    ".top .logo b{white-space:nowrap}" +
    "@media (min-width:861px) and (max-width:1100px){.top .wrap{gap:18px}.top .nav{gap:16px}}" +
    "@media (max-width:860px){.top .eb-tema{margin-left:auto}.top .eb-tema~.menu-eb{margin-left:8px}}" +
    "@media (max-width:420px){.top .eb-tema,.cab .eb-tema{margin-left:6px}.top .eb-tema{margin-left:auto}.eb-tema.so-icone button{width:26px;min-width:26px}}" +
    /* SVG desenhados com cor fixa (gráficos das páginas e o URPD) */
    "svg [stroke='#2b2b2b' i]{stroke:light-dark(#e1e3e7,#2b2b2b)}" +
    "svg [stroke='#555' i],svg [stroke='#555555' i]{stroke:light-dark(#a9acb3,#555)}" +
    "svg [stroke='#888' i]{stroke:light-dark(#6b6f78,#888)}" +
    "svg [stroke='#fff' i],svg [stroke='#ffffff' i]{stroke:light-dark(#1f2329,#fff)}" +
    "svg [stroke='#171717' i]{stroke:light-dark(#ffffff,#171717)}" +
    "svg [fill='#8a8a8a' i]{fill:light-dark(#5f636b,#8a8a8a)}" +
    "svg [fill='#6e717a' i]{fill:light-dark(#5f636b,#6e717a)}" +
    "svg [stroke='#fddd10' i]{stroke:light-dark(#a88f00,#fddd10)}" +
    "svg text[fill='#fddd10' i]{fill:light-dark(#8a7600,#fddd10)}";
  (document.head || R).appendChild(css);

  /* ===== Botões ===== */
  var ICO = {
    light:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
    auto:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path class="eb-meia" d="M12 3.5a8.5 8.5 0 0 1 0 17z"/></svg>',
    dark:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2z"/></svg>'
  };
  var NOME = {light:"Claro", auto:"Auto", dark:"Escuro"};
  var DICA = {light:"Tema claro", auto:"Tema automático: segue o aparelho", dark:"Tema escuro"};
  var grupos = [];
  function botoes(soIcone){
    var g = document.createElement("div");
    g.className = "eb-tema" + (soIcone ? " so-icone" : "");
    g.setAttribute("role", "group"); g.setAttribute("aria-label", "Tema do site");
    ["light", "auto", "dark"].forEach(function(v){
      var b = document.createElement("button");
      b.type = "button"; b.dataset.th = v; b.title = DICA[v]; b.setAttribute("aria-label", DICA[v]);
      b.innerHTML = ICO[v] + (soIcone ? "" : "<span>" + NOME[v] + "</span>");
      b.addEventListener("click", function(){ tema(v); });
      g.appendChild(b);
    });
    grupos.push(g); marcar();
    return g;
  }
  function marcar(){ var v = salvo(); grupos.forEach(function(g){ [].forEach.call(g.children, function(b){ b.setAttribute("aria-pressed", String(b.dataset.th === v)); }); }); }
  function por(){
    if(document.querySelector(".eb-tema")) return;
    var lado = document.querySelector(".pl-lado");
    if(lado){ var cx = document.createElement("div"); cx.className = "eb-tema-caixa"; var sp = document.createElement("span"); sp.textContent = "Tema"; cx.appendChild(sp); cx.appendChild(botoes(false)); lado.appendChild(cx); return; }
    var dir = document.querySelector("header.cab .dir");
    if(dir){ dir.insertBefore(botoes(true), dir.firstChild); return; }
    var top = document.querySelector("header.top .wrap");
    if(top){ var antes = top.querySelector(".btn-pro, .menu-eb"); if(antes) top.insertBefore(botoes(true), antes); else top.appendChild(botoes(true)); }
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ por(); corMeta(claro()); });
  else { por(); corMeta(claro()); }
  /* a Plataforma monta o menu lateral depois: tenta de novo quando ele aparecer */
  window.addEventListener("load", por);

  window.EBTEMA = {claro:claro, tema:tema, atual:salvo, cor:function(c){ return claro() ? paraClaro(c) : c; }, ao:function(f){ ouvintes.push(f); }, botoes:botoes};
})();
