/* EB Pro · /membros/indicadores/: a bancada de gráficos do Pro.
   Escolhe o indicador, compara com outro no eixo da esquerda, vê o histórico dia a dia em tabela
   e fixa o gráfico no painel pessoal (/membros/). Catálogo e dados: assets/pro/catalogo.js. Motor: assets/graficos.js.
   A página desenha; não exporta o dado bruto. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, CAT = window.EBCAT;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  var q = new URLSearchParams(location.search);
  var estado = {id:q.get("m") || "", cmp:q.get("cmp") || "", dias:q.has("d") ? Number(q.get("d")) || 0 : 1461, linhasTab:30};

  var lista = el("nav", {class:"ind-lista", "aria-label":"Indicadores"});
  var titulo = el("h2", {class:"disp"}), valor = el("div", {class:"ind-valor"}), quando = el("div", {class:"pequeno suave"});
  var periodos = el("div", {class:"periodos", role:"group", "aria-label":"Período"});
  var selCmp = el("select", {"aria-label":"Comparar com outro indicador", class:"sel-cmp"});
  var btFixar = el("button", {type:"button", class:"btn btn-fixar", text:"Fixar no meu painel"});
  var msgFixar = el("span", {class:"pequeno suave", role:"status"});
  var fig = el("div", {class:"grafico"}), legenda = el("ul", {class:"legenda"}), texto = el("p", {class:"ind-texto suave"});
  var tabBox = el("details", {class:"tab-hist"}), tab = el("table", {}), maisBt = el("button", {type:"button", class:"btn", text:"Mostrar mais 90 linhas"});

  function dataLonga(d){ return new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"}); }

  function montarLista(){
    var futuras = [];
    lista.innerHTML = "";
    CAT.GRUPOS.forEach(function(g){
      var com = g.itens.filter(CAT.temDado);
      g.itens.forEach(function(m){ if(!CAT.temDado(m) && !CAT.FONTES_PUB[m.fonte]) futuras.push(m.nome + " (com o nó próprio do EB)"); });
      if(!com.length) return;
      lista.appendChild(el("p", {class:"ind-grupo", text:g.nome}));
      com.forEach(function(m){
        var b = el("button", {type:"button", text:m.nome, "data-id":m.id});
        b.addEventListener("click", function(){ estado.id = m.id; if(estado.cmp === m.id) estado.cmp = ""; estado.linhasTab = 30; desenharTudo(); });
        lista.appendChild(b);
      });
    });
    lista.appendChild(el("p", {class:"ind-grupo", text:"Em breve"}));
    futuras.concat(CAT.EM_BREVE).forEach(function(t){ lista.appendChild(el("span", {class:"ind-breve", text:t})); });
    // opções de comparação: tudo o que tem dado, menos as ondas HODL
    selCmp.innerHTML = "";
    selCmp.appendChild(el("option", {value:"", text:"Comparar com…"}));
    CAT.GRUPOS.forEach(function(g){
      var og = el("optgroup", {label:g.nome});
      g.itens.filter(function(m){ return CAT.temDado(m) && !m.ondas && !m.tabela; }).forEach(function(m){ og.appendChild(el("option", {value:m.id, text:m.nome})); });
      if(og.children.length) selCmp.appendChild(og);
    });
  }
  CAT.PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1])});
    b.addEventListener("click", function(){ estado.dias = p[1]; desenharTudo(); });
    periodos.appendChild(b);
  });
  selCmp.addEventListener("change", function(){ estado.cmp = selCmp.value; desenharTudo(); });
  maisBt.addEventListener("click", function(){ estado.linhasTab += 90; tabela(); });

  var atual = null;
  function tabela(){
    var g = atual; tab.innerHTML = "";
    if(!g || g.m.ondas || g.tabela){ tabBox.hidden = true; return; }
    tabBox.hidden = false;
    var cols = g.opcoes.series, rows = g.rows.filter(function(r){ return cols.some(function(s){ return r[s.k] != null; }); }).slice().reverse();
    var cab = el("tr", {}, [el("th", {text:"Dia"})].concat(cols.map(function(s){ return el("th", {text:s.n}); })));
    var corpo = rows.slice(0, estado.linhasTab).map(function(r){
      return el("tr", {}, [el("td", {text:r.d.split("-").reverse().join("/")})].concat(cols.map(function(s){ var v = r[s.k]; return el("td", {class:"num", text:v == null ? "–" : s.f(v)}); })));
    });
    tab.appendChild(el("thead", {}, [cab])); tab.appendChild(el("tbody", {}, corpo));
    maisBt.hidden = rows.length <= estado.linhasTab;
  }

  function desenharTudo(){
    var m = CAT.porId(estado.id);
    if(!CAT.temDado(m)){ m = CAT.TODAS.filter(CAT.temDado)[0]; estado.id = m.id; }
    lista.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-id") === m.id)); });
    periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); });
    selCmp.value = estado.cmp; selCmp.disabled = !!(m.ondas || m.tabela); periodos.hidden = !!m.tabela;
    titulo.textContent = m.nome;
    var v = CAT.valor(m.id); valor.textContent = v.texto;
    quando.textContent = v.data ? "Último dado: " + dataLonga(v.data) + " · fonte: " + CAT.fonteDe(m) : "";
    atual = CAT.grafico(fig, m.id, {cmp:estado.cmp, dias:estado.dias});
    legenda.innerHTML = "";
    (atual ? atual.legenda : []).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:(l.tracejado ? "background:none;border-top:2px dashed " + l.cor : "background:" + l.cor) + (l.bloco ? ";height:10px;width:10px" : "")}), l.nome]));
    });
    texto.textContent = m.texto + (atual && atual.cmp ? " Comparando com " + atual.cmp.nome + ", no eixo da esquerda." : "");
    msgFixar.textContent = "";
    tabela();
    var u = new URL(location.href); u.searchParams.set("m", m.id); u.searchParams.set("d", String(estado.dias));
    if(estado.cmp) u.searchParams.set("cmp", estado.cmp); else u.searchParams.delete("cmp");
    history.replaceState(null, "", u);
  }

  btFixar.addEventListener("click", function(){
    btFixar.disabled = true; msgFixar.textContent = "Salvando…";
    var item = {id:estado.id, cmp:estado.cmp || null, dias:estado.dias};
    EB.rpc("meu_painel").then(function(itens){
      itens = Array.isArray(itens) ? itens : CAT.PADRAO.slice();
      if(itens.some(function(x){ return x.id === item.id && (x.cmp || null) === item.cmp; })){ msgFixar.textContent = "Este gráfico já está no seu painel."; return; }
      if(itens.length >= 24){ msgFixar.textContent = "Seu painel já tem 24 gráficos. Tire um antes de fixar outro."; return; }
      itens.push(item);
      return EB.rpc("salvar_painel", {p_itens:itens}).then(function(){ msgFixar.innerHTML = ""; msgFixar.appendChild(document.createTextNode("Fixado. ")); msgFixar.appendChild(el("a", {class:"link", href:EB.raiz + "membros/#painel", text:"Ver meu painel"})); });
    }).catch(function(){ msgFixar.textContent = "Não foi possível salvar agora. Tente de novo."; })
      .then(function(){ btFixar.disabled = false; });
  });

  function montar(est){
    var gratis = est.fonteOn === "coinmetrics-community";
    box.innerHTML = "";
    box.appendChild(el("p", {class:"rotulo", text:"EB Pro · bancada de gráficos"}));
    box.appendChild(el("h1", {class:"disp", text:"Indicadores do EB Pro"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:70ch", text:(gratis
      ? "Versão beta: dados abertos da Coin Metrics Community (licença CC BY-NC 4.0) e da BGeometrics, atualizados uma vez por dia. Os indicadores que dependem do nó próprio do EB aparecem em “Em breve”. "
      : "Calculados todo dia a partir do nó de Bitcoin do próprio EB. ") + "Compare dois indicadores no mesmo gráfico, veja o histórico dia a dia e fixe os que você mais usa no seu painel."}));
    if(!est.on.length && !est.rede.length && !est.pub.length){ box.appendChild(el("div", {class:"aviso-box", style:"margin-top:16px", text:"Os gráficos aparecem aqui assim que chegar o primeiro dia de dados."})); return; }
    montarLista();
    tabBox.appendChild(el("summary", {text:"Histórico dia a dia em tabela"}));
    tabBox.appendChild(el("div", {class:"tab-wrap"}, [tab])); tabBox.appendChild(maisBt);
    var ferramentas = el("div", {class:"ind-ferr"}, [selCmp, btFixar, msgFixar]);
    var principal = el("div", {}, [el("div", {class:"ind-topo"}, [el("div", {}, [titulo, valor, quando]), periodos]), ferramentas, fig, legenda, texto, tabBox]);
    box.appendChild(el("div", {class:"ind", style:"margin-top:24px"}, [lista, principal]));
    desenharTudo();
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return CAT.carregar().then(montar);
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
    box.innerHTML = "";
    if(e && e.codigo === "so_membros_pro"){
      box.appendChild(el("h1", {class:"disp", text:"Indicadores do EB Pro"}));
      box.appendChild(el("p", {text:"A bancada de gráficos, as comparações e o painel pessoal são do EB Pro."}));
      box.appendChild(el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text:"Conhecer o EB Pro"}));
      return;
    }
    console.error(e);
    EB.aviso(box, "Não foi possível carregar os indicadores agora. Tente de novo em instantes.", "erro");
  });
})();
