/* EB Pro · /pro/: os últimos alertas enviados ao Pro, com 7 dias de atraso (alertas_publicos no banco, sem o boletim).
   Sem nenhum alerta com essa idade, a seção continua escondida. */
(function(){
  "use strict";
  var EB = window.EB, sec = document.getElementById("amostra-alertas"), ul = document.getElementById("amostra-lista");
  if(!sec || !ul || !EB || !EB.configurado()) return;
  EB.rpc("alertas_publicos").then(function(as){
    as = (as || []).slice(0, 5); if(!as.length) return;
    as.forEach(function(a){ ul.appendChild(EB.el("li", {}, [EB.el("span", {class:"meta", text:EB.data(a.em)}), EB.el("div", {text:a.texto})])); });
    sec.hidden = false;
  }).catch(function(){});
})();
