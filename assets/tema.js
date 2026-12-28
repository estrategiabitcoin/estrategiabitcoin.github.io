/* Tema claro, automático ou escuro (como no SkyNeo). Vem no <head> de toda página, logo depois da linha que aplica
   o tema salvo (sem piscar). O CSS do site usa light-dark(claro, escuro) (scripts/tema.py), então trocar o tema é
   só trocar data-theme no <html>. Este arquivo cuida do resto:
   1. o controle discreto "Tema: Automático", como no Glassnode: abre Claro, Automático e Escuro (última linha do menu
      lateral da Plataforma e rodapé das outras páginas; fora da barra de cima);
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
  /* Conta, marcada aqui (antes de pintar) para a Plataforma não piscar aberta: Pro (sessão do Supabase) > conta grátis
     (cadastro) > visitante. Sem conta, a Plataforma fica fechada atrás do convite da conta grátis (decisão de 20/12/2026;
     assets/plataforma.css e assets/plataforma.js). */
  try{ R.setAttribute("data-plano", localStorage.getItem("eb-sessao") ? (({conta:"gratis", essencial:"essencial"})[localStorage.getItem("eb-nivel")] || "pro") : localStorage.getItem("eb-conta") ? "gratis" : "visitante"); }catch(e){}
  /* De onde a pessoa veio (dez/2026): guarda por 30 dias o primeiro link de fora (utm ou site que indicou), para o cadastro
     saber a origem mesmo quando ela entra por outra página. utm interno (site, plataforma) não apaga a de fora. */
  var CO = "eb-origem", INTERNO = /^(site|plataforma)$/;
  try{
    var qo = new URLSearchParams(location.search), us = qo.get("utm_source"), ho = "";
    try{ ho = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; }catch(e){}
    if(/(^|\.)estrategiabitcoin\.(com\.br|github\.io|pages\.dev)$/.test(ho) || /asaas\.com$|supabase\.co$/.test(ho)) ho = "";
    var ant = null; try{ ant = JSON.parse(localStorage.getItem(CO) || "null"); }catch(e){}
    if(ant && Date.now() - ant.em > 2592e6) ant = null;
    var nova = us && !INTERNO.test(us) ? {utm_source:us, utm_medium:qo.get("utm_medium"), utm_campaign:qo.get("utm_campaign")} : ho ? {utm_source:ho, utm_medium:"indicacao", utm_campaign:null} : null;
    if(nova && (!ant || (us && ant.utm_medium === "indicacao"))){ nova.pagina = location.pathname; nova.em = Date.now(); localStorage.setItem(CO, JSON.stringify(nova)); }
    else if(!ant) localStorage.removeItem(CO);
  }catch(e){}
  window.ebOrigem = function(){
    var g = null, p = new URLSearchParams(location.search), s = p.get("utm_source"); try{ g = JSON.parse(localStorage.getItem(CO) || "null"); }catch(e){}
    if(g) return {utm_source:g.utm_source, utm_medium:g.utm_medium, utm_campaign:g.utm_campaign, referrer:null};
    return {utm_source:s, utm_medium:p.get("utm_medium"), utm_campaign:p.get("utm_campaign"), referrer:null};
  };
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
    /* controle discreto, como no Glassnode: uma linha pequena "Tema: Automático" que abre um menu com as 3 opções */
    ".eb-tema{position:relative;display:inline-block;flex:none}" +
    ".eb-tema-bt{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 6px;margin:0 -6px;border:0;border-radius:6px;background:transparent;color:light-dark(#6d727e,#6e717a);font:500 12px/1 Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}" +
    ".eb-tema-bt:hover,.eb-tema-bt[aria-expanded=true]{color:light-dark(#111318,#f4f4f5);background:light-dark(rgba(15,23,42,.05),rgba(255,255,255,.05))}" +
    ".eb-tema-bt:focus-visible,.eb-tema-menu button:focus-visible{outline:2px solid #16a34a;outline-offset:1px}" +
    ".eb-tema svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}" +
    ".eb-tema .eb-meia{fill:currentColor;stroke:none}" +
    ".eb-tema-menu{position:absolute;left:0;bottom:calc(100% + 6px);z-index:80;min-width:176px;display:flex;flex-direction:column;padding:4px;border-radius:8px;background:light-dark(#fff,#17181b);border:1px solid light-dark(#dcdfe4,#2c2d33);box-shadow:0 10px 28px light-dark(rgba(15,23,42,.14),rgba(0,0,0,.5))}" +
    ".eb-tema-menu[hidden]{display:none}" +
    ".eb-tema-menu button{display:flex;align-items:center;gap:8px;padding:8px 10px;border:0;border-radius:6px;background:none;color:light-dark(#2a2d33,#d4d4d8);font:500 13px/1.2 Inter,system-ui,sans-serif;text-align:left;cursor:pointer}" +
    ".eb-tema-menu button:hover{background:light-dark(#f2f3f5,#26272c);color:light-dark(#111318,#fff)}" +
    ".eb-tema-menu button[aria-checked=true]{color:light-dark(#111318,#fff);font-weight:700}" +
    ".eb-tema-menu button[aria-checked=true]::after{content:'';margin-left:auto;width:6px;height:6px;border-radius:50%;background:#16a34a}" +
    /* Plataforma: última linha do menu lateral; resto do site: no rodapé */
    ".pl-lado .eb-tema{display:block;position:sticky;bottom:-20px;z-index:3;margin:auto -10px -20px;padding:6px 16px 10px;background:light-dark(#f2f3f5,#0f1012);border-top:1px solid light-dark(#e3e5e9,#26272c)}" +
    ".eb-tema-rod{margin-top:14px}" +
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

  /* ===== Controle: "Tema: Automático" que abre Claro, Automático e Escuro ===== */
  var ICO = {
    light:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
    auto:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path class="eb-meia" d="M12 3.5a8.5 8.5 0 0 1 0 17z"/></svg>',
    dark:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2z"/></svg>'
  };
  var NOME = {light:"Claro", auto:"Automático", dark:"Escuro"};
  var controles = [];
  function controle(){
    var c = document.createElement("div"), bt = document.createElement("button"), menu = document.createElement("div");
    c.className = "eb-tema";
    bt.type = "button"; bt.className = "eb-tema-bt"; bt.setAttribute("aria-haspopup", "menu"); bt.setAttribute("aria-expanded", "false");
    menu.className = "eb-tema-menu"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", "Tema do site"); menu.hidden = true;
    ["light", "auto", "dark"].forEach(function(v){
      var b = document.createElement("button");
      b.type = "button"; b.dataset.th = v; b.setAttribute("role", "menuitemradio");
      b.innerHTML = ICO[v] + "<span>" + NOME[v] + (v === "auto" ? " (do aparelho)" : "") + "</span>";
      b.addEventListener("click", function(){ tema(v); fecha(); bt.focus(); });
      menu.appendChild(b);
    });
    function fecha(){ menu.hidden = true; bt.setAttribute("aria-expanded", "false"); }
    bt.addEventListener("click", function(e){ e.stopPropagation(); var abre = menu.hidden; menu.hidden = !abre; bt.setAttribute("aria-expanded", String(abre)); if(abre){ var at = menu.querySelector("[aria-checked=true]"); if(at) at.focus(); } });
    document.addEventListener("click", function(e){ if(!menu.hidden && !c.contains(e.target)) fecha(); });
    c.addEventListener("keydown", function(e){
      if(e.key === "Escape" && !menu.hidden){ fecha(); bt.focus(); }
      if((e.key === "ArrowDown" || e.key === "ArrowUp") && !menu.hidden){ e.preventDefault(); var bs = [].slice.call(menu.children), k = bs.indexOf(document.activeElement); bs[(k + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus(); }
    });
    c.appendChild(menu); c.appendChild(bt);
    controles.push({bt:bt, menu:menu}); marcar();
    return c;
  }
  function marcar(){
    var v = salvo();
    controles.forEach(function(x){
      x.bt.innerHTML = ICO[v] + "<span>Tema: " + NOME[v] + "</span>";
      x.bt.setAttribute("aria-label", "Tema do site: " + NOME[v] + ". Trocar");
      [].forEach.call(x.menu.children, function(b){ b.setAttribute("aria-checked", String(b.dataset.th === v)); });
    });
  }
  function por(){
    if(document.querySelector(".eb-tema")) return;
    var lado = document.querySelector(".pl-lado");
    if(lado){ lado.appendChild(controle()); return; }
    var rod = document.querySelector("footer .wrap") || document.querySelector("footer");
    if(rod){ var d = document.createElement("div"); d.className = "eb-tema-rod"; d.appendChild(controle()); rod.appendChild(d); }
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ por(); corMeta(claro()); });
  else { por(); corMeta(claro()); }
  /* a Plataforma monta o menu lateral depois: tenta de novo quando ele aparecer */
  window.addEventListener("load", por);

  window.EBTEMA = {claro:claro, tema:tema, atual:salvo, cor:function(c){ return claro() ? paraClaro(c) : c; }, ao:function(f){ ouvintes.push(f); }, controle:controle};
})();
