/* Visão geral (/indicadores/): o Painel Richter dentro da página e os detalhes que pedem a conta grátis.
   EB Essencial e EB Pro (sessão do Supabase com acesso): os níveis de custo de curto e longo prazo, a distância do preço até cada um e os últimos alertas,
   pela função painel_richter. Os outros: o mesmo bloco borrado, com o convite (o dado do Pro nunca vem para quem não é Pro).
   Visitante sem conta: o detalhe do Termômetro (os 7 indicadores) e o gráfico da Escala desde 2012 ficam borrados, com o convite da conta grátis.
   A leitura do dia (zona, nota, preço, macro) fica aberta para todos. */
(function(){
  "use strict";
  var EB = window.EB, el = EB && EB.el;
  var box = document.getElementById("pr-box");
  if(!box || !EB) return;
  var RAIZ = (window.EBPL && window.EBPL.raiz) || EB.raiz;
  var plano = document.documentElement.getAttribute("data-plano") || "visitante";
  var volta = encodeURIComponent(location.pathname);
  var ZN = {acumulacao:"Acumulação", intermediaria:"Intermediária", euforia:"Euforia"};

  function dolar(v){ return v == null ? "sem dado" : "US$ " + Math.round(Number(v)).toLocaleString("pt-BR"); }
  function dist(preco, nivel){
    if(preco == null || !Number(nivel)) return "";
    var d = (Number(preco) / Number(nivel) - 1) * 100;
    return "preço " + Math.abs(d).toLocaleString("pt-BR", {maximumFractionDigits:1}) + "% " + (d >= 0 ? "acima" : "abaixo");
  }
  function kpi(r, v, s, destaque){ return el("div", {class:"pl-card pl-kpi" + (destaque ? " pr-destaque" : "")}, [el("div", {class:"r", text:r}), el("div", {class:"v num", text:v}), el("div", {class:"s", text:s || ""})]); }

  function aberto(d){
    var h = d && d.hoje; box.innerHTML = "";
    if(!h){ box.appendChild(el("p", {class:"pl-desc", text:"O Painel Richter aparece aqui assim que o dado do dia for carregado."})); return; }
    box.appendChild(el("p", {class:"pr-zona"}, ["Zona de hoje: ", el("b", {class:"pr-z " + (h.zona || ""), text:ZN[h.zona] || "sem dado"}), el("span", {text:" · dado de " + EB.data(h.dia)})]));
    box.appendChild(el("div", {class:"pr-grade"}, [
      kpi("Preço", dolar(h.preco), "fechamento do dia"),
      kpi("Preço realizado", dolar(h.preco_realizado), dist(h.preco, h.preco_realizado)),
      kpi("Custo de curto prazo", dolar(h.custo_curto), dist(h.preco, h.custo_curto), true),
      kpi("Custo de longo prazo", dolar(h.custo_longo), dist(h.preco, h.custo_longo), true),
      kpi("MVRV", h.mvrv == null ? "sem dado" : Number(h.mvrv).toLocaleString("pt-BR", {maximumFractionDigits:2}), "abaixo de 1: acumulação; acima de 3: euforia")
    ]));
    var al = (d.alertas || []).slice(0, 5);
    var lista = el("div", {class:"pr-alertas"}, [el("p", {class:"pl-trilha", text:"Últimos alertas"})]);
    if(!al.length) lista.appendChild(el("p", {class:"pl-desc", text:"Nenhum alerta disparado nos últimos 30 dias."}));
    else al.forEach(function(a){ lista.appendChild(el("p", {class:"pr-al"}, [el("span", {text:EB.data(a.em)}), " " + a.texto])); });
    box.appendChild(lista);
    box.appendChild(el("p", {class:"pr-links"}, [el("a", {href:RAIZ + "graficos/?m=custos", text:"Abrir os níveis no gráfico"}), el("a", {href:RAIZ + "membros/", text:"Minha conta: alertas e painel pessoal"})]));
  }

  function borrado(){
    box.innerHTML = "";
    var falso = el("div", {class:"pr-falso", "aria-hidden":"true"}, [
      el("div", {class:"pr-grade"}, [kpi("Preço", "US$ 00.000", "fechamento do dia"), kpi("Preço realizado", "US$ 00.000", "preço 0,0% abaixo"), kpi("Custo de curto prazo", "US$ 00.000", "preço 00,0% abaixo", true), kpi("Custo de longo prazo", "US$ 00.000", "preço 0,0% acima", true), kpi("MVRV", "0,00", "zona do dia")]),
      el("div", {class:"pr-alertas"}, [el("p", {class:"pl-trilha", text:"Últimos alertas"}), el("p", {class:"pr-al", text:"00/00/0000 O preço cruzou o custo de longo prazo"}), el("p", {class:"pr-al", text:"00/00/0000 A Zona Richter mudou"})])
    ]);
    box.appendChild(el("div", {class:"pr-trava"}, [falso, el("div", {class:"pr-convite"}, [
      el("span", {class:"pl-tier essencial", text:"EB Essencial"}),
      el("h3", {text:"Os níveis da Escala, hoje"}),
      el("p", {text:"O custo médio de quem chegou nos últimos 155 dias e de quem segura há mais tempo, a distância do preço até cada nível e o alerta quando a zona muda. É a estratégia do EB em cima do dado público."}),
      el("div", {class:"st-cad-bts"}, [el("a", {class:"st-bt", href:RAIZ + "planos/?utm_source=plataforma&utm_medium=painel-richter", text:"Ver os planos"}), el("a", {class:"st-bt2", href:RAIZ + "entrar/?volta=" + volta, text:"Já assino: entrar"})])
    ])]));
  }

  /* Detalhes do Termômetro e da Escala: insight do EB, com a conta grátis */
  function nivel2(){
    if(plano !== "visitante") return;
    ["termometro", "richter"].forEach(function(id){
      var sec = document.getElementById(id); if(!sec) return;
      var w = sec.querySelector(".wrap"), cab = w && w.querySelector(".sec-head"); if(!w) return;
      sec.classList.add("nv2");
      var aviso = el("div", {class:"nv2-aviso"}, [
        el("div", {}, [el("span", {class:"pl-tier gratis", text:"Conta grátis"}), el("b", {text:id === "termometro" ? " Os 7 indicadores do Termômetro, um por um, e a nota ao longo dos ciclos" : " A Escala de Richter desde 2012, com a zona de cada dia"}), el("p", {text:"A leitura de hoje está aberta no topo da página. O detalhe é um insight do EB, liberado com a conta grátis: só o e-mail, sem cartão."})]),
        el("a", {class:"st-bt", href:RAIZ + "cadastro/?volta=" + volta + "%23" + id, text:"Criar conta grátis"})
      ]);
      if(cab && cab.nextSibling) w.insertBefore(aviso, cab.nextSibling); else w.insertBefore(aviso, w.firstChild);
    });
  }

  nivel2();
  if((plano !== "pro" && plano !== "essencial") || !EB.configurado()){ borrado(); return; }
  box.appendChild(el("p", {class:"pl-desc", text:"Carregando o Painel Richter..."}));
  EB.rpc("painel_richter", {p_dias:30}).then(aberto).catch(function(){ borrado(); });
})();
