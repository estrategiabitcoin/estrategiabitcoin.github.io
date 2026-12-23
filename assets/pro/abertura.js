/* Chave da venda: quando o produto está publicado no banco, os botões passam a levar à compra no site.
   <a data-compra="eb-essencial" data-href="../assinar/?plano=essencial" data-texto="Assinar o Essencial">
   <p data-se-aberto="eb-essencial" hidden> aparece com a venda aberta; data-se-fechado some.
   Sem resposta do banco, a página fica como está no HTML (o caminho anterior). */
(function(){
  "use strict";
  var EB = window.EB; if(!EB || !EB.configurado()) return;
  EB.rpc("planos").then(function(ps){
    var on = {}; (ps || []).forEach(function(p){ if(!p.gratuito) on[p.slug] = 1; });
    document.querySelectorAll("[data-compra]").forEach(function(a){
      if(!on[a.dataset.compra]) return;
      a.href = a.dataset.href + (a.dataset.href.indexOf("?") < 0 ? "?" : "&") + "utm_source=site&utm_medium=" + (a.dataset.meio || "planos");
      a.removeAttribute("target"); if(a.dataset.texto) a.textContent = a.dataset.texto; a.hidden = false;
    });
    document.querySelectorAll("[data-se-aberto]").forEach(function(x){ if(on[x.dataset.seAberto]) x.hidden = false; });
    document.querySelectorAll("[data-se-fechado]").forEach(function(x){ if(on[x.dataset.seFechado]) x.hidden = true; });
  }).catch(function(){});
})();
