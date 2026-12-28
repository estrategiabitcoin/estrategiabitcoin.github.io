/* EB Pro · lista de espera do /pro/ (sem login). Repetir o e-mail não duplica. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("lista-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
  var q = new URLSearchParams(location.search);
  var erro = el("p", {class:"erro-form", role:"alert"});
  var nome = el("input", {id:"l-nome", name:"nome", autocomplete:"given-name", maxlength:"120"});
  var email = el("input", {id:"l-email", type:"email", name:"email", autocomplete:"email", inputmode:"email", required:true});
  var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Entrar na lista de espera"});
  var f = el("form", {class:"form", novalidate:true}, [
    el("div", {class:"campo"}, [el("label", {for:"l-nome", text:"Nome"}), nome]),
    el("div", {class:"campo"}, [el("label", {for:"l-email", text:"E-mail"}), email]), erro, bt,
    el("p", {class:"pequeno suave", text:"Você recebe um e-mail quando o lote de fundador abrir. Sem spam; sai quando quiser."})]);
  f.addEventListener("submit", function(ev){
    ev.preventDefault();
    var e = email.value.trim().toLowerCase();
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){ erro.textContent = "Confira o e-mail."; email.focus(); return; }
    bt.disabled = true; bt.textContent = "Enviando…";
    var og = (window.ebOrigem ? window.ebOrigem() : {}) || {};
    EB.rpc("entrar_lista_espera", {p_email:e, p_nome:nome.value.trim() || null, p_origem:"pro",
      p_utm_source:og.utm_source, p_utm_medium:og.utm_medium, p_utm_campaign:og.utm_campaign})
      .then(function(){ EB.track("lista_espera", {}); box.innerHTML = ""; EB.aviso(box, "Pronto! Você está na lista. Avisamos por e-mail quando o lote de fundador abrir.", "ok"); })
      .catch(function(){ bt.disabled = false; bt.textContent = "Entrar na lista de espera"; erro.textContent = "Não foi possível enviar agora. Tente de novo."; });
  });
  box.appendChild(f);

  // Beta grátis: aparece só quando o produto "pro-beta" estiver publicado e com vaga
  EB.rpc("planos").then(function(ps){
    var b = (ps || []).filter(function(x){ return x.slug === "pro-beta" && x.gratuito && x.vagas_restantes !== 0; })[0];
    if(!b) return;
    var vagas = b.vagas_restantes == null ? "" : " Restam " + b.vagas_restantes + " vagas.";
    box.insertBefore(el("div", {class:"aviso-box", style:"margin-bottom:24px"}, [
      el("b", {text:"Beta grátis aberto."}),
      " Use o EB Pro de graça até o lançamento e diga o que achou." + vagas,
      el("div", {style:"margin-top:12px"}, [el("a", {class:"btn btn-grande", href:EB.raiz + "membros/?beta=1", text:"Entrar no beta grátis"})])
    ]), box.firstChild);
  }).catch(function(){ /* sem beta: fica só a lista */ });
})();
