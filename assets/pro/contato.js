/* EB Inteligência · /pro/: pedido de conversa (sem login).
   Grava em pedidos_conversa pela função pedir_conversa; o fundador vê em /membros/admin/. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("contato-box");
  if(!box) return;
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
  var q = new URLSearchParams(location.search);
  function campo(id, rotulo, input){ return el("div", {class:"campo"}, [el("label", {for:id, text:rotulo}), input]); }
  var nome = el("input", {id:"c-nome", autocomplete:"name", maxlength:"120", required:true});
  var email = el("input", {id:"c-email", type:"email", autocomplete:"email", inputmode:"email", required:true});
  var tel = el("input", {id:"c-tel", type:"tel", autocomplete:"tel", maxlength:"40", placeholder:"Opcional"});
  var empresa = el("input", {id:"c-empresa", autocomplete:"organization", maxlength:"160", placeholder:"Opcional"});
  var perfil = el("select", {id:"c-perfil"}, [
    el("option", {value:"", text:"Escolha"}), el("option", {value:"gestora", text:"Gestora ou asset"}),
    el("option", {value:"family_office", text:"Family office ou consultoria"}), el("option", {value:"assessoria", text:"Assessoria de investimentos"}),
    el("option", {value:"empresa", text:"Empresa"}), el("option", {value:"pessoa_fisica", text:"Investidor pessoa física"}),
    el("option", {value:"outro", text:"Outro"})]);
  var msg = el("textarea", {id:"c-msg", maxlength:"1500", placeholder:"O que você acompanha hoje e o que gostaria de ter (opcional)"});
  var erro = el("p", {class:"erro-form", role:"alert"});
  var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Pedir uma conversa"});
  var f = el("form", {class:"form", novalidate:true}, [
    campo("c-nome", "Nome", nome), campo("c-email", "E-mail", email), campo("c-tel", "WhatsApp", tel),
    campo("c-empresa", "Empresa", empresa), campo("c-perfil", "Você é", perfil), campo("c-msg", "Mensagem", msg),
    erro, bt, el("p", {class:"pequeno suave", text:"Respondemos em até 2 dias úteis para marcar o horário."})]);
  f.addEventListener("submit", function(ev){
    ev.preventDefault();
    var e = email.value.trim().toLowerCase();
    if(nome.value.trim().length < 2){ erro.textContent = "Diga o seu nome."; nome.focus(); return; }
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){ erro.textContent = "Confira o e-mail."; email.focus(); return; }
    bt.disabled = true; bt.textContent = "Enviando…"; erro.textContent = "";
    EB.rpc("pedir_conversa", {p_nome:nome.value, p_email:e, p_telefone:tel.value || null, p_empresa:empresa.value || null,
      p_perfil:perfil.value || null, p_mensagem:msg.value || null, p_origem:"pro",
      p_utm_source:q.get("utm_source"), p_utm_medium:q.get("utm_medium"), p_utm_campaign:q.get("utm_campaign")})
      .then(function(){ EB.track("pedido_conversa", {perfil:perfil.value}); box.innerHTML = "";
        EB.aviso(box, "Recebemos o seu pedido. Em até 2 dias úteis entramos em contato para marcar a conversa.", "ok"); })
      .catch(function(){ bt.disabled = false; bt.textContent = "Pedir uma conversa"; erro.textContent = "Não foi possível enviar agora. Tente de novo ou escreva para contato.estrategiabitcoin@gmail.com."; });
  });
  box.appendChild(f);
})();
