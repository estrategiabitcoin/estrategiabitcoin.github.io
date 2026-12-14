/* Plataforma · /graficos/: todas as métricas num lugar só, no formato do Glassnode Studio.
   No menu lateral (o da plataforma, assets/plataforma.js), a lista de métricas por grupo, com busca e o selo Grátis ou Pro.
   À direita, o gráfico grande: o histórico inteiro fica carregado e os botões de período só mudam o trecho visível.
   Grátis: o gráfico com todo o histórico (uma leitura por semana nas métricas on-chain).
   EB Pro: dia a dia, as métricas só do Pro, comparar duas no mesmo gráfico, a tabela dia a dia e fixar no painel pessoal.
   Métrica do Pro para quem não assina: prévia desfocada com o convite. Catálogo e dados: assets/pro/catalogo.js. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, CAT = window.EBCAT;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  var RAIZ = (window.EBPL && window.EBPL.raiz) || EB.raiz;

  var PERIODOS = [["3M",91],["6M",182],["1A",365],["2A",730],["4A",1461],["Tudo",0]];
  var q = new URLSearchParams(location.search);
  var estado = {id:q.get("m") || "", cmp:q.get("cmp") || "", dias:q.has("d") ? Number(q.get("d")) || 0 : 1461, linhasTab:30};
  if(!PERIODOS.some(function(p){ return p[1] === estado.dias; })) estado.dias = 1461;

  function sem(s){ return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function dataLonga(d){ d = String(d); if(d.length === 7) return new Date(d + "-15T12:00:00Z").toLocaleDateString("pt-BR", {month:"long", year:"numeric"}); return new Date(String(d).slice(0, 10) + "T12:00:00Z").toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"}); }
  function menosDias(d, n){ return new Date(new Date(d + "T00:00:00Z").getTime() - n * 864e5).toISOString().slice(0, 10); }
  function tier(m){ return CAT.ehPro(m) ? el("span", {class:"pl-tier pro", text:"Pro"}) : CAT.ehConta(m) ? el("span", {class:"pl-tier conta", text:"Conta"}) : el("span", {class:"pl-tier gratis", text:"Aberto"}); }

  /* Peças */
  var listaBox = el("div", {class:"st-listabox"});
  var busca = el("input", {type:"search", class:"st-busca", placeholder:"Filtrar métricas", "aria-label":"Filtrar métricas", autocomplete:"off"});
  var lista = el("nav", {class:"st-lista", "aria-label":"Métricas"});
  var nada = el("p", {class:"pequeno suave st-nada", hidden:"", text:"Nenhuma métrica com esse nome."});
  var btLista = el("button", {type:"button", class:"st-abrir"});
  var trilha = el("p", {class:"pl-trilha"});
  var titulo = el("h1", {class:"st-titulo"}), valor = el("div", {class:"st-valor"}), quando = el("div", {class:"st-quando"});
  var periodos = el("div", {class:"st-periodos", role:"group", "aria-label":"Período"});
  var selCmp = el("select", {"aria-label":"Comparar com outra métrica", class:"st-sel"});
  var btFixar = el("button", {type:"button", class:"st-bt", text:"Fixar no meu painel"});
  var msg = el("span", {class:"pequeno suave st-msg", role:"status"});
  var fig = el("div", {class:"grafico st-graf"}), legenda = el("ul", {class:"legenda"});
  var sobre = el("p", {class:"st-sobre"});
  var tabBox = el("details", {class:"tab-hist"}), tab = el("table", {}), maisBt = el("button", {type:"button", class:"btn btn-contorno", text:"Mostrar mais 90 dias"});
  var nota = el("div", {class:"st-nota"}), dica = el("p", {class:"st-dica", text:"Arraste para mover. Zoom com a roda do mouse ou com dois dedos. Duplo clique no eixo de valores volta ao normal."});

  function montarLista(){
    lista.innerHTML = "";
    CAT.GRUPOS.forEach(function(g){
      var com = g.itens.filter(CAT.disponivel);
      if(!com.length) return;
      var sec = el("div", {class:"st-grupo"}, [el("p", {class:"pl-gnome", text:g.nome})]);
      com.forEach(function(m){
        var b = el("button", {type:"button", class:"st-item", "data-id":m.id, "data-busca":sem(m.nome + " " + g.nome + " " + m.id)}, [el("span", {text:m.nome}), CAT.ehPro(m) || CAT.ehConta(m) ? tier(m) : null]);
        b.addEventListener("click", function(){ estado.id = m.id; if(estado.cmp === m.id) estado.cmp = ""; estado.linhasTab = 30; desenhar(); if(window.EBPL && innerWidth <= 980) window.EBPL.fechar(); window.scrollTo(0, 0); });
        sec.appendChild(b);
      });
      lista.appendChild(sec);
    });
    var breve = CAT.EM_BREVE || [];
    if(breve.length){
      var sb = el("div", {class:"st-grupo st-breve"}, [el("p", {class:"pl-gnome", text:"Em breve"})]);
      breve.forEach(function(t){ sb.appendChild(el("span", {text:t})); });
      lista.appendChild(sb);
    }
    selCmp.innerHTML = "";
    selCmp.appendChild(el("option", {value:"", text:CAT.estado.pro ? "Comparar com..." : "Comparar com... (EB Pro)"}));
    CAT.GRUPOS.forEach(function(g){
      var og = el("optgroup", {label:g.nome});
      g.itens.filter(function(m){ return !CAT.bloqueada(m) && CAT.temDado(m) && !m.ondas && !m.tabela; }).forEach(function(m){ og.appendChild(el("option", {value:m.id, text:m.nome})); });
      if(og.children.length) selCmp.appendChild(og);
    });
  }
  busca.addEventListener("input", function(){
    var t = sem(busca.value.trim()), algum = false;
    lista.querySelectorAll(".st-grupo").forEach(function(sec){
      var vis = 0;
      sec.querySelectorAll(".st-item").forEach(function(b){ var ok = !t || t.split(/\s+/).every(function(p){ return b.getAttribute("data-busca").indexOf(p) >= 0; }); b.hidden = !ok; if(ok) vis++; });
      sec.hidden = sec.classList.contains("st-breve") ? !!t : !vis; if(vis) algum = true;
    });
    nada.hidden = algum;
  });
  busca.addEventListener("keydown", function(e){ if(e.key !== "Enter") return; var b = lista.querySelector(".st-item:not([hidden])"); if(b){ e.preventDefault(); b.click(); } });
  btLista.addEventListener("click", function(){ if(window.EBPL) window.EBPL.abrir(); });

  PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1]), title:p[1] ? "Últimos " + p[1] + " dias" : "Todo o histórico"});
    b.addEventListener("click", function(){ estado.dias = p[1]; marcarPeriodo(); aplicarPeriodo(); gravarUrl(); });
    periodos.appendChild(b);
  });
  function marcarPeriodo(){ periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); }); }

  var atual = null, mexendo = false;
  function aplicarPeriodo(){
    var c = fig._eb; if(!c || !atual || !atual.rows || !atual.rows.length) return;
    var ult = String(atual.rows[atual.rows.length - 1].d).slice(0, 10), pri = String(atual.rows[0].d).slice(0, 10);
    if(ult.length === 7) ult += "-01"; if(pri.length === 7) pri += "-01";
    mexendo = true;
    try{
      if(!estado.dias) c.timeScale().fitContent();
      else { var de = menosDias(ult, estado.dias); c.timeScale().setVisibleRange({from:de < pri ? pri : de, to:ult}); }
    }catch(e){ c.timeScale().fitContent(); }
    setTimeout(function(){ mexendo = false; }, 150);
  }
  function vigiarZoom(){
    var c = fig._eb; if(!c) return;
    c.timeScale().subscribeVisibleTimeRangeChange(function(){ if(mexendo) return; periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", "false"); }); });
  }
  selCmp.addEventListener("change", function(){ estado.cmp = selCmp.value; desenhar(); });
  maisBt.addEventListener("click", function(){ estado.linhasTab += 90; tabela(); });

  function tabela(){
    var g = atual; tab.innerHTML = "";
    if(!g || g.bloq || g.m.ondas || g.tabela || !CAT.estado.pro){ tabBox.hidden = true; return; }
    tabBox.hidden = false;
    var cols = g.opcoes.series, rows = g.rows.filter(function(r){ return cols.some(function(s){ return r[s.k] != null; }); }).slice().reverse();
    var cab = el("tr", {}, [el("th", {text:"Dia"})].concat(cols.map(function(s){ return el("th", {text:s.n}); })));
    var corpo = rows.slice(0, estado.linhasTab).map(function(r){
      return el("tr", {}, [el("td", {text:String(r.d).split("-").reverse().join("/")})].concat(cols.map(function(s){ var v = r[s.k]; return el("td", {class:"num", text:v == null ? "sem dado" : s.f(v)}); })));
    });
    tab.appendChild(el("thead", {}, [cab])); tab.appendChild(el("tbody", {}, corpo));
    maisBt.hidden = rows.length <= estado.linhasTab;
  }
  function gravarUrl(){
    var u = new URL(location.href); u.searchParams.set("m", estado.id); u.searchParams.set("d", String(estado.dias));
    if(estado.cmp) u.searchParams.set("cmp", estado.cmp); else u.searchParams.delete("cmp");
    history.replaceState(null, "", u);
  }
  function grupoDe(m){ var n = ""; CAT.GRUPOS.forEach(function(g){ if(g.itens.indexOf(m) >= 0) n = g.nome; }); return n; }

  /* Métrica do EB Pro para quem não assina: prévia desfocada e o convite */
  function cadeado(m){
    if(CAT.trava(m) === "conta") return cadeadoConta(m);
    var base = CAT.porId(m.id === "etf-custo" ? "etf-saldo" : m.fonte === "rede" ? "atividade" : /fundos/.test(m.id) ? "fundos-pl" : "realizado");
    fig.classList.remove("grafico-tab");
    CAT.grafico(fig, base.id, {dias:0});
    fig.classList.add("st-bloq");
    var volta = encodeURIComponent(location.pathname + location.search);
    fig.appendChild(el("div", {class:"st-cadeado"}, [
      el("div", {class:"st-cad-in"}, [
        el("span", {class:"pl-tier pro", text:"EB Pro"}),
        el("h2", {text:m.nome}),
        el("p", {text:m.texto}),
        el("div", {class:"st-cad-bts"}, [
          el("a", {class:"st-bt", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=cadeado&utm_campaign=" + m.id, text:"Ver os planos"}),
          el("a", {class:"st-bt2", href:RAIZ + "entrar/?volta=" + volta, text:"Já assino: entrar"})
        ])
      ])
    ]));
    return {m:m, bloq:true, rows:[], legenda:[], opcoes:{series:[]}};
  }

  /* Métrica do nível 2 para o visitante: prévia desfocada e o convite da conta grátis */
  function cadeadoConta(m){
    var base = CAT.porId(/fundos/.test(m.id) ? "btc-brl" : "realizado");
    fig.classList.remove("grafico-tab");
    CAT.grafico(fig, base.id, {dias:0});
    fig.classList.add("st-bloq");
    var volta = encodeURIComponent(location.pathname + location.search);
    fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in"}, [
      el("span", {class:"pl-tier conta", text:"Conta grátis"}),
      el("h2", {text:m.nome}),
      el("p", {text:m.texto}),
      el("p", {class:"st-cad-mini", text:"Um insight do Estratégia Bitcoin, liberado com a conta grátis: só o e-mail, sem cartão."}),
      el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "cadastro/?volta=" + volta, text:"Criar conta grátis"}), el("a", {class:"st-bt2", href:RAIZ + "planos/", text:"Ver os planos"})])
    ])]));
    return {m:m, bloq:true, rows:[], legenda:[], opcoes:{series:[]}};
  }

  function desenhar(){
    var m = CAT.porId(estado.id);
    if(!m || !CAT.disponivel(m)){ m = CAT.porId("mvrv"); if(!CAT.disponivel(m)) m = CAT.TODAS.filter(CAT.disponivel)[0]; estado.id = m.id; }
    var bloq = CAT.bloqueada(m), pro = CAT.estado.pro;
    if(bloq || !pro) estado.cmp = "";
    lista.querySelectorAll(".st-item").forEach(function(b){ var on = b.getAttribute("data-id") === m.id; b.setAttribute("aria-current", on ? "true" : "false"); });
    btLista.innerHTML = ""; btLista.appendChild(el("span", {class:"st-abrir-r", text:"Métricas · " + grupoDe(m)})); btLista.appendChild(el("span", {text:m.nome}));
    trilha.innerHTML = ""; trilha.appendChild(el("a", {href:RAIZ + "graficos/", text:"Gráficos"})); trilha.appendChild(document.createTextNode(" / " + grupoDe(m)));
    titulo.innerHTML = ""; titulo.appendChild(document.createTextNode(m.nome + " ")); titulo.appendChild(tier(m));
    selCmp.value = estado.cmp; selCmp.disabled = !!(!pro || m.ondas || m.tabela); selCmp.hidden = bloq; dica.hidden = bloq || !!m.tabela; periodos.hidden = !!(m.tabela || bloq);
    btFixar.hidden = !pro;
    var v = CAT.valor(m.id); valor.textContent = bloq ? "" : v.texto; valor.hidden = bloq;
    quando.textContent = bloq ? "" : (v.data ? "Último dado: " + dataLonga(v.data) + " · " : "") + "Fonte: " + CAT.fonteDe(m);
    fig.classList.remove("st-bloq");
    marcarPeriodo();
    if(bloq) atual = cadeado(m);
    else {
      atual = CAT.grafico(fig, m.id, {cmp:estado.cmp, dias:0, roda:true});
      aplicarPeriodo(); vigiarZoom();
    }
    fig.classList.toggle("st-graf-tab", !!(atual && atual.tabela));
    legenda.innerHTML = "";
    (atual ? atual.legenda : []).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:(l.tracejado ? "background:none;border-top:2px dashed " + l.cor : "background:" + l.cor) + (l.bloco ? ";height:10px;width:10px" : "")}), l.nome]));
    });
    sobre.textContent = bloq ? "" : m.texto + (atual && atual.cmp ? " Comparando com " + atual.cmp.nome + ", no eixo da esquerda (linha tracejada)." : "");
    nota.innerHTML = "";
    if(!bloq && atual && atual.cortado) nota.appendChild(CAT.estado.conta
      ? el("p", {class:"st-corte"}, ["Conta grátis: os últimos 4 anos, um ciclo inteiro. No ", el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=nota-historico", text:"EB Pro"}), ", o histórico desde 2010, dia a dia."])
      : el("p", {class:"st-corte"}, ["Você vê os últimos 12 meses. ", el("a", {href:RAIZ + "cadastro/?volta=" + encodeURIComponent(location.pathname + location.search), text:"Crie sua conta grátis"}), " para ver 4 anos e os insights do EB."]));
    else if(!bloq && !pro && CAT.usaLivre(m)) nota.appendChild(el("p", {}, ["Uma leitura por semana. No ", el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=nota", text:"EB Pro"}), ", dia a dia desde 2010, com comparação, tabela e painel pessoal."]));
    if(!bloq && !pro && m.id === "premio") nota.appendChild(el("p", {}, ["Grátis: os últimos 45 dias. No ", el("a", {href:RAIZ + "pro/?utm_source=plataforma&utm_medium=nota-premio", text:"EB Pro"}), ", o histórico desde 2020 e o alerta quando o prêmio sai da faixa normal."]));
    msg.textContent = "";
    tabela(); gravarUrl();
    document.title = m.nome + " · Gráficos · Estratégia Bitcoin";
  }

  btFixar.addEventListener("click", function(){
    btFixar.disabled = true; msg.textContent = "Salvando...";
    var item = {id:estado.id, cmp:estado.cmp || null, dias:estado.dias};
    EB.rpc("meu_painel").then(function(itens){
      itens = Array.isArray(itens) ? itens : CAT.PADRAO.slice();
      if(itens.some(function(x){ return x.id === item.id && (x.cmp || null) === item.cmp; })){ msg.textContent = "Já está no seu painel."; return; }
      if(itens.length >= 24){ msg.textContent = "Seu painel já tem 24 gráficos. Tire um antes de fixar outro."; return; }
      itens.push(item);
      return EB.rpc("salvar_painel", {p_itens:itens}).then(function(){ msg.innerHTML = ""; msg.appendChild(document.createTextNode("Fixado. ")); msg.appendChild(el("a", {class:"link", href:RAIZ + "membros/#painel", text:"Ver meu painel"})); });
    }).catch(function(){ msg.textContent = "Não foi possível salvar agora. Tente de novo."; })
      .then(function(){ btFixar.disabled = false; });
  });

  function montar(){
    box.innerHTML = ""; box.className = "st-corpo";
    montarLista();
    listaBox.appendChild(el("div", {class:"st-lista-topo"}, [busca])); listaBox.appendChild(nada); listaBox.appendChild(lista);
    if(window.EBPL) window.EBPL.ladoProprio(listaBox); else box.appendChild(listaBox);
    tabBox.appendChild(el("summary", {text:"Histórico dia a dia em tabela"}));
    tabBox.appendChild(el("div", {class:"tab-wrap"}, [tab])); tabBox.appendChild(maisBt);
    [btLista, trilha,
     el("div", {class:"st-cab"}, [titulo, el("div", {class:"st-linha"}, [valor, quando])]),
     el("div", {class:"st-barra"}, [periodos, el("div", {class:"st-acoes"}, [selCmp, btFixar])]),
     msg, fig,
     dica,
     legenda, sobre, nota, tabBox
    ].forEach(function(x){ box.appendChild(x); });
    desenhar();
  }

  CAT.carregar().then(montar).catch(function(e){
    console.error(e);
    box.innerHTML = ""; EB.aviso(box, "Não foi possível carregar os gráficos agora. Tente de novo em instantes.", "erro");
  });
})();
