/* Plataforma · /graficos/: todas as métricas num lugar só, no formato do Glassnode Studio.
   No menu lateral (o da plataforma, assets/plataforma.js), a lista de métricas por grupo, com busca e o selo Grátis ou Pro.
   À direita, o gráfico grande: o histórico inteiro fica carregado e os botões de período só mudam o trecho visível.
   Grátis: o gráfico com todo o histórico (uma leitura por semana nas métricas on-chain).
   EB Pro: dia a dia, as métricas só do Pro, comparar duas no mesmo gráfico, a tabela dia a dia e fixar no painel pessoal.
   Métrica do Pro para quem não assina: prévia desfocada com o convite. Catálogo e dados: assets/pro/catalogo.js.
   Barra de opções (como no Glassnode Studio): resolução, média móvel, escala, estilo, períodos (7d a Tudo, no ano, datas),
   imagem PNG com a marca e o navegador do histórico embaixo do gráfico. Tudo vai na URL (r, mm, esc, est, d, de, ate). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, CAT = window.EBCAT;
  var box = document.getElementById("indicadores-box");
  if(!box) return;
  var RAIZ = (window.EBPL && window.EBPL.raiz) || EB.raiz;

  /* -1 = no ano (desde 1º de janeiro); -2 = datas escolhidas no calendário */
  var PERIODOS = [["7d",7,"Últimos 7 dias"],["2s",14,"Últimas 2 semanas"],["1m",30,"Último mês"],["3m",91,"Últimos 3 meses"],["6m",182,"Últimos 6 meses"],["1a",365,"Último ano"],["Ano",-1,"Desde 1º de janeiro"],["4a",1461,"Últimos 4 anos"],["Tudo",0,"Todo o histórico"]];
  var OPCOES = {
    r:[["d","Dia"],["s","Semana"],["m","Mês"]],
    mm:[["0","Sem média"],["7","7 dias"],["30","30 dias"],["90","90 dias"],["200","200 dias"],["365","365 dias"]],
    esc:[["","Automática"],["lin","Linear"],["log","Logarítmica"]],
    est:[["linha","Linha"],["area","Área"],["colunas","Colunas"]]
  };
  var q = new URLSearchParams(location.search);
  function daUrl(k, lista, pad){ var v = q.get(k); return lista.some(function(o){ return o[0] === v; }) ? v : pad; }
  var reData = /^\d{4}-\d{2}-\d{2}$/;
  var estado = {id:q.get("m") || "", cmp:q.get("cmp") || "", dias:q.has("d") ? Number(q.get("d")) || 0 : 1461, linhasTab:30,
    r:daUrl("r", OPCOES.r, "d"), mm:daUrl("mm", OPCOES.mm, "0"), esc:daUrl("esc", OPCOES.esc, ""), est:daUrl("est", OPCOES.est, "linha"),
    de:reData.test(q.get("de") || "") ? q.get("de") : "", ate:reData.test(q.get("ate") || "") ? q.get("ate") : ""};
  if(estado.dias === -2 && !(estado.de && estado.ate)) estado.dias = 1461;
  if(estado.dias !== -2 && !PERIODOS.some(function(p){ return p[1] === estado.dias; })) estado.dias = 1461;

  function sem(s){ return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function dataLonga(d){ d = String(d); if(d.length === 7) return new Date(d + "-15T12:00:00Z").toLocaleDateString("pt-BR", {month:"long", year:"numeric"}); return new Date(String(d).slice(0, 10) + "T12:00:00Z").toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"}); }
  function menosDias(d, n){ return new Date(new Date(d + "T00:00:00Z").getTime() - n * 864e5).toISOString().slice(0, 10); }
  function tier(m){ var s = CAT.selo(m); return el("span", {class:"pl-tier " + s.classe, text:s.texto}); }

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
  /* Métricas que aceitam alerta em /alertas/ (tabela alertas_metricas: a chave de lá para cada gráfico daqui) */
  var ALERTA = {velas:"preco", "btc-brl":"preco_brl", queda:"queda", retornos:"var30", mayer:"mayer", mm200s:"sobre_200s", pi:"pi", rsi:"rsi", mvrv:"mvrv", nupl:"nupl", sopr:"sopr", "sopr-coortes":"sth_sopr", nrpl:"nrpl", nvt:"nvt", puell:"puell", hashrate:"hash_ribbons", hashprice:"hashprice", dolar:"dolar",
    zscore:"mvrv_z", "sth-mvrv":"sth_mvrv", "lth-mvrv":"lth_mvrv", lucro:"lucro", "lp-razao":"lp_razao", "reserve-risk":"reserve_risk", rhodl:"rhodl"};
  var btAlerta = el("a", {class:"st-bt", href:RAIZ + "alertas/", text:"Criar alerta"});
  var msg = el("span", {class:"pequeno suave st-msg", role:"status"});
  var fig = el("div", {class:"grafico st-graf"}), legenda = el("ul", {class:"legenda"});
  var sobre = el("p", {class:"st-sobre"});
  var tabBox = el("details", {class:"tab-hist"}), tab = el("table", {}), maisBt = el("button", {type:"button", class:"btn btn-contorno", text:"Mostrar mais 90 dias"});
  /* Barra de opções, calendário, imagem e navegador */
  var opBox = el("div", {class:"st-opcoes"}), sels = {};
  var ROT = {r:"Resolução", mm:"Média móvel", esc:"Escala", est:"Estilo"};
  Object.keys(OPCOES).forEach(function(k){
    var s = el("select", {class:"st-op", "aria-label":ROT[k]});
    OPCOES[k].forEach(function(o){ s.appendChild(el("option", {value:o[0], text:o[1]})); });
    s.value = estado[k];
    s.addEventListener("change", function(){ estado[k] = s.value; desenhar(); });
    sels[k] = s;
    opBox.appendChild(el("label", {class:"st-op-l"}, [el("span", {text:ROT[k]}), s]));
  });
  var btCal = el("button", {type:"button", class:"st-ico", title:"Escolher as datas", "aria-label":"Escolher as datas", "aria-expanded":"false"});
  btCal.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  var btFoto = el("button", {type:"button", class:"st-ico", title:"Baixar a imagem do gráfico", "aria-label":"Baixar a imagem do gráfico"});
  btFoto.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>';
  var calDe = el("input", {type:"date", "aria-label":"De"}), calAte = el("input", {type:"date", "aria-label":"Até"});
  var calOk = el("button", {type:"button", class:"st-bt", text:"Aplicar"});
  var cal = el("div", {class:"st-cal", hidden:""}, [el("label", {}, [el("span", {text:"De"}), calDe]), el("label", {}, [el("span", {text:"Até"}), calAte]), calOk]);
  var navBox = el("div", {class:"st-nav", hidden:""}), navGraf = el("div", {class:"st-nav-g"});
  var jan = el("div", {class:"st-nav-jan"}, [el("span", {class:"st-nav-al e"}), el("span", {class:"st-nav-al d"})]);
  navBox.appendChild(navGraf); navBox.appendChild(jan);
  var nota = el("div", {class:"st-nota"}), dica = el("p", {class:"st-dica", text:"Arraste para mover. Zoom com a roda do mouse ou com dois dedos. Duplo clique no eixo de valores volta ao normal."});

  /* Menu de métricas como a coluna da esquerda do Glassnode Studio: seção › pasta (abre e fecha) › subpasta › métrica.
     As pastas fechadas ficam guardadas no navegador (eb-pastas); a pasta da métrica aberta abre sozinha. */
  var pastasAbertas = {}; try{ pastasAbertas = JSON.parse(localStorage.getItem("eb-pastas") || "{}"); }catch(e){}
  function guardarPastas(){ try{ localStorage.setItem("eb-pastas", JSON.stringify(pastasAbertas)); }catch(e){} }
  function chavePasta(g){ return g.secao + "›" + g.nome; }
  function abrirPasta(pasta, on){
    var bt = pasta.querySelector(".st-pasta-bt"), corpo = pasta.querySelector(".st-pasta-corpo");
    bt.setAttribute("aria-expanded", String(on)); corpo.hidden = !on;
  }
  function montarLista(){
    lista.innerHTML = "";
    var atual = CAT.porId(estado.id);
    (CAT.SECOES || []).forEach(function(secao){
      var gs = CAT.GRUPOS.filter(function(g){ return g.secao === secao && g.itens.some(CAT.disponivel); });
      if(!gs.length) return;
      var sec = el("div", {class:"st-secao"}, [el("p", {class:"st-secao-nome", text:secao === "Mercado" ? "Mercado" : secao === "On-chain" ? "On-chain" : secao})]);
      gs.forEach(function(g){
        var com = g.itens.filter(CAT.disponivel), k = chavePasta(g);
        var aberta = !!pastasAbertas[k] || (atual && g.itens.indexOf(atual) >= 0);
        var bt = el("button", {type:"button", class:"st-pasta-bt", "aria-expanded":String(aberta)}, [el("i", {class:"st-pasta-ico", "aria-hidden":"true"}), el("span", {text:g.nome}), el("small", {text:String(com.length)})]);
        var corpo = el("div", {class:"st-pasta-corpo"}); corpo.hidden = !aberta;
        var pasta = el("div", {class:"st-pasta", "data-pasta":k, "data-busca":sem(g.nome + " " + secao)}, [bt, corpo]);
        bt.addEventListener("click", function(){ var on = bt.getAttribute("aria-expanded") !== "true"; abrirPasta(pasta, on); if(on) pastasAbertas[k] = 1; else delete pastasAbertas[k]; guardarPastas(); });
        var subAtual = null;
        com.forEach(function(m){
          if(m.sub && m.sub !== subAtual){ subAtual = m.sub; corpo.appendChild(el("p", {class:"st-sub", "data-sub":m.sub, text:m.sub})); }
          var b = el("button", {type:"button", class:"st-item" + (m.sub ? " st-item-sub" : ""), "data-id":m.id, "data-sub":m.sub || "", "data-busca":sem(m.nome + " " + g.nome + " " + (m.sub || "") + " " + secao + " " + m.id)}, [el("span", {text:m.nome}), tier(m)]);
          b.addEventListener("click", function(){ estado.id = m.id; if(estado.cmp === m.id) estado.cmp = ""; estado.linhasTab = 30; desenhar(); if(window.EBPL && innerWidth <= 980) window.EBPL.fechar(); window.scrollTo(0, 0); });
          corpo.appendChild(b);
        });
        sec.appendChild(pasta);
      });
      lista.appendChild(sec);
    });
    var breve = CAT.EM_BREVE || [];
    if(breve.length){
      var sb = el("div", {class:"st-grupo st-breve"}, [el("p", {class:"pl-gnome", text:"Sem fonte com licença (ainda)"})]);
      breve.forEach(function(t){ sb.appendChild(el("span", {text:t})); });
      lista.appendChild(sb);
    }
    selCmp.innerHTML = "";
    selCmp.appendChild(el("option", {value:"", text:CAT.estado.pro ? "Comparar com..." : "Comparar com... (EB Pro)"}));
    CAT.GRUPOS.forEach(function(g){
      var og = el("optgroup", {label:g.secao + " · " + g.nome});
      g.itens.filter(function(m){ return !CAT.bloqueada(m) && (CAT.temDado(m) || m.bvd) && !m.ondas && !m.tabela && !m.urpd && !m.pilha; }).forEach(function(m){ og.appendChild(el("option", {value:m.id, text:m.nome})); });
      if(og.children.length) selCmp.appendChild(og);
    });
  }
  busca.addEventListener("input", function(){
    var t = sem(busca.value.trim()), algum = false;
    lista.querySelectorAll(".st-pasta").forEach(function(pasta){
      var vis = 0, k = pasta.getAttribute("data-pasta");
      pasta.querySelectorAll(".st-item").forEach(function(b){ var ok = !t || t.split(/\s+/).every(function(p){ return b.getAttribute("data-busca").indexOf(p) >= 0; }); b.hidden = !ok; if(ok) vis++; });
      pasta.querySelectorAll(".st-sub").forEach(function(sub){ var n = sub.getAttribute("data-sub"); sub.hidden = !Array.prototype.some.call(pasta.querySelectorAll('.st-item[data-sub="' + n.replace(/"/g, "") + '"]'), function(b){ return !b.hidden; }); });
      pasta.hidden = !vis; if(vis) algum = true;
      abrirPasta(pasta, t ? vis > 0 : !!pastasAbertas[k] || !!pasta.querySelector('.st-item[aria-current="true"]'));
    });
    lista.querySelectorAll(".st-secao").forEach(function(sec){ sec.hidden = !sec.querySelector(".st-pasta:not([hidden])"); });
    var sb = lista.querySelector(".st-breve"); if(sb) sb.hidden = !!t;
    nada.hidden = algum;
  });
  busca.addEventListener("keydown", function(e){ if(e.key !== "Enter") return; var b = lista.querySelector(".st-item:not([hidden])"); if(b){ e.preventDefault(); b.click(); } });
  btLista.addEventListener("click", function(){ if(window.EBPL) window.EBPL.abrir(); });

  PERIODOS.forEach(function(p){
    var b = el("button", {type:"button", text:p[0], "data-d":String(p[1]), title:p[2]});
    b.addEventListener("click", function(){ estado.dias = p[1]; marcarPeriodo(); aplicarPeriodo(); gravarUrl(); });
    periodos.appendChild(b);
  });
  btCal.addEventListener("click", function(){
    var on = cal.hidden; cal.hidden = !on; btCal.setAttribute("aria-expanded", String(on));
    if(on && atual && atual.rows && atual.rows.length){
      var pri = String(atual.rows[0].d).slice(0, 10), ult = String(atual.rows[atual.rows.length - 1].d).slice(0, 10);
      if(pri.length === 7) pri += "-01"; if(ult.length === 7) ult += "-01";
      calDe.min = calAte.min = pri; calDe.max = calAte.max = ult;
      var rg = fig._eb && fig._eb.timeScale().getVisibleRange();
      calDe.value = estado.de || (rg ? isoT(rg.from) : pri); calAte.value = estado.ate || (rg ? isoT(rg.to) : ult);
    }
  });
  calOk.addEventListener("click", function(){
    var a = calDe.value, b = calAte.value; if(!a || !b) return;
    if(a > b){ var t = a; a = b; b = t; }
    estado.de = a; estado.ate = b; estado.dias = -2; cal.hidden = true; btCal.setAttribute("aria-expanded", "false");
    marcarPeriodo(); aplicarPeriodo(); gravarUrl();
  });
  btFoto.addEventListener("click", baixarImagem);
  function isoT(t){ if(typeof t === "string") return t.slice(0, 10); if(typeof t === "number") return new Date(t * 1000).toISOString().slice(0, 10); return t.year + "-" + String(t.month).padStart(2, "0") + "-" + String(t.day).padStart(2, "0"); }
  function marcarPeriodo(){ periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-d")) === estado.dias)); }); btCal.setAttribute("aria-pressed", String(estado.dias === -2)); }

  var atual = null, mexendo = false;
  function aplicarPeriodo(){
    var c = fig._eb; if(!c || !atual || !atual.rows || !atual.rows.length) return;
    var ult = String(atual.rows[atual.rows.length - 1].d).slice(0, 10), pri = String(atual.rows[0].d).slice(0, 10);
    if(ult.length === 7) ult += "-01"; if(pri.length === 7) pri += "-01";
    mexendo = true;
    try{
      if(!estado.dias) c.timeScale().fitContent();
      else if(estado.dias === -2) c.timeScale().setVisibleRange({from:estado.de < pri ? pri : estado.de, to:estado.ate > ult ? ult : estado.ate});
      else { var de = estado.dias === -1 ? ult.slice(0, 4) + "-01-01" : menosDias(ult, estado.dias); c.timeScale().setVisibleRange({from:de < pri ? pri : de, to:ult}); }
    }catch(e){ c.timeScale().fitContent(); }
    setTimeout(function(){ mexendo = false; }, 150);
  }
  function vigiarZoom(){
    var c = fig._eb; if(!c) return;
    c.timeScale().subscribeVisibleTimeRangeChange(function(){ posJanela(); if(mexendo) return; periodos.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed", "false"); }); btCal.setAttribute("aria-pressed", "false"); });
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
    [["r", "d"], ["mm", "0"], ["esc", ""], ["est", "linha"]].forEach(function(p){ if(estado[p[0]] !== p[1]) u.searchParams.set(p[0], estado[p[0]]); else u.searchParams.delete(p[0]); });
    if(estado.dias === -2){ u.searchParams.set("de", estado.de); u.searchParams.set("ate", estado.ate); } else { u.searchParams.delete("de"); u.searchParams.delete("ate"); }
    history.replaceState(null, "", u);
  }
  function grupoDe(m){ return m ? [m.secao, m.pasta, m.sub].filter(Boolean).join(" › ") : ""; }

  /* Métrica do EB Pro para quem não assina: prévia desfocada e o convite */
  function cadeado(m){
    if(CAT.trava(m) === "conta") return cadeadoConta(m);
    var base = CAT.porId(m.id === "etf-custo" ? "etf-saldo" : m.fonte === "rede" ? "atividade" : /fundos/.test(m.id) ? "fundos-pl" : "realizado");
    fig.classList.remove("grafico-tab");
    CAT.grafico(fig, base.id, {dias:0, vis:{semBotoes:true}});
    fig.classList.add("st-bloq");
    var volta = encodeURIComponent(location.pathname + location.search);
    fig.appendChild(el("div", {class:"st-cadeado"}, [
      el("div", {class:"st-cad-in"}, [
        CAT.ehPro(m) ? el("span", {class:"pl-tier pro", text:"EB Pro"}) : el("span", {class:"pl-tier essencial", text:"EB Essencial"}),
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
    CAT.grafico(fig, base.id, {dias:0, vis:{semBotoes:true}});
    fig.classList.add("st-bloq");
    var volta = encodeURIComponent(location.pathname + location.search);
    fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in"}, [
      el("span", {class:"pl-tier gratis", text:"Conta grátis"}),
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
    lista.querySelectorAll(".st-item").forEach(function(b){ var on = b.getAttribute("data-id") === m.id; b.setAttribute("aria-current", on ? "true" : "false"); if(on){ var p = b.closest(".st-pasta"); if(p && !busca.value.trim()) abrirPasta(p, true); } });
    btLista.innerHTML = ""; btLista.appendChild(el("span", {class:"st-abrir-r", text:"Métricas · " + grupoDe(m)})); btLista.appendChild(el("span", {text:m.nome}));
    trilha.innerHTML = ""; trilha.appendChild(el("a", {href:RAIZ + "graficos/", text:"Gráficos"})); trilha.appendChild(document.createTextNode(" / " + grupoDe(m)));
    titulo.innerHTML = ""; titulo.appendChild(document.createTextNode(m.nome + " ")); titulo.appendChild(tier(m));
    selCmp.value = estado.cmp; selCmp.disabled = !!(!pro || m.ondas || m.tabela); selCmp.hidden = bloq; dica.hidden = bloq || !!m.tabela; periodos.hidden = !!(m.tabela || bloq);
    var semOp = !!(m.tabela || bloq); opBox.hidden = semOp; btCal.hidden = semOp; btFoto.hidden = semOp; if(semOp) cal.hidden = true;
    var simples = !m.ondas; sels.est.disabled = !simples; sels.mm.disabled = !simples;
    Object.keys(sels).forEach(function(k){ sels[k].value = estado[k]; });
    btFixar.hidden = !pro;
    btAlerta.hidden = bloq || !ALERTA[m.id]; btAlerta.href = RAIZ + "alertas/?metrica=" + (ALERTA[m.id] || "");
    var v = CAT.valor(m.id); valor.textContent = bloq ? "" : v.texto; valor.hidden = bloq;
    quando.textContent = bloq ? "" : (v.data ? "Último dado: " + dataLonga(v.data) + " · " : "") + "Fonte: " + CAT.fonteDe(m);
    /* crédito pedido pela licença CC BY 4.0 do Bitview: nome, link do site e da licença */
    if(!bloq && /Bitview/.test(CAT.fonteDe(m))){ var fTxt = CAT.fonteDe(m), soBv = /^Bitview \(bitview\.space\), CC BY 4\.0$/.test(fTxt);
      /* fonte composta (ex.: CFTC + Bitview): mantém o texto inteiro e põe os links do Bitview depois */
      quando.textContent = (v.data ? "Último dado: " + dataLonga(v.data) + " · " : "") + "Fonte: " + (soBv ? "" : fTxt + " · ");
      quando.appendChild(el("a", {href:"https://bitview.space/", target:"_blank", rel:"noopener", text:"Bitview (bitview.space)"})); quando.appendChild(document.createTextNode(", ")); quando.appendChild(el("a", {href:"https://creativecommons.org/licenses/by/4.0/deed.pt-br", target:"_blank", rel:"noopener", text:"CC BY 4.0"})); }
    fig.classList.remove("st-bloq");
    marcarPeriodo();
    if(bloq){ atual = cadeado(m); navBox.hidden = true; }
    else {
      var esc = estado.esc || (m.log ? "log" : "lin");
      if(estado.est === "colunas") esc = "lin";
      var vis = {res:estado.r, mm:Number(estado.mm) || 0, log:esc === "log", estilo:m.ondas ? "linha" : estado.est, marca:"Estratégia Bitcoin", semBotoes:true};
      if(m.ondas) vis.mm = 0;
      var cmpM = estado.cmp ? CAT.porId(estado.cmp) : null;
      if(cmpM && cmpM.bvd && !CAT.temDado(cmpM)){ var idC = m.id; CAT.quando(cmpM.id).then(function(){ if(estado.id === idC) desenhar(); }).catch(function(){}); }
      atual = CAT.grafico(fig, m.id, {cmp:estado.cmp, dias:0, roda:true, vis:vis, auto:false});
      if(atual && atual.carregando){
        var idM = m.id; navBox.hidden = true;
        CAT.quando(m.id).then(function(){ if(estado.id === idM) desenhar(); }).catch(function(){ if(estado.id === idM) fig.innerHTML = "<p class='suave' style='padding:16px'>Não deu para carregar este gráfico do Bitview agora. Tente de novo em alguns minutos.</p>"; });
      } else { navegador(); aplicarPeriodo(); vigiarZoom(); posJanela(); }
    }
    fig.classList.toggle("st-graf-tab", !!(atual && atual.tabela));
    legenda.innerHTML = "";
    (atual ? atual.legenda : []).forEach(function(l){
      legenda.appendChild(el("li", {}, [el("i", {style:(l.tracejado ? "background:none;border-top:2px dashed " + l.cor : "background:" + l.cor) + (l.bloco ? ";height:10px;width:10px" : "")}), l.nome]));
    });
    sobre.textContent = bloq ? "" : m.texto + (atual && atual.cmp ? " Comparando com " + atual.cmp.nome + ", no eixo da esquerda (linha tracejada)." : "");
    nota.innerHTML = "";
    if(!bloq && atual && atual.cortado && CAT.ehEssencial(m)) nota.appendChild(el("p", {class:"st-corte"}, ["EB Essencial: os últimos 12 meses. No ", el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=nota-historico", text:"EB Pro"}), ", o histórico desde 2010, dia a dia."]));
    else if(!bloq && atual && atual.cortado) nota.appendChild(CAT.estado.conta
      ? el("p", {class:"st-corte"}, [(CAT.estado.essencial ? "EB Essencial" : "Conta grátis") + ": os últimos 4 anos, um ciclo inteiro. No ", el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=nota-historico", text:"EB Pro"}), ", o histórico desde 2010, dia a dia."])
      : el("p", {class:"st-corte"}, ["Você vê os últimos 12 meses. ", el("a", {href:RAIZ + "cadastro/?volta=" + encodeURIComponent(location.pathname + location.search), text:"Crie sua conta grátis"}), " para ver 4 anos e os insights do EB."]));
    else if(!bloq && !pro && CAT.usaLivre(m)) nota.appendChild(el("p", {}, ["Uma leitura por semana. No ", el("a", {href:RAIZ + "planos/?utm_source=plataforma&utm_medium=nota", text:"EB Pro"}), ", dia a dia desde 2010, com comparação, tabela e painel pessoal."]));
    if(!bloq && !pro && m.id === "premio") nota.appendChild(el("p", {}, ["Grátis: os últimos 45 dias. No ", el("a", {href:RAIZ + "pro/?utm_source=plataforma&utm_medium=nota-premio", text:"EB Pro"}), ", o histórico desde 2020."]));
    msg.textContent = "";
    tabela(); gravarUrl();
    document.title = m.nome + " · Gráficos · Estratégia Bitcoin";
  }

  /* Navegador: o histórico inteiro em miniatura, com a janela do trecho visível (arraste a janela ou as alças) */
  var nav = null, LW = window.LightweightCharts, MES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  function dia(d){ d = String(d); return d.length === 7 ? d + "-01" : d.slice(0, 10); }
  function navegador(){
    if(nav){ try{ nav.remove(); }catch(e){} nav = null; }
    navGraf.innerHTML = "";
    var R = fig._ebRows, s0 = atual && atual.opcoes && atual.opcoes.series && atual.opcoes.series[0];
    if(!LW || !fig._eb || !R || R.length < 3 || !s0 || (atual && atual.m && atual.m.ondas)){ navBox.hidden = true; return; }
    navBox.hidden = false;
    nav = LW.createChart(navGraf, {autoSize:true,
      layout:{background:{type:"solid", color:"transparent"}, textColor:"#6f7178", fontFamily:"Inter, system-ui, sans-serif", fontSize:10, attributionLogo:false},
      grid:{vertLines:{visible:false}, horzLines:{visible:false}},
      rightPriceScale:{visible:false}, leftPriceScale:{visible:false},
      timeScale:{borderVisible:false, fixLeftEdge:true, fixRightEdge:true, minBarSpacing:0.001,
        tickMarkFormatter:function(t, tipo){ var d = isoT(t); return tipo === 0 ? d.slice(0, 4) : MES[+d.slice(5, 7) - 1] + " " + d.slice(2, 4); }},
      crosshair:{vertLine:{visible:false, labelVisible:false}, horzLine:{visible:false, labelVisible:false}},
      handleScroll:false, handleScale:false});
    var positivo = R.every(function(r){ return r[s0.k] == null || r[s0.k] > 0; });
    if(fig._eb.priceScale("right").options().mode === LW.PriceScaleMode.Logarithmic && positivo) nav.priceScale("right").applyOptions({mode:LW.PriceScaleMode.Logarithmic});
    var cor = s0.c || "#fddd10";
    var se = nav.addSeries(LW.AreaSeries, {lineColor:cor, topColor:"rgba(253,221,16,.10)", bottomColor:"rgba(253,221,16,0)", lineWidth:1, priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:false});
    se.setData(R.map(function(r){ var v = r[s0.k]; return v == null || !isFinite(v) ? {time:dia(r.d)} : {time:dia(r.d), value:v}; }));
    nav.timeScale().fitContent();
    if(nav.timeScale().subscribeSizeChange) nav.timeScale().subscribeSizeChange(function(){ setTimeout(posJanela, 0); });
    setTimeout(posJanela, 0);
  }
  function posJanela(){
    if(!nav || !fig._eb) return;
    var rg = fig._eb.timeScale().getVisibleRange(); if(!rg) return;
    var ts = nav.timeScale(), W = navGraf.clientWidth;
    var x1 = ts.timeToCoordinate(rg.from), x2 = ts.timeToCoordinate(rg.to);
    if(x1 == null) x1 = 0; if(x2 == null) x2 = W;
    x1 = Math.max(0, Math.min(W, x1)); x2 = Math.max(0, Math.min(W, x2));
    jan.style.left = x1 + "px"; jan.style.width = Math.max(8, x2 - x1) + "px";
  }
  function irPara(x1, x2){
    var R = fig._ebRows; if(!nav || !R || !R.length) return;
    var ts = nav.timeScale();
    function ix(x){ var l = ts.coordinateToLogical(x); l = l == null ? 0 : Math.round(l); return Math.max(0, Math.min(R.length - 1, l)); }
    var a = ix(x1), b = ix(x2); if(b <= a) b = Math.min(R.length - 1, a + 1);
    mexendo = false;
    try{ fig._eb.timeScale().setVisibleRange({from:dia(R[a].d), to:dia(R[b].d)}); }catch(e){}
  }
  (function(){
    var modo = null, x0 = 0, e0 = 0, l0 = 0;
    function px(ev){ return ev.clientX - navGraf.getBoundingClientRect().left; }
    navBox.addEventListener("pointerdown", function(ev){
      if(!nav) return;
      var alvo = ev.target, x = px(ev), esq = parseFloat(jan.style.left) || 0, larg = parseFloat(jan.style.width) || 0;
      modo = alvo.classList.contains("e") ? "e" : alvo.classList.contains("d") ? "d" : alvo === jan ? "mover" : "pular";
      if(modo === "pular"){ var W = navGraf.clientWidth; esq = Math.max(0, Math.min(W - larg, x - larg / 2)); jan.style.left = esq + "px"; irPara(esq, esq + larg); modo = "mover"; }
      x0 = x; e0 = esq; l0 = larg;
      navBox.setPointerCapture(ev.pointerId); ev.preventDefault();
    });
    navBox.addEventListener("pointermove", function(ev){
      if(!modo) return;
      var W = navGraf.clientWidth, dx = px(ev) - x0, esq = e0, larg = l0;
      if(modo === "mover") esq = Math.max(0, Math.min(W - l0, e0 + dx));
      else if(modo === "e"){ esq = Math.max(0, Math.min(e0 + l0 - 8, e0 + dx)); larg = e0 + l0 - esq; }
      else { larg = Math.max(8, Math.min(W - e0, l0 + dx)); }
      jan.style.left = esq + "px"; jan.style.width = larg + "px";
      irPara(esq, esq + larg);
    });
    function fim(){ modo = null; }
    navBox.addEventListener("pointerup", fim); navBox.addEventListener("pointercancel", fim);
  })();

  /* Imagem PNG: título, valor, gráfico e rodapé com a fonte e o endereço do site */
  function baixarImagem(){
    var TC = window.EBTEMA ? EBTEMA.cor : function(x){ return x; }, CL = !!(window.EBTEMA && EBTEMA.claro());
    var c = fig._eb, m = atual && atual.m; if(!c || !m) return;
    var shot = c.takeScreenshot(), r = shot.width / Math.max(1, fig.clientWidth);
    var top = Math.round(78 * r), pe = Math.round(44 * r), pad = Math.round(20 * r);
    var cv = document.createElement("canvas"); cv.width = shot.width + pad * 2; cv.height = shot.height + top + pe;
    var g = cv.getContext("2d");
    g.fillStyle = CL ? "#f5f6f8" : "#0d0e10"; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = TC("#f4f4f5"); g.font = "800 " + Math.round(21 * r) + "px 'Inter Tight', Inter, sans-serif"; g.textBaseline = "alphabetic";
    g.fillText(m.nome, pad, Math.round(34 * r));
    g.fillStyle = TC("#a1a3ab"); g.font = "500 " + Math.round(13 * r) + "px Inter, sans-serif";
    var leg = (atual.legenda || []).map(function(l){ return l.nome; }).join(" · ");
    var rg = c.timeScale().getVisibleRange(), per = rg ? EB.data(isoT(rg.from)) + " a " + EB.data(isoT(rg.to)) : "";
    var detalhes = [valor.textContent ? "Hoje: " + valor.textContent : "", per, OPCOES.r.filter(function(o){ return o[0] === estado.r; })[0][1] + (estado.mm !== "0" ? ", média de " + estado.mm + " dias" : "")].filter(Boolean).join("  ·  ");
    g.fillText(detalhes, pad, Math.round(56 * r));
    if(leg){ g.fillStyle = TC("#6f7178"); g.font = "500 " + Math.round(11 * r) + "px Inter, sans-serif"; g.fillText(leg, pad, Math.round(72 * r)); }
    g.drawImage(shot, pad, top);
    g.fillStyle = "#fddd10"; g.fillRect(pad, cv.height - pe + Math.round(12 * r), Math.round(6 * r), Math.round(18 * r));
    g.fillStyle = TC("#f4f4f5"); g.font = "700 " + Math.round(13 * r) + "px Inter, sans-serif";
    g.fillText("Estratégia Bitcoin · estrategiabitcoin.com.br", pad + Math.round(14 * r), cv.height - Math.round(16 * r));
    var fonte = "Fonte: " + CAT.fonteDe(m) + " · Gráfico: TradingView"; g.fillStyle = TC("#6f7178"); g.font = "500 " + Math.round(11 * r) + "px Inter, sans-serif";
    g.textAlign = "right"; g.fillText(fonte, cv.width - pad, cv.height - Math.round(16 * r));
    cv.toBlob(function(b){
      if(!b) return;
      var a = document.createElement("a"); a.href = URL.createObjectURL(b);
      a.download = "estrategia-bitcoin-" + m.id + "-" + new Date().toISOString().slice(0, 10) + ".png";
      document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 800);
    }, "image/png");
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
     el("div", {class:"st-barra"}, [opBox, el("div", {class:"st-acoes"}, [selCmp, btAlerta, btFixar])]),
     el("div", {class:"st-barra st-barra2"}, [periodos, el("div", {class:"st-ferr"}, [btCal, btFoto]), cal]),
     msg, fig, navBox,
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
