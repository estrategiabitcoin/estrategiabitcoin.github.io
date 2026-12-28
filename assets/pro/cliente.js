/* Estratégia Bitcoin · cliente do EB Pro (sem bibliotecas), copiado da escola do ConstruExpert:
   login por link mágico, chamadas ao banco (RPC), arquivos privados por URL assinada e checkout.
   Usa assets/pro/config.js (SUPABASE_URL e SUPABASE_ANON_KEY).
   Tudo o que o site lê e grava passa por funções do banco que conferem as regras (RLS). */
(function(){
  "use strict";
  var C = window.EB_CONFIG || {};
  var URL_SB = (C.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  var CHAVE = (C.SUPABASE_ANON_KEY || "").trim();
  var FUNCOES = (C.FUNCOES_URL || (URL_SB ? URL_SB + "/functions/v1" : "")).replace(/\/+$/, "");
  var K_SESSAO = "eb-sessao";
  var raiz = (document.currentScript && document.currentScript.getAttribute("data-raiz")) || "../";

  function configurado(){ return !!(URL_SB && CHAVE); }
  function cab(token){
    var h = {"apikey": CHAVE, "Content-Type": "application/json"};
    var t = token || (/^eyJ/.test(CHAVE) ? CHAVE : null);
    if(t) h["Authorization"] = "Bearer " + t;
    return h;
  }

  /* ---------- Sessão ---------- */
  function lerSessao(){ try{ return JSON.parse(localStorage.getItem(K_SESSAO) || "null"); }catch(e){ return null; } }
  function gravarSessao(s){ try{ if(s) localStorage.setItem(K_SESSAO, JSON.stringify(s)); else { localStorage.removeItem(K_SESSAO); localStorage.removeItem("eb-nivel"); } }catch(e){} }
  function agora(){ return Math.floor(Date.now() / 1000); }

  function renovar(s){
    return fetch(URL_SB + "/auth/v1/token?grant_type=refresh_token", {method:"POST", headers:cab(), body:JSON.stringify({refresh_token:s.refresh_token})})
      .then(function(r){ if(!r.ok) throw new Error("sessao_expirada"); return r.json(); })
      .then(function(d){
        var n = {access_token:d.access_token, refresh_token:d.refresh_token, expires_at:d.expires_at || (agora() + (d.expires_in || 3600)), user:d.user ? {id:d.user.id, email:d.user.email} : s.user};
        gravarSessao(n); return n;
      })
      .catch(function(e){ gravarSessao(null); throw e; });
  }
  /* Sessão válida (renova se faltar menos de 1 min) ou null. */
  function sessao(){
    var s = lerSessao();
    if(!s || !s.access_token) return Promise.resolve(null);
    if(s.expires_at && s.expires_at - agora() < 60 && s.refresh_token) return renovar(s).catch(function(){ return null; });
    return Promise.resolve(s);
  }

  /* ---------- Login por link mágico ---------- */
  function urlVolta(volta){
    var base = new URL(raiz + "entrar/", location.href);
    if(volta) base.searchParams.set("volta", volta);
    return base.href;
  }
  function enviarLink(email, volta){
    var o = (typeof window.ebOrigem === "function" ? window.ebOrigem() : {}) || {};
    var dados = {origem: "eb-pro", utm_source: o.utm_source || null, utm_medium: o.utm_medium || null, utm_campaign: o.utm_campaign || null, referrer: o.referrer || null};
    return fetch(URL_SB + "/auth/v1/otp?redirect_to=" + encodeURIComponent(urlVolta(volta)), {
      method:"POST", headers:cab(), body:JSON.stringify({email:email, create_user:true, data:dados})
    }).then(function(r){
      if(r.ok) return true;
      return r.json().catch(function(){ return {}; }).then(function(j){
        var e = new Error(j.msg || j.message || j.error_description || ("HTTP " + r.status)); e.status = r.status; throw e;
      });
    });
  }
  /* Volta do e-mail: o Supabase manda os tokens no fragmento (#access_token=...). */
  function processarRetorno(){
    var h = location.hash.replace(/^#/, "");
    if(!h) return Promise.resolve(null);
    var p = new URLSearchParams(h);
    if(p.get("error") || p.get("error_description")){
      history.replaceState(null, "", location.pathname + location.search);
      return Promise.resolve({erro: p.get("error_description") || p.get("error")});
    }
    var at = p.get("access_token");
    if(!at) return Promise.resolve(null);
    history.replaceState(null, "", location.pathname + location.search);
    var s = {access_token:at, refresh_token:p.get("refresh_token"), expires_at: Number(p.get("expires_at")) || (agora() + Number(p.get("expires_in") || 3600)), user:null};
    return fetch(URL_SB + "/auth/v1/user", {headers:cab(at)}).then(function(r){ if(!r.ok) throw new Error("link_invalido"); return r.json(); })
      .then(function(u){ s.user = {id:u.id, email:u.email}; gravarSessao(s); track("login", {}); return {ok:true, sessao:s}; })
      .catch(function(e){ return {erro: e.message}; });
  }
  function sair(){
    var s = lerSessao(); gravarSessao(null);
    if(s && configurado()) fetch(URL_SB + "/auth/v1/logout", {method:"POST", headers:cab(s.access_token)}).catch(function(){});
  }
  function irParaLogin(volta){
    location.href = raiz + "entrar/?volta=" + encodeURIComponent(volta || (location.pathname + location.search));
  }

  /* Pro, Essencial ou grátis, para a Plataforma mostrar o plano certo (só exibição; quem libera dado é o banco). */
  function guardarNivel(fn, d){
    var p = fn === "meu_perfil" ? d : fn === "minha_area" && d ? d.perfil : null;
    if(p && typeof p.pro === "boolean") try{ localStorage.setItem("eb-nivel", p.pro ? "pro" : p.essencial ? "essencial" : "conta"); }catch(e){}
  }

  /* ---------- Banco (RPC) ---------- */
  function rpc(fn, args, tentou){
    if(!configurado()) return Promise.reject(Object.assign(new Error("nao_configurado"), {codigo:"nao_configurado"}));
    return sessao().then(function(s){
      return fetch(URL_SB + "/rest/v1/rpc/" + fn, {method:"POST", headers:cab(s && s.access_token), body:JSON.stringify(args || {})})
        .then(function(r){
          return r.text().then(function(t){
            var d = null; try{ d = t ? JSON.parse(t) : null; }catch(e){ d = t; }
            if(r.ok){ if(s) guardarNivel(fn, d); return d; }
            if(r.status === 401 && s && !tentou){   // token vencido: renova uma vez
              return renovar(s).then(function(){ return rpc(fn, args, true); }, function(){ var e1 = new Error("login_necessario"); e1.codigo = "login_necessario"; throw e1; });
            }
            var e = new Error((d && d.message) || ("HTTP " + r.status)); e.codigo = (d && d.message) || String(r.status); e.status = r.status; throw e;
          });
        });
    });
  }

  /* ---------- Arquivo privado (URL assinada de 60 s) ---------- */
  function assinarArquivo(caminho, nome, segundos){
    return sessao().then(function(s){
      if(!s) throw Object.assign(new Error("login_necessario"), {codigo:"login_necessario"});
      var url = URL_SB + "/storage/v1/object/sign/conteudo/" + caminho.split("/").map(encodeURIComponent).join("/");
      return fetch(url, {method:"POST", headers:cab(s.access_token), body:JSON.stringify({expiresIn: segundos || 60})})
        .then(function(r){ if(!r.ok) throw Object.assign(new Error("arquivo_indisponivel"), {codigo:"arquivo_indisponivel"}); return r.json(); })
        .then(function(d){
          var u = URL_SB + "/storage/v1" + (d.signedURL || d.signedUrl);
          if(nome) u += (u.indexOf("?") < 0 ? "?" : "&") + "download=" + encodeURIComponent(nome);
          return u;
        });
    });
  }

  /* ---------- Checkout (função do servidor) ---------- */
  function checkout(dados){
    return sessao().then(function(s){
      if(!s) throw Object.assign(new Error("login_necessario"), {codigo:"login_necessario"});
      return fetch(FUNCOES + "/checkout", {method:"POST", headers:cab(s.access_token), body:JSON.stringify(dados)})
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
          if(!r.ok) throw Object.assign(new Error(j.erro || ("HTTP " + r.status)), {codigo: j.erro || String(r.status)});
          return j;
        }); });
    });
  }

  /* ---------- Utilidades de tela ---------- */
  function track(ev, d){ if(typeof window.track === "function") window.track(ev, d); }
  function el(tag, attrs, filhos){
    var e = document.createElement(tag);
    if(attrs) for(var k in attrs){ if(!Object.prototype.hasOwnProperty.call(attrs,k) || attrs[k] == null || attrs[k] === false) continue;
      if(k === "class") e.className = attrs[k]; else if(k === "text") e.textContent = attrs[k]; else if(k.slice(0,2) === "on") e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k] === true ? "" : attrs[k]); }
    (filhos || []).forEach(function(f){ if(f == null || f === false) return; e.appendChild(typeof f === "string" ? document.createTextNode(f) : f); });
    return e;
  }
  function reais(c){ return (c / 100).toLocaleString("pt-BR", {style:"currency", currency:"BRL", minimumFractionDigits: c % 100 ? 2 : 0}); }
  function reais2(c){ return (c / 100).toLocaleString("pt-BR", {style:"currency", currency:"BRL"}); }
  function preco(p){
    var d = "à vista no Pix ou no cartão";
    if(p.parcelas_max > 1) d = "à vista no Pix · ou até " + p.parcelas_max + "x de " + reais2(Math.ceil(p.preco_centavos / p.parcelas_max)) + " no cartão";
    return {principal: reais(p.preco_centavos), detalhe: d};
  }
  var ZONAS = {acumulacao:"Acumulação", intermediaria:"Intermediária", euforia:"Euforia"};
  function dolar(v){ return v == null ? "–" : "US$ " + Number(v).toLocaleString("pt-BR", {maximumFractionDigits:0}); }
  /* "AAAA-MM-DD" é um dia, não um instante: lê ao meio-dia para o fuso de Brasília não voltar um dia. */
  function data(iso){ try{ var t = /^\d{4}-\d{2}-\d{2}$/.test(String(iso)) ? iso + "T12:00:00" : iso; return new Date(t).toLocaleDateString("pt-BR", {day:"2-digit", month:"long", year:"numeric"}); }catch(e){ return iso; } }
  /* Texto de aula: parágrafos, "## título" e "- item". Sempre como texto (nunca HTML).
     Endereços https:// viram link clicável (abre em outra aba); o resto continua texto puro. */
  function comLinks(s){
    return s.split(/(https:\/\/[^\s<>"]+)/).map(function(p, i){
      if(i % 2 === 0) return p;
      var fim = (p.match(/[.,;:!?)]+$/) || [""])[0], url = fim ? p.slice(0, -fim.length) : p;
      return [el("a", {class:"link", href:url, target:"_blank", rel:"noopener", text:url}), fim];
    }).reduce(function(a, b){ return a.concat(b); }, []).filter(function(x){ return x !== ""; });
  }
  function textoAula(t){
    var frag = document.createDocumentFragment(), lista = null;
    (t || "").split(/\n/).forEach(function(l){
      l = l.trim();
      if(!l){ lista = null; return; }
      if(/^##\s+/.test(l)){ lista = null; frag.appendChild(el("h3", {text: l.replace(/^##\s+/, "")})); return; }
      if(/^-\s+/.test(l)){ if(!lista){ lista = el("ul"); frag.appendChild(lista); } lista.appendChild(el("li", {}, comLinks(l.replace(/^-\s+/, "")))); return; }
      lista = null; frag.appendChild(el("p", {}, comLinks(l)));
    });
    return frag;
  }
  /* Players permitidos (Panda Video e Bunny Stream). */
  function videoPermitido(u){
    try{ var h = new URL(u).hostname; var ok = (C.VIDEO_HOSTS || ["youtube-nocookie.com", "pandavideo.com.br", "tv.pandavideo.com.br", "iframe.mediadelivery.net", "player.mediadelivery.net"]);
      return new URL(u).protocol === "https:" && ok.some(function(d){ return h === d || h.slice(-(d.length + 1)) === "." + d; }); }catch(e){ return false; }
  }
  function aviso(alvo, texto, tipo){
    alvo.innerHTML = "";
    alvo.appendChild(el("div", {class: "aviso-box " + (tipo || ""), role: "status"}, [texto]));
  }
  function avisoNaoConfigurado(alvo){
    alvo.innerHTML = "";
    alvo.appendChild(el("div", {class:"aviso-box"}, [
      el("b", {text:"O EB Pro está em configuração."}), " Volte em breve ou assine a ",
      el("a", {class:"link", href:(C.LINKS || {}).newsletter || "https://estrategiabitcoin.substack.com/subscribe", target:"_blank", rel:"noopener", text:"newsletter grátis"}), "."
    ]));
  }

  /* Cabeçalho: "Entrar" vira "Minha área" quando há sessão. */
  function marcarCabecalho(){
    var s = lerSessao();
    document.querySelectorAll("[data-entrar]").forEach(function(a){
      if(s && s.access_token){ a.textContent = "Minha conta"; a.setAttribute("href", raiz + "membros/"); }
    });
  }
  /* Menu do celular: um botão "Menu" abre a lista de links do cabeçalho. Marca a página atual da área Pro. */
  function menuCelular(){
    var nav = document.querySelector(".top nav"), wrap = document.querySelector(".top .wrap");
    if(!nav || !wrap || wrap.querySelector(".menu-bt")) return;
    if(!nav.id) nav.id = "nav-top";
    var pg = (location.pathname.match(/membros\/([a-z]+)\//) || [])[1] || (/\/membros\/?(index\.html)?$/.test(location.pathname) ? "painel" : "");
    nav.querySelectorAll("[data-pg]").forEach(function(a){ if(a.getAttribute("data-pg") === pg) a.setAttribute("aria-current", "page"); });
    var b = el("button", {type:"button", class:"menu-bt", "aria-controls":nav.id, "aria-expanded":"false", text:"Menu"});
    b.addEventListener("click", function(){ var on = !nav.classList.contains("aberto"); nav.classList.toggle("aberto", on); b.setAttribute("aria-expanded", String(on)); b.textContent = on ? "Fechar" : "Menu"; });
    nav.addEventListener("click", function(e){ if(e.target.tagName === "A"){ nav.classList.remove("aberto"); b.setAttribute("aria-expanded", "false"); b.textContent = "Menu"; } });
    wrap.appendChild(b);
  }
  document.addEventListener("DOMContentLoaded", function(){ marcarCabecalho(); menuCelular(); });

  window.EB = {
    configurado: configurado, sessao: sessao, enviarLink: enviarLink, processarRetorno: processarRetorno, sair: sair,
    irParaLogin: irParaLogin, rpc: rpc, assinarArquivo: assinarArquivo, checkout: checkout,
    el: el, reais: reais, reais2: reais2, preco: preco, ZONAS: ZONAS, dolar: dolar, data: data, textoAula: textoAula,
    videoPermitido: videoPermitido, aviso: aviso, avisoNaoConfigurado: avisoNaoConfigurado, raiz: raiz, track: track
  };
})();
