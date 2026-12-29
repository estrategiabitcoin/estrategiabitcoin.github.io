/* /textos/: textos do Substack no site. Lista (todos), leitura (?t=slug) e ebook (?ebook=todos ou ?ebook=2026).
   O corpo de um texto pago só sai do banco para quem tem o EB Pro (texto_ler, textos_ebook). Esta página só desenha.
   O HTML do Substack passa por uma lista de etiquetas permitidas (EBTextos.limpar) antes de entrar na página. */
(function(){
  "use strict";
  var OK = {P:1,H2:1,H3:1,H4:1,STRONG:1,B:1,EM:1,I:1,A:1,UL:1,OL:1,LI:1,BLOCKQUOTE:1,FIGURE:1,FIGCAPTION:1,IMG:1,BR:1,HR:1,CODE:1,PRE:1,SUP:1,SUB:1};
  var FORA = {SCRIPT:1,STYLE:1,IFRAME:1,OBJECT:1,EMBED:1,FORM:1,BUTTON:1,INPUT:1,SVG:1,TEMPLATE:1,NOSCRIPT:1};
  var IMG = /^https:\/\/(substackcdn\.com|substack-post-media\.s3\.amazonaws\.com|bucketeer-[a-z0-9-]+\.s3\.amazonaws\.com)\//;
  function limpar(html){
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html"), saida = document.createElement("div");
    (function copia(de, para){ [].forEach.call(de.childNodes, function(n){
      if(n.nodeType === 3){ para.appendChild(document.createTextNode(n.textContent)); return; }
      if(n.nodeType !== 1) return;
      var tag = n.tagName.toUpperCase();
      if(FORA[tag] || /subscription-widget|button-wrapper|paywall-jump|image-link-expand/.test(n.getAttribute("class") || "")) return;
      if(tag === "H1") tag = "H2";
      if(!OK[tag]){ copia(n, para); return; }
      var e = document.createElement(tag.toLowerCase());
      if(tag === "A"){ var h = n.getAttribute("href") || ""; if(!/^https:\/\//.test(h) || n.querySelector("img")){ copia(n, para); return; } e.href = h; e.target = "_blank"; e.rel = "noopener"; }
      if(tag === "IMG"){ var s = n.getAttribute("src") || ""; if(!IMG.test(s)) return; e.src = s; e.alt = n.getAttribute("alt") || ""; e.loading = "lazy"; }
      para.appendChild(e); copia(n, e);
    }); })(doc.body.firstChild, saida);
    return saida;
  }
  window.EBTextos = {limpar: limpar};

  var box = document.getElementById("textos-box"); if(!box) return;
  var EB = window.EB, el = EB.el, q = new URLSearchParams(location.search);
  function erro(t){ box.innerHTML = ""; EB.aviso(box, t, "erro"); }
  function selo(n){ return el("span", {class:"tx-selo " + n, text: n === "aberto" ? "Grátis" : "Pro"}); }
  function minutos(p){ return Math.max(1, Math.round(p / 200)) + " min"; }
  function link(t){ return "?t=" + encodeURIComponent(t.slug); }
  function ano(iso){ return new Intl.DateTimeFormat("en", {year:"numeric", timeZone:"America/Sao_Paulo"}).format(new Date(iso)); }

  function lista(){
    EB.rpc("textos_lista").then(function(d){
      var ts = d.textos || []; box.innerHTML = "";
      box.appendChild(el("p", {class:"rot amarelo", text:"Pesquisa"}));
      box.appendChild(el("h1", {text:"Textos"}));
      box.appendChild(el("p", {class:"sub", text:"Os textos do Estratégia Bitcoin em um só lugar. Os gratuitos são abertos; os do EB Pro abrem com o plano Pro."}));
      if(!ts.length){ box.appendChild(el("p", {class:"sub"}, ["Os textos estão chegando aqui. Enquanto isso, leia no ", el("a", {class:"tx-volta", href:"https://estrategiabitcoin.substack.com/archive", target:"_blank", rel:"noopener", text:"Substack"}), "."])); return; }
      var pagos = ts.filter(function(t){ return t.nivel === "pago"; });
      if(pagos.length){
        var anos = pagos.map(function(t){ return ano(t.publicado_em); }).filter(function(a, i, v){ return v.indexOf(a) === i; });
        box.appendChild(el("div", {class:"porta"}, [
          el("h2", {text:"Os textos do EB Pro em ebook"}),
          el("p", {text: d.le_pagos ? "Incluído no seu plano. Abra e salve em PDF para ler onde quiser." : pagos.length + " textos reunidos em um ebook, para quem tem o EB Pro."}),
          el("div", {class:"bts"}, d.le_pagos
            ? [el("a", {class:"bt bt-1", href:"?ebook=todos", text:"Abrir o ebook completo"})].concat(anos.length > 1 ? anos.map(function(a){ return el("a", {class:"bt bt-2", href:"?ebook=" + a, text:"Só " + a}); }) : [])
            : [el("a", {class:"bt bt-1", href:"../planos/", text:"Ver os planos"})])]));
      }
      var filtro = "todos", busca = el("input", {type:"search", placeholder:"Buscar por título", "aria-label":"Buscar por título"});
      var ul = el("ul", {class:"tx-lista"}), cont = el("p", {class:"meta", role:"status"});
      var bts = [["todos","Todos"],["aberto","Grátis"],["pago","Pro"]].map(function(f){
        return el("button", {type:"button", class:"tx-f", "aria-pressed": String(f[0] === filtro), text:f[1], onclick:function(){
          filtro = f[0]; bts.forEach(function(b){ b.setAttribute("aria-pressed", String(b === this)); }, this); desenhar(); }}); });
      function norm(s){ return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
      function desenhar(){
        var v = ts.filter(function(t){ return (filtro === "todos" || t.nivel === filtro) && norm(t.titulo + " " + t.subtitulo).indexOf(norm(busca.value.trim())) >= 0; });
        cont.textContent = v.length === 1 ? "1 texto" : v.length + " textos"; ul.innerHTML = "";
        v.forEach(function(t){ ul.appendChild(el("li", {}, [el("a", {href:link(t)}, [
          el("span", {class:"meta"}, [selo(t.nivel), " " + EB.data(t.publicado_em) + " · " + minutos(t.palavras)]),
          el("b", {text:t.titulo}), t.subtitulo ? el("span", {class:"tx-sub", text:t.subtitulo}) : null])])); });
      }
      busca.addEventListener("input", desenhar);
      box.appendChild(el("div", {class:"tx-barra"}, bts.concat(busca))); box.appendChild(cont); box.appendChild(ul); desenhar();
    }).catch(function(){ erro("Não foi possível carregar os textos agora. Tente de novo em instantes."); });
  }

  function ler(slug){
    if(!/^[a-z0-9-]+$/.test(slug)) return erro("Texto não encontrado.");
    EB.rpc("texto_ler", {p_slug:slug}).then(function(t){
      if(!t || t.erro) return erro("Texto não encontrado.");
      document.title = t.titulo + " · Estratégia Bitcoin"; box.innerHTML = "";
      box.appendChild(el("p", {}, [el("a", {href:"./", class:"tx-volta", text:"Todos os textos"})]));
      box.appendChild(el("p", {class:"meta"}, [selo(t.nivel), " " + EB.data(t.publicado_em) + " · " + minutos(t.palavras)]));
      box.appendChild(el("h1", {text:t.titulo}));
      if(t.subtitulo) box.appendChild(el("p", {class:"sub", text:t.subtitulo}));
      if(!t.liberado){
        box.appendChild(el("div", {class:"porta", style:"margin-top:28px"}, [
          el("h2", {text:"Este texto é do EB Pro."}),
          el("p", {text: t.logado ? "O EB Pro não está ativo neste e-mail." : "Já tem o EB Pro? Entre com o e-mail da compra."}),
          el("div", {class:"bts"}, [el("a", {class:"bt bt-1", href:"../planos/", text:"Ver os planos"}),
            t.logado ? null : el("a", {class:"bt bt-2", href:"../entrar/?volta=" + encodeURIComponent(location.pathname + location.search), text:"Entrar"})])]));
        return;
      }
      var c = limpar(t.html || ""); c.className = "corpo"; box.appendChild(c);
      box.appendChild(el("div", {class:"fim"}, ["Conteúdo educativo. Não é recomendação de investimento.",
        el("div", {class:"bts"}, [el("a", {class:"bt bt-2", href:"https://estrategiabitcoin.substack.com/p/" + slug, target:"_blank", rel:"noopener", text:"Comentar no Substack"}), el("a", {class:"bt bt-2", href:"./", text:"Ver mais textos"})])]));
    }).catch(function(){ erro("Não foi possível abrir o texto agora. Tente de novo."); });
  }

  function ebook(v){
    var a = /^\d{4}$/.test(v) ? Number(v) : null;
    EB.rpc("textos_ebook", {p_ano:a}).then(function(d){
      var ts = d.textos || []; if(!ts.length) return erro("Ainda não há textos neste ebook.");
      document.title = "Estratégia Bitcoin, textos do EB Pro" + (a ? " " + a : ""); box.innerHTML = ""; document.body.classList.add("eb-ebook");
      var bt = el("button", {class:"bt bt-1", type:"button", text:"Salvar em PDF"});
      bt.addEventListener("click", function(){
        bt.disabled = true; bt.textContent = "Preparando as imagens…";
        var is = [].slice.call(box.querySelectorAll("img"));
        is.forEach(function(i){ i.loading = "eager"; });
        var todas = Promise.all(is.map(function(i){ return i.complete ? null : new Promise(function(ok){ i.onload = i.onerror = ok; }); }));
        Promise.race([todas, new Promise(function(ok){ setTimeout(ok, 20000); })]).then(function(){ bt.disabled = false; bt.textContent = "Salvar em PDF"; window.print(); });
      });
      box.appendChild(el("div", {class:"porta nao-imprime"}, [el("h2", {text:"Seu ebook está pronto"}),
        el("p", {text:"Toque em Salvar em PDF e, na janela de impressão, escolha o destino Salvar como PDF."}), el("div", {class:"bts"}, [bt, el("a", {class:"bt bt-2", href:"./", text:"Voltar aos textos"})])]));
      box.appendChild(el("section", {class:"capa"}, [el("p", {class:"rot amarelo", text:"Estratégia Bitcoin"}), el("h1", {text:"Textos do EB Pro" + (a ? " · " + a : "")}),
        el("p", {class:"sub", text:"Ricardo Richter"}), el("p", {class:"meta", text:ts.length + " textos" + (d.email ? " · exemplar de " + d.email : "")})]));
      box.appendChild(el("nav", {class:"sumario", "aria-label":"Sumário"}, [el("h2", {text:"Sumário"}), el("ol", {}, ts.map(function(t){ return el("li", {}, [el("a", {href:"#" + t.slug, text:t.titulo})]); }))]));
      ts.forEach(function(t){ var c = limpar(t.html); c.className = "corpo";
        box.appendChild(el("article", {id:t.slug}, [el("p", {class:"meta", text:EB.data(t.publicado_em)}), el("h1", {text:t.titulo}), t.subtitulo ? el("p", {class:"sub", text:t.subtitulo}) : null, c])); });
      box.appendChild(el("p", {class:"fim", text:"Conteúdo educativo. Não é recomendação de investimento. Uso pessoal do assinante."}));
    }).catch(function(e){
      if(e && (e.status === 401 || e.status === 403 || e.codigo === "sem_acesso" || e.codigo === "login_necessario")){
        box.innerHTML = ""; box.appendChild(el("h1", {text:"O ebook é do EB Pro."}));
        box.appendChild(el("div", {class:"bts", style:"margin-top:20px"}, [el("a", {class:"bt bt-1", href:"../planos/", text:"Ver os planos"}), el("a", {class:"bt bt-2", href:"../entrar/?volta=" + encodeURIComponent(location.pathname + location.search), text:"Entrar"})]));
      } else erro("Não foi possível abrir o ebook agora. Tente de novo.");
    });
  }
  if(!EB.configurado()) EB.avisoNaoConfigurado(box);
  else if(q.get("t")) ler(q.get("t")); else if(q.get("ebook")) ebook(q.get("ebook")); else lista();
})();
