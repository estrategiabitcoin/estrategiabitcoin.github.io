/* Estratégia Bitcoin · página do relatório grátis (/relatorio/), produto de entrada do EB Inteligência.
   Formulário curto: grava o e-mail na lista de espera do EB Inteligência (origem "outlook-2027") e leva a /obrigado/, que baixa o PDF.
   Regra de ouro, igual ao CE: o download NUNCA depende do Supabase. Sem chaves, com erro de rede
   ou com e-mail repetido, o PDF é liberado do mesmo jeito. */
(function(){
  "use strict";
  var PDF = "pdf/estrategia-bitcoin-outlook-2027.pdf";
  var ORIGEM = "outlook-2027";
  var EB = window.EB;
  var box = document.getElementById("relatorio-box");
  if(!box || !EB) return;
  var el = EB.el;
  var q = new URLSearchParams(location.search);

  var erro = el("p", {class:"erro-form", role:"alert"});
  var nome = el("input", {id:"r-nome", name:"nome", autocomplete:"given-name", maxlength:"120"});
  var email = el("input", {id:"r-email", type:"email", name:"email", autocomplete:"email", inputmode:"email", required:true});
  var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Baixar o relatório grátis"});
  var f = el("form", {class:"form", novalidate:true, style:"margin-top:16px"}, [
    el("div", {class:"campo"}, [el("label", {for:"r-nome", text:"Nome"}), nome]),
    el("div", {class:"campo"}, [el("label", {for:"r-email", text:"E-mail"}), email]),
    erro, bt,
    el("p", {class:"pequeno suave", style:"margin-top:10px", text:"Você entra na lista do EB Inteligência e recebe o aviso quando abrir vagas. Sem spam; sai quando quiser."})
  ]);
  box.appendChild(f);

  function liberar(){
    // P0 (dez/2026): depois do formulário, o lead vai para /obrigado/, que baixa o PDF e mostra o próximo passo (EB Inteligência)
    EB.track("relatorio_download", {edicao: ORIGEM});
    location.assign(EB.raiz + "obrigado/?baixar=1");
  }

  f.addEventListener("submit", function(ev){
    ev.preventDefault();
    var e = email.value.trim().toLowerCase();
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){ erro.textContent = "Confira o e-mail."; email.focus(); return; }
    bt.disabled = true; bt.textContent = "Liberando";
    if(!EB.configurado()){ liberar(); return; }
    var feito = false;
    function uma(){ if(!feito){ feito = true; liberar(); } }
    setTimeout(uma, 4000);   // rede lenta: não segura o download
    EB.rpc("entrar_lista_espera", {p_email:e, p_nome:nome.value.trim() || null, p_origem:ORIGEM,
      p_utm_source:q.get("utm_source"), p_utm_medium:q.get("utm_medium"), p_utm_campaign:q.get("utm_campaign")})
      .then(uma, uma);
  });
})();
