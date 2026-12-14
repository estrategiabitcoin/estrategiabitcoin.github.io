/* EB Pro · /membros/indicadores/: a página de gráficos do Pro, no formato de estúdio (como o Glassnode Studio).
   À esquerda, a lista de métricas com busca (no celular, uma gaveta aberta pelo botão "Métricas").
   À direita, o gráfico grande: o histórico inteiro fica carregado e os botões de período só mudam o trecho visível,
   então dá para arrastar até o começo, dar zoom com a roda do mouse ou com dois dedos.
   Compara com outra métrica no eixo da esquerda, fixa no painel pessoal (/membros/) e mostra o histórico em tabela.
   Catálogo e dados: assets/pro/catalogo.js. Motor: assets/graficos.js. A página desenha; não exporta o dado bruto. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, CAT = window.EBCAT;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  var PERIODOS = [["3M",91],["6M",182],["1A",365],["2A",730],["4A",1461],["Tudo",0]];
  var q = new URLSearchParams(location.search);
  var estado = {id:q.get("m") || "", cmp:q.get("cmp") || "", dias:q.has("d") ? Number(q.get("d")) || 0 : 1461, linhasTab:30};
  if(!PERIODOS.some(function(p){ return p[1] === estado.dias; })) estado.dias = 1461;

  function sem(s){ return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function dataLonga(d){ return new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"}); }
  function menosDias(d, n){ return new Date(new Date(d + "T00:00:00Z").getTime() - n * 864e5).toISOString().slice(0, 10); }

  /* Peças da página */
  var lado = el("aside", {class:"st-lado", id:"st-lado", "aria-label":"Métricas"});
  var busca = el("input", {type:"search", class:"st-busca", placeholder:"Buscar métrica", "aria-label":"Buscar métrica", autocomplete:"off"});
  var lista = el("nav", {class:"st-lista"});
  var nada = el("p", {class:"pequeno suave st-nada", hidden:"", text:"Nenhuma métrica com esse nome."});
  var btLista = el("button", {type:"button", class:"st-abrir", "aria-controls":"st-lado", "aria-expanded":"false"});
  var fundoGaveta = el("div", {class:"st-veu", hidden:""});
  var titulo = el("h1", {class:"st-titulo"}), valor = el("div", {class:"st-valor"}), quando = el("div", {class:"pequeno suave"});
  var periodos = el("div", {class:"st-periodos", role:"group", "aria-label":"Período"});
  var selCmp = el("select", {"aria-label":"Comparar com outra métrica", class:"st-sel"});
  var btFixar = el("button", {type:"button", class:"st-bt", text:"Fixar no meu painel"});
  var msg = el("span", {class:"pequeno suave st-msg", role:"status"});
  var fig = el("div", {class:"grafico st-graf"}), legenda = el("ul", {class:"legenda"});
  var sobre = el("p", {class:"suave st-sobre"});
  var tabBox = el("details", {class:"tab-hist"}), tab = el("table", {}), maisBt = el("button", {type:"button", class:"btn btn-contorno", text:"Mostrar mais 90 dias"});

  function gaveta(abrir){
    lado.classList.toggle("aberto", abrir); fundoGaveta.hidden = !abrir;
    btLista.setAttribute("aria-expanded", String(abrir)); document.body.classList.toggle("st-preso", abrir);
    if(abrir) setTimeout(function(){ busca.focus(); }, 50);
  }
  btLista.addEventListener("click", function(){ gaveta(!lado.classList.contains("aberto")); });
  fundoGaveta.addEventListener("click", function(){ gaveta(false); });
  document.addEventListener("keydown", function(e){
    if(e.key === "Escape" && lado.classList.contains("aberto")) gaveta(false);
    if(e.key === "/" && document.activeElement !== busca && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || "")){ e.preventDefault(); if(innerWidth <= 900) gaveta(true); else busca.focus(); }
  });

  function montarLista(){
    var futuras = [];
    lista.innerHTML = "";
    CAT.GRUPOS.forEach(function(g){
      var com = g.itens.filter(CAT.temDado);
      g.itens.forEach(function(m){ if(!CAT.temDado(m) && !CAT.FONTES_PUB[m.fonte]) futuras.push(m.nome); });
      if(!com.length) return;
      var sec = el("div", {class:"st-grupo"}, [el("p", {class:"st-gnome", text:g.nome})]);
      com.forEach(function(m){
        var b = el("button", {type:"button", text:m.nome, "data-id":m.id, "data-busca":sem(m.nome + " " + g.nome)});
        b.addEventListener("click", function(){ estado.id = m.id; if(estado.cmp === m.id) estado.cmp = ""; estado.linhasTab = 30; desenhar(); gaveta(false); });
        sec.appendChild(b);
      });
      lista.appendChild(sec);
    });
    var breve = futuras.concat(CAT.EM_BREVE || []);
    if(breve.length){
      var sb = el("div", {class:"st-grupo st-breve"}, [el("p", {class:"st-gnome", text:"Em breve, com o nó do EB"})]);
      breve.forEach(function(t){ sb.appendChild(el("span", {text:String(t).replace(/ \(com o nó próprio do EB\)$/, "")})); });
      lista.appendChild(sb);
    }
    selCmp.innerHTML = "";
    selCmp.appendChild(el("option", {value:"", text:"Comparar com..."}));
    CAT.GRUPOS.forEach(function(g){
      var og = el("optgroup", {label:g.nome});
      g.itens.filter(function(m){ return CAT.temDado(m) && !m.ondas && !m.tabela; }).forEach(function(m){ og.appendChild(el("option", {value:m.id, text:m.nome})); });
      if(og.children.length) selCmp.appendChild(og);
    });
  }
  busca.addEventListener("input", function(){
    var t = sem(busca.value.trim()), algum = false;
    lista.querySelectorAll(".st-grupo").forEach(function(sec){
      var vis = 0;
      sec.querySelectorAll("button").forEach(function(b){ var ok = !t || b.getAttribute("data-busca").indexOf(t) >= 0; b.hidden = !ok; if(ok) vis++; });
      sec.hidden = sec.classList.contains("st-breve") ? !!t : !vis; if(vis) algum = true;
    });
    nada.hidden = algum;
  });
  busca.addEventListener("keydown", function(e){
    if(e.key !== "Enter") return;
    var b = lista.querySelector("button:not([hidden])"); if(b){ e.preventDefault(); b.click(); }
  });

  PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1]), title:p[1] ? "Últimos " + p[1] + " dias" : "Todo o histórico"});
    b.addEventListener("click", function(){ estado.dias = p[1]; marcarPeriodo(); aplicarPeriodo(); gravarUrl(); });
    periodos.appendChild(b);
  });
  function marcarPeriodo(){ periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); }); }

  var atual = null, mexendo = false;
  /* O histórico inteiro fica no gráfico; o período só muda o trecho visível. */
  function aplicarPeriodo(){
    var c = fig._eb; if(!c || !atual || !atual.rows || !atual.rows.length) return;
    var ult = atual.rows[atual.rows.length - 1].d.slice(0, 10), pri = atual.rows[0].d.slice(0, 10);
    mexendo = true;
    try{
      if(!estado.dias) c.timeScale().fitContent();
      else { var de = menosDias(ult, estado.dias); c.timeScale().setVisibleRange({from:de < pri ? pri : de, to:ult}); }
    }catch(e){ c.timeScale().fitContent(); }
    setTimeout(function(){ mexendo = false; }, 120);
  }
  function vigiarZoom(){
    var c = fig._eb; if(!c) return;
    c.timeScale().subscribeVisibleTimeRangeChange(function(){ if(mexendo) return; periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", "false"); }); });
  }

  selCmp.addEventListener("change", function(){ estado.cmp = selCmp.value; desenhar(); });
  maisBt.addEventListener("click", function(){ estado.linhasTab += 90; tabela(); });

  function tabela(){
    var g = atual; tab.innerHTML = "";
    if(!g || g.m.ondas || g.tabela){ tabBox.hidden = true; return; }
    tabBox.hidden = false;
    var cols = g.opcoes.series, rows = g.rows.filter(function(r){ return cols.some(function(s){ return r[s.k] != null; }); }).slice().reverse();
    var cab = el("tr", {}, [el("th", {text:"Dia"})].concat(cols.map(function(s){ return el("th", {text:s.n}); })));
    var corpo = rows.slice(0, estado.linhasTab).map(function(r){
      return el("tr", {}, [el("td", {text:r.d.split("-").reverse().join("/")})].concat(cols.map(function(s){ var v = r[s.k]; return el("td", {class:"num", text:v == null ? "sem dado" : s.f(v)}); })));
    });
    tab.appendChild(el("thead", {}, [cab])); tab.appendChild(el("tbody", {}, corpo));
    maisBt.hidden = rows.length <= estado.linhasTab;
  }

  function gravarUrl(){
    var u = new URL(location.href); u.searchParams.set("m", estado.id); u.searchParams.set("d", String(estado.dias));
    if(estado.cmp) u.searchParams.set("cmp", estado.cmp); else u.searchParams.delete("cmp");
    history.replaceState(null, "", u);
  }

  function desenhar(){
    var m = CAT.porId(estado.id);
    if(!CAT.temDado(m)){ m = CAT.TODAS.filter(CAT.temDado)[0]; estado.id = m.id; }
    lista.querySelectorAll("button").forEach(function(b){ var on = b.getAttribute("data-id") === m.id; b.setAttribute("aria-current", on ? "true" : "false"); });
    btLista.textContent = ""; btLista.appendChild(el("span", {class:"st-abrir-r", text:"Métricas"})); btLista.appendChild(el("span", {text:m.nome}));
    selCmp.value = estado.cmp; selCmp.disabled = !!(m.ondas || m.tabela); periodos.hidden = !!m.tabela;
    titulo.textContent = m.nome;
    var v = CAT.valor(m.id); valor.textContent = v.texto;
    quando.textContent = v.data ? dataLonga(v.data) + " · fonte: " + CAT.fonteDe(m) : "";
    marcarPeriodo();
    atual = CAT.grafico(fig, m.id, {cmp:estado.cmp, dias:0, roda:true});
    fig.classList.toggle("st-graf-tab", !!(atual && atual.tabela));
    aplicarPeriodo(); vigiarZoom();
    legenda.innerHTML = "";
    (atual ? atual.legenda : []).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:(l.tracejado ? "background:none;border-top:2px dashed " + l.cor : "background:" + l.cor) + (l.bloco ? ";height:10px;width:10px" : "")}), l.nome]));
    });
    sobre.textContent = m.texto + (atual && atual.cmp ? " Comparando com " + atual.cmp.nome + ", no eixo da esquerda (linha tracejada)." : "");
    msg.textContent = "";
    tabela(); gravarUrl();
  }

  btFixar.addEventListener("click", function(){
    btFixar.disabled = true; msg.textContent = "Salvando...";
    var item = {id:estado.id, cmp:estado.cmp || null, dias:estado.dias};
    EB.rpc("meu_painel").then(function(itens){
      itens = Array.isArray(itens) ? itens : CAT.PADRAO.slice();
      if(itens.some(function(x){ return x.id === item.id && (x.cmp || null) === item.cmp; })){ msg.textContent = "Já está no seu painel."; return; }
      if(itens.length >= 24){ msg.textContent = "Seu painel já tem 24 gráficos. Tire um antes de fixar outro."; return; }
      itens.push(item);
      return EB.rpc("salvar_painel", {p_itens:itens}).then(function(){ msg.innerHTML = ""; msg.appendChild(document.createTextNode("Fixado. ")); msg.appendChild(el("a", {class:"link", href:EB.raiz + "membros/#painel", text:"Ver meu painel"})); });
    }).catch(function(){ msg.textContent = "Não foi possível salvar agora. Tente de novo."; })
      .then(function(){ btFixar.disabled = false; });
  });

  function montar(est){
    box.innerHTML = "";
    if(!est.on.length && !est.rede.length && !est.pub.length){ box.className = "wrap"; box.appendChild(el("div", {class:"aviso-box", style:"margin-top:32px", text:"Os gráficos aparecem aqui assim que chegar o primeiro dia de dados."})); return; }
    montarLista();
    lado.appendChild(el("div", {class:"st-lado-topo"}, [busca, el("button", {type:"button", class:"st-fechar", "aria-label":"Fechar a lista de métricas", text:"Fechar", onclick:function(){ gaveta(false); }})]));
    lado.appendChild(nada); lado.appendChild(lista);
    tabBox.appendChild(el("summary", {text:"Histórico dia a dia em tabela"}));
    tabBox.appendChild(el("div", {class:"tab-wrap"}, [tab])); tabBox.appendChild(maisBt);
    var corpo = el("section", {class:"st-corpo"}, [
      btLista,
      el("div", {class:"st-cab"}, [el("div", {}, [titulo, el("div", {class:"st-linha"}, [valor, quando])])]),
      el("div", {class:"st-barra"}, [periodos, el("div", {class:"st-acoes"}, [selCmp, btFixar])]),
      msg, fig,
      el("p", {class:"pequeno suave st-dica", text:"Arraste para mover. Zoom com a roda do mouse ou com dois dedos. Duplo clique no eixo de valores volta ao normal."}),
      legenda, sobre, tabBox,
      el("p", {class:"pequeno suave st-fontes", text:"Gráficos: TradingView Lightweight Charts. Dados: " + (est.fonteOn === "coinmetrics-community" ? "Coin Metrics Community e BGeometrics (versão beta)" : "nó próprio do EB") + ", CVM, Banco Central e corretoras. Conteúdo educativo, não é recomendação de investimento."})
    ]);
    box.className = "st";
    box.appendChild(lado); box.appendChild(fundoGaveta); box.appendChild(corpo);
    desenhar();
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return CAT.carregar().then(montar);
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
    box.className = "wrap"; box.innerHTML = "";
    if(e && e.codigo === "so_membros_pro"){
      box.appendChild(el("h1", {class:"disp", style:"margin-top:32px", text:"Gráficos do EB Pro"}));
      box.appendChild(el("p", {text:"A página de gráficos, as comparações e o painel pessoal são do EB Pro."}));
      box.appendChild(el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text:"Conhecer o EB Pro"}));
      return;
    }
    console.error(e);
    EB.aviso(box, "Não foi possível carregar os gráficos agora. Tente de novo em instantes.", "erro");
  });
})();
