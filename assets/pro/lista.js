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
    EB.rpc("entrar_lista_espera", {p_email:e, p_nome:nome.value.trim() || null, p_origem:"pro",
      p_utm_source:q.get("utm_source"), p_utm_medium:q.get("utm_medium"), p_utm_campaign:q.get("utm_campaign")})
      .then(function(){ EB.track("lista_espera", {}); box.innerHTML = ""; EB.aviso(box, "Pronto! Você está na lista. Avisamos por e-mail quando o lote de fundador abrir.", "ok"); })
      .catch(function(){ bt.disabled = false; bt.textContent = "Entrar na lista de espera"; erro.textContent = "Não foi possível enviar agora. Tente de novo."; });
  });
  box.appendChild(f);
})();
