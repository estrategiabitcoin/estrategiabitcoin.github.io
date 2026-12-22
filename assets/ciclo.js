/* Plataforma · /ciclo/: sinais de fundo, de topo e de recuperação.
   Lê painel/ciclo.json (scripts/ciclo.py, robô diário). A leitura do dia é aberta (com a conta grátis, como toda a
   Plataforma); o histórico desde 2011, quais sinais estavam acesos em cada dia e os períodos parecidos com hoje
   ficam no EB Pro. A trava é de exibição: o arquivo é público, como os outros JSON do site.
   As seções vêm prontas no HTML (o menu "Nesta página" lê os títulos); este script preenche cada uma. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var RAIZ = (window.EBPL && window.EBPL.raiz) || EB.raiz;
  var COR = {fundo:"#16a34a", topo:"#f87171", rec:"#60a5fa"};
  var CURTO = {fundo:"de fundo", topo:"de topo", rec:"de recuperação"};
  var MESES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  var J = null, PRO = false, aba = "fundo";

  function $(id){ return document.getElementById(id); }
  function dataLonga(d){ d = String(d || ""); return d ? Number(d.slice(8, 10)) + " " + MESES[Number(d.slice(5, 7)) - 1] + " " + d.slice(0, 4) : ""; }
  function mesAno(d){ d = String(d || ""); return d ? MESES[Number(d.slice(5, 7)) - 1] + " " + d.slice(0, 4) : ""; }
  function dias(a, b){ return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5); }
  function rgba(h, a){ var n = parseInt(h.slice(1), 16); return "rgba(" + (n >> 16) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")"; }
  function volta(){ return encodeURIComponent(location.pathname + location.hash); }
  function lista(id){ return J.listas.filter(function(L){ return L.id === id; })[0]; }

  function frase(L){
    var n = L.acesas, t = L.total, q = CURTO[L.id];
    if(n === t) return "Todos os sinais " + q + " estão acesos.";
    if(n >= 6) return L.id === "rec" ? "A maioria dos sinais de recuperação está acesa." : "Quase todos os sinais " + q + " estão acesos.";
    if(n >= 3) return "Parte dos sinais " + q + " está acesa (" + n + " de " + t + ").";
    if(n >= 1) return "Poucos sinais " + q + " acesos.";
    return "Nenhum sinal " + q + " aceso.";
  }
  function pontos(L){
    return el("span", {class:"cc-pontos", "aria-hidden":"true"}, L.condicoes.map(function(c){ return el("i", {class:c.acesa ? "on" : c.acesa == null ? "sem" : null}); }));
  }

  /* ===== Cabeçalho e resumo ===== */
  function cabecalho(){
    $("cc-meta").textContent = "";
    $("cc-meta").appendChild(el("span", {text:"Leitura de " + dataLonga(J.data_ref)}));
    $("cc-meta").appendChild(el("span", {}, ["Dados on-chain: ", el("a", {href:"https://bitview.space/", target:"_blank", rel:"noopener", text:"Bitview (bitview.space)"}), ", ",
      el("a", {href:"https://creativecommons.org/licenses/by/4.0/deed.pt-br", target:"_blank", rel:"noopener", text:"CC BY 4.0"}), ". Contas e limites do EB."]));
    var box = $("cc-resumo-cards"); box.innerHTML = "";
    J.listas.forEach(function(L){
      box.appendChild(el("a", {class:"cc-card", href:"#" + L.id, style:"--cc:" + COR[L.id]}, [
        el("span", {class:"cc-rot", text:L.nome}),
        el("span", {class:"cc-n num"}, [String(L.acesas), el("small", {text:"de " + L.total})]),
        pontos(L),
        el("span", {class:"cc-frase", text:frase(L)}),
        L.com_dado < L.total ? el("span", {class:"cc-frase cc-fraco", text:(L.total - L.com_dado) + " sem dado hoje"}) : null
      ]));
    });
  }

  /* ===== As três listas ===== */
  function situacao(c){
    if(c.acesa == null) return el("span", {class:"cc-sit", text:"sem dado"});
    var longe = dias(c.desde, J.data_ref) > 365;
    return el("span", {class:"cc-sit"}, [c.acesa ? "Aceso desde " : "Apagado desde ", el("span", {class:"num", text:longe ? mesAno(c.desde) : dataLonga(c.desde)})]);
  }
  function tabela(L){
    var box = $("cc-" + L.id); if(!box) return;
    box.innerHTML = "";
    box.appendChild(el("p", {class:"cc-perg"}, [L.pergunta + " ", el("b", {text:L.acesas + " de " + L.total + " acesos."})]));
    var corpo = el("tbody");
    L.condicoes.forEach(function(c){
      var info = el("button", {type:"button", class:"pn-info", "aria-label":"Como ler: " + c.nome, "aria-expanded":"false", text:"i"});
      var exp = el("tr", {class:"cc-exp", hidden:""}, [el("td", {colspan:"5"}, [el("p", {text:c.explica}),
        L.id !== "rec" && c.freq != null ? el("p", {class:"cc-fraco", text:"Na história: aceso em " + String(c.freq).replace(".", ",") + "% dos dias desde 2012."}) : null])]);
      info.addEventListener("click", function(){ var on = exp.hidden; exp.hidden = !on; info.setAttribute("aria-expanded", String(on)); });
      var atraso = c.data && c.data !== J.data_ref ? el("small", {class:"cc-fraco", text:" (dado de " + dataLonga(c.data) + ")"}) : null;
      corpo.appendChild(el("tr", {class:c.acesa ? "on" : c.acesa == null ? "sem" : null}, [
        el("td", {class:"cc-luz"}, [el("i", {"aria-hidden":"true"}), el("span", {class:"cc-sr", text:c.acesa ? "Aceso" : c.acesa == null ? "Sem dado" : "Apagado"})]),
        el("td", {class:"cc-sinal"}, [el("div", {class:"cc-nome"}, [el("b", {text:c.nome}), info]), el("small", {text:c.indicador})]),
        el("td", {class:"cc-hoje"}, [el("span", {class:"cc-rot-m", text:"Hoje "}), el("b", {class:"num", text:c.valor_txt}), atraso]),
        el("td", {class:"cc-lim"}, [el("span", {class:"cc-rot-m", text:"Acende com "}), c.limite]),
        el("td", {class:"cc-fim"}, [situacao(c), el("a", {class:"cc-graf", href:RAIZ + "graficos/?m=" + c.metrica, "aria-label":"Abrir o gráfico: " + c.indicador, title:"Abrir o gráfico", text:"Gráfico"})])
      ]));
      corpo.appendChild(exp);
    });
    box.appendChild(el("div", {class:"cc-tab-box", style:"--cc:" + COR[L.id]}, [el("table", {class:"cc-tab"}, [
      el("thead", {}, [el("tr", {}, [el("th", {}, [el("span", {class:"cc-sr", text:"Situação"})]), el("th", {text:"Sinal"}), el("th", {text:"Hoje"}), el("th", {text:"Acende com"}), el("th", {text:"Desde quando"})])]),
      corpo])]));
  }

  /* ===== Histórico (EB Pro) ===== */
  function linhas(id){
    var c = J.cols, ip = c.indexOf("preco"), iN = c.indexOf(id), iB = c.indexOf("b_" + id);
    return J.serie.map(function(r){ return {d:r[0], preco:r[ip], n:r[iN], b:r[iB]}; });
  }
  function acesosNoDia(L, b){
    var ns = []; L.condicoes.forEach(function(c, k){ if(b & (1 << k)) ns.push(c.nome); });
    return ns;
  }
  function periodos(eps){
    var ps = eps.map(function(e){ var a = mesAno(e.de), b = mesAno(e.ate); if(a === b) return a; return e.de.slice(0, 4) === e.ate.slice(0, 4) ? a.replace(/ \d{4}$/, "") + " a " + b : a + " a " + b; });
    return ps.length > 1 ? ps.slice(0, -1).join(", ") + " e " + ps[ps.length - 1] : ps[0];
  }
  function textoEpisodios(L){
    var q = CURTO[L.id];
    if(!L.k) return "Hoje: " + L.acesas + " de " + L.total + ". Passe o mouse ou o dedo no gráfico para ver quantos e quais sinais " + q + " estavam acesos em cada dia.";
    var t = !L.episodios.length ? "Desde 2011, nunca antes houve " + L.k + " ou mais sinais " + q + " acesos ao mesmo tempo."
      : L.k === L.total ? "Desde 2011, os " + L.total + " sinais " + q + " só estiveram acesos juntos em " + periodos(L.episodios) + "."
      : "Desde 2011, " + L.k + " ou mais sinais " + q + " acesos ao mesmo tempo só aconteceram em " + periodos(L.episodios) + ".";
    if(L.episodios_perto && L.episodios_perto.length > L.episodios.length) t += " Com " + (L.k - 1) + " ou mais: " + periodos(L.episodios_perto) + ".";
    return t + " Hoje são " + L.acesas + ". Passe o mouse ou o dedo no gráfico para ver quais sinais estavam acesos em cada dia.";
  }
  function grafico(){
    var L = lista(aba), box = $("cc-graf"), nota = $("cc-hist-nota");
    var cor = COR[aba], rows = linhas(aba);
    var meio = Math.ceil(L.total / 2);
    EBG.chart(box, rows, {
      series:[{k:"preco", n:"Preço", c:"#d4d4d8", w:1}, {k:"n", n:L.nome + " acesos", c:cor, w:2, escala:"left", f:function(v){ return v + " de " + L.total; }, fy:function(v){ return String(Math.round(v)); }}],
      fy:function(v){ return Math.abs(v) >= 10 || Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v).toLocaleString("pt-BR") : v.toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2}); },
      log:true, per:0, marca:"Estratégia Bitcoin", titulo:L.nome + " acesos e o preço", fonte:"Bitview (bitview.space), CC BY 4.0. Contas do EB.",
      fundo:function(r){ return r.n >= meio + 2 ? rgba(cor, .24) : r.n >= meio ? rgba(cor, .10) : null; },
      dica:function(r){ var ns = acesosNoDia(L, r.b || 0); return ns.length ? "<br><small>" + ns.join("<br>") + "</small>" : ""; }
    });
    nota.textContent = textoEpisodios(L);
  }
  function historico(){
    var box = $("cc-hist"); box.innerHTML = "";
    var abas = el("div", {class:"pn-per cc-abas", role:"group", "aria-label":"Escolha a lista"});
    J.listas.forEach(function(L){
      var b = el("button", {type:"button", "aria-pressed":String(L.id === aba), text:L.nome.replace("Sinais de ", "").replace(/^./, function(x){ return x.toUpperCase(); })});
      b.addEventListener("click", function(){ aba = L.id; abas.querySelectorAll("button").forEach(function(x){ x.setAttribute("aria-pressed", String(x === b)); }); if(PRO) grafico(); });
      abas.appendChild(b);
    });
    var fig = el("div", {class:"grafico cc-grafico", id:"cc-graf"});
    var card = el("div", {class:"pn-card largo cc-hist-card"}, [
      el("header", {class:"pn-cab"}, [el("span", {class:"pn-t", text:"Quantos sinais estavam acesos, dia a dia, desde 2011"}), el("span", {class:"pl-tier pro", text:"Pro"})]),
      abas, fig, el("p", {class:"cc-hist-nota", id:"cc-hist-nota"}),
      el("p", {class:"cc-fraco cc-leg"}, ["Linha cinza: preço (escala da direita, log). Linha colorida: sinais acesos (escala da esquerda). Fundo colorido: metade ou mais dos sinais acesos; mais forte com dois além da metade. Dia a dia. A média de 200 semanas só existe desde meados de 2014; antes disso, um sinal a menos em cada lista que a usa."])
    ]);
    box.appendChild(card);
    if(PRO){ grafico(); return; }
    abas.hidden = true;
    EBG.chart(fig, linhas("fundo").map(function(r){ return {d:r.d, preco:r.preco}; }), {series:[{k:"preco", n:"Preço", c:"#d4d4d8", w:1}], log:true, semBotoes:true, marca:false});
    fig.classList.add("st-bloq");
    fig.appendChild(el("div", {class:"st-cadeado"}, [el("div", {class:"st-cad-in pn-cad"}, [
      el("span", {class:"pl-tier pro", text:"EB Pro"}),
      el("h3", {text:"O histórico dos sinais, no EB Pro"}),
      el("p", {text:"Quantos sinais de fundo, de topo e de recuperação estavam acesos em cada dia desde 2011, quais eram, e em que momentos do passado o mercado esteve parecido com hoje."}),
      el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=paywall&utm_campaign=ciclo", text:"Ver os planos"}), el("a", {class:"st-bt2", href:RAIZ + "entrar/?volta=" + volta(), text:"Já assino"})])
    ])]));
    $("cc-hist-nota").textContent = "";
  }

  function json(u){ return fetch(u + "?h=" + Math.floor(Date.now() / 36e5)).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }); }
  /* EB Pro: sessão do Supabase e acesso ativo (meu_perfil). Sem sessão ou sem acesso, a página mostra o convite. */
  function temPro(){
    var plano = (window.EBPL && window.EBPL.plano) || "visitante";
    if(plano !== "pro" || !EB.configurado()) return Promise.resolve(false);
    return EB.sessao().then(function(s){ return s ? EB.rpc("meu_perfil").then(function(p){ return !!(p && p.pro); }) : false; }).catch(function(){ return false; });
  }

  Promise.all([json(RAIZ + "painel/ciclo.json"), temPro()]).then(function(r){
    J = r[0]; PRO = r[1];
    if(!J || !J.listas || !J.serie) throw new Error("arquivo vazio");
    cabecalho();
    J.listas.forEach(tabela);
    historico();
    if(location.hash){ var alvo = document.getElementById(location.hash.slice(1)); if(alvo) alvo.scrollIntoView(); }
  }).catch(function(e){
    console.error(e);
    var b = $("cc-resumo-cards"); b.innerHTML = "";
    EB.aviso(b, "Não foi possível carregar os sinais agora. Tente de novo em instantes.", "erro");
  });
})();
