/* EB Pro · entrar com link mágico (cópia adaptada da escola do CE).
   Depois do 1º acesso pede o nome e o consentimento de e-mail; ?completar=1 edita os dados.
   ?volta=/caminho leva de volta para onde a pessoa estava (só caminhos do próprio site). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("entrar-box");
  var q = new URLSearchParams(location.search);
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  function destino(){
    var v = q.get("volta") || "";
    if(/^\/(?!\/)/.test(v) && v.indexOf("\\") < 0) return v;
    return EB.raiz + "indicadores/";
  }
  function seguir(){ location.href = destino(); }
  function titulo(t){ return el("h1", {class:"disp", id:"t-entrar", tabindex:"-1", text:t}); }

  function telaEmail(msgErro){
    box.innerHTML = "";
    var erro = el("p", {class:"erro-form", role:"alert", text: msgErro || ""});
    var input = el("input", {id:"e-email", type:"email", name:"email", autocomplete:"email", inputmode:"email", required:true});
    var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Receber o link de acesso"});
    var f = el("form", {class:"form", novalidate:true}, [el("div", {class:"campo"}, [el("label", {for:"e-email", text:"Seu e-mail"}), input]), erro, bt]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault();
      var email = input.value.trim().toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ erro.textContent = "Confira o e-mail."; input.focus(); return; }
      bt.disabled = true; bt.textContent = "Enviando…";
      EB.enviarLink(email, destino()).then(function(){ EB.track("link_enviado", {}); telaEnviado(email); })
        .catch(function(e){
          bt.disabled = false; bt.textContent = "Receber o link de acesso";
          erro.textContent = e.status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : "Não foi possível enviar agora. Tente de novo.";
        });
    });
    box.appendChild(el("p", {class:"rotulo", text:"Estratégia Bitcoin"}));
    box.appendChild(titulo("Entrar"));
    box.appendChild(el("p", {text:"Sem senha: digite o seu e-mail e enviamos um link de acesso. Se você comprou um plano, use o e-mail da compra."}));
    box.appendChild(el("div", {style:"margin-top:20px"}, [f]));
    input.focus();
  }

  function telaEnviado(email){
    box.innerHTML = "";
    var espera = 60, bt = el("button", {class:"btn btn-contorno btn-bloco", type:"button", disabled:true, text:"Reenviar em 60 s"});
    var t = setInterval(function(){ espera--; bt.textContent = espera > 0 ? "Reenviar em " + espera + " s" : "Reenviar o link"; if(espera <= 0){ bt.disabled = false; clearInterval(t); } }, 1000);
    bt.addEventListener("click", function(){ bt.disabled = true; EB.enviarLink(email, destino()).then(function(){ bt.textContent = "Enviado de novo"; }).catch(function(){ bt.disabled = false; bt.textContent = "Tentar de novo"; }); });
    var outro = el("button", {type:"button", style:"background:none;border:0;padding:0;margin-top:14px;font:inherit;font-size:.9rem;text-decoration:underline;cursor:pointer;color:var(--texto-suave)", text:"Usar outro e-mail"});
    outro.addEventListener("click", function(){ clearInterval(t); telaEmail(); });
    box.appendChild(titulo("Confira o seu e-mail"));
    box.appendChild(el("p", {}, ["Enviamos um link de acesso para ", el("b", {text:email}), ". Abra o e-mail neste mesmo aparelho e toque em entrar."]));
    box.appendChild(el("p", {class:"pequeno suave", text:"Não chegou em 2 minutos? Olhe no spam ou em Promoções."}));
    box.appendChild(el("div", {style:"margin-top:18px"}, [bt]));
    box.appendChild(outro);
    box.querySelector("h1").focus();
  }

  function telaCompletar(p, editar){
    box.innerHTML = "";
    var erro = el("p", {class:"erro-form", role:"alert"});
    var cb = el("input", {type:"checkbox", name:"consent_eb"}); cb.checked = !!p.consent_eb;
    var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text: editar ? "Salvar" : "Salvar e continuar"});
    var f = el("form", {class:"form", novalidate:true}, [
      el("div", {class:"campo"}, [el("label", {for:"c-nome", text:"Como podemos te chamar?"}), el("input", {id:"c-nome", name:"nome", autocomplete:"name", required:true, maxlength:"120", value:p.nome || ""})]),
      el("label", {class:"check"}, [cb, el("span", {}, [el("b", {text:"Quero receber os e-mails do Estratégia Bitcoin"}), " (textos novos e avisos do Pro). Os alertas do Pro você escolhe dentro da área."])]),
      erro, bt,
      el("p", {class:"pequeno suave", style:"margin-top:10px"}, ["Ao continuar, você concorda com os ", el("a", {class:"link", href:EB.raiz + "termos/", target:"_blank", rel:"noopener", text:"Termos de uso"}), " e a ", el("a", {class:"link", href:EB.raiz + "privacidade/", target:"_blank", rel:"noopener", text:"Política de Privacidade"}), "."])
    ]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault();
      if(!f.nome.value.trim()){ erro.textContent = "Preencha o seu nome."; f.nome.focus(); return; }
      bt.disabled = true;
      EB.rpc("atualizar_perfil", {p_nome:f.nome.value.trim(), p_consent_eb:cb.checked})
        .then(function(){ EB.track(editar ? "perfil_editado" : "cadastro_completo", {consent_eb:cb.checked}); seguir(); })
        .catch(function(){ bt.disabled = false; erro.textContent = "Não foi possível salvar agora. Tente de novo."; });
    });
    box.appendChild(titulo(editar ? "Meus dados" : "Falta pouco"));
    box.appendChild(el("p", {}, ["Você entrou como ", el("b", {text:p.email}), "."]));
    box.appendChild(el("div", {style:"margin-top:20px"}, [f]));
  }

  function telaLogado(p){
    box.innerHTML = "";
    var sair = el("button", {class:"btn btn-contorno btn-bloco", type:"button", text:"Sair"});
    sair.addEventListener("click", function(){ EB.sair(); location.replace(location.pathname); });
    box.appendChild(titulo("Você já entrou"));
    box.appendChild(el("p", {}, ["Conectado como ", el("b", {text:p.email}), "."]));
    box.appendChild(el("a", {class:"btn btn-grande btn-bloco", style:"margin-top:20px", href:destino(), text:"Continuar"}));
    box.appendChild(el("div", {style:"margin-top:10px"}, [sair]));
  }

  EB.processarRetorno().then(function(ret){
    if(ret && ret.erro){ telaEmail(/expired|invalid/i.test(ret.erro) ? "O link expirou ou já foi usado. Peça um novo." : "Não foi possível entrar com esse link. Peça um novo."); return null; }
    return EB.sessao().then(function(s){
      if(!s){ telaEmail(); return null; }
      return EB.rpc("meu_perfil").then(function(p){
        if(!p){ EB.sair(); telaEmail(); return; }
        if(!p.completo || q.get("completar")) telaCompletar(p, !!q.get("completar") && p.completo);
        else if(ret && ret.ok) seguir();
        else telaLogado(p);
      });
    });
  }).catch(function(e){ console.warn(e); telaEmail("Não foi possível entrar agora. Tente de novo."); });
})();
