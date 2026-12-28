/* /assinar/?plano=essencial | pro: compra dos dois planos pelo site (Asaas).
   O preço e as parcelas vêm do banco (produto_venda); produto não publicado = venda fechada.
   Pix: QR na tela e confirmação automática. Cartão: a pessoa digita na página do Asaas, nunca aqui. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, box = document.getElementById("assinar-box");
  var q = new URLSearchParams(location.search);
  var SLUG = {essencial:"eb-essencial", pro:"eb-inteligencia", teste:"teste-compra"};
  var chave = SLUG.hasOwnProperty(q.get("plano")) ? q.get("plano") : "essencial";
  var volta = "/assinar/?plano=" + chave;
  var INFO = {
    essencial:{nome:"EB Essencial", itens:["Todos os textos pagos da newsletter, no seu e-mail", "O arquivo dos textos pagos já publicados",
      "Alerta por e-mail no fechamento do dia, quando a zona muda ou o preço cruza o custo médio de curto ou de longo prazo",
      "A partir de março: Painel Richter com 1 ano de histórico, alocação, imposto e o clube de leitura"],
      garantia:"Você tem 7 dias para desistir, com devolução integral."},
    pro:{nome:"EB Pro", itens:["Painel Richter, todas as métricas desde 2010 e as ferramentas do Pro", "Alertas no Telegram, por e-mail ou nos dois, cerca de 1 hora depois de o preço cruzar um nível da Escala", "Relatório mensal, carta semanal e a conversa com o analista",
      "Todos os textos pagos da newsletter"], garantia:"Garantia de 30 dias, com devolução integral."},
    teste:{nome:"Compra teste", itens:["Só para conferir a cobrança"], garantia:""}
  }[chave];
  var MSG = {cpf_cnpj_invalido:"Confira o CPF ou CNPJ.", pagamento_recusado:"O Asaas não aceitou os dados. Confira o nome e o CPF ou CNPJ.",
             produto_nao_encontrado:"Este plano não está à venda agora.", parcelas_invalidas:"Escolha outro número de parcelas."};
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  function topo(p){
    box.innerHTML = "";
    box.appendChild(el("p", {class:"rotulo", text:"Assinar"}));
    box.appendChild(el("h1", {class:"disp", tabindex:"-1", text:INFO.nome}));
    if(!p) return;
    box.appendChild(el("p", {class:"as-preco"}, [el("b", {text:EB.reais(p.preco_centavos)}), p.prazo_acesso_dias === 365 ? " por ano" : ""]));
    if(p.parcelas_max > 1) box.appendChild(el("p", {class:"suave", text:"À vista no Pix ou no cartão, ou em até " + p.parcelas_max + "x de " + EB.reais2(Math.ceil(p.preco_centavos / p.parcelas_max)) + " no cartão."}));
    box.appendChild(el("ul", {class:"as-itens"}, INFO.itens.map(function(t){ return el("li", {text:t}); })));
  }

  function fechado(){
    topo(null);
    EB.aviso(box.appendChild(el("div")), "A assinatura pelo site ainda não abriu.");
    box.appendChild(el("p", {style:"margin-top:20px"}, [el("a", {class:"btn", href:EB.raiz + "planos/", text:"Ver os planos"})]));
  }

  function pedirEmail(p){
    topo(p);
    var erro = el("p", {class:"erro-form", role:"alert"});
    var i = el("input", {id:"a-email", type:"email", autocomplete:"email", inputmode:"email", required:true});
    var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Continuar"});
    var f = el("form", {class:"form", novalidate:true}, [el("div", {class:"campo"}, [el("label", {for:"a-email", text:"Seu e-mail"}), i]), erro, bt,
      el("p", {class:"pequeno suave", text:"Enviamos um link para confirmar o e-mail. O acesso fica ligado a ele. Depois você escolhe Pix ou cartão."})]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault();
      var em = i.value.trim().toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){ erro.textContent = "Confira o e-mail."; i.focus(); return; }
      bt.disabled = true; bt.textContent = "Enviando…"; erro.textContent = "";
      EB.enviarLink(em, volta).then(function(){
        topo(p);
        box.appendChild(el("div", {class:"aviso-box ok", role:"status"}, ["Enviamos um link para ", el("b", {text:em}), ". Abra o e-mail neste aparelho e toque no link para voltar a esta página e pagar. Não chegou em 2 minutos? Olhe no spam."]));
        var o = el("button", {class:"btn btn-contorno", type:"button", style:"margin-top:16px", text:"Usar outro e-mail"});
        o.addEventListener("click", function(){ pedirEmail(p); }); box.appendChild(o);
      }).catch(function(e){ bt.disabled = false; bt.textContent = "Continuar";
        erro.textContent = e.status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : "Não foi possível enviar agora. Tente de novo."; });
    });
    box.appendChild(f);
  }

  function pagar(p, perfil){
    topo(p);
    var nome = el("input", {id:"a-nome", autocomplete:"name", maxlength:"120", value:perfil.nome || ""});
    var doc = el("input", {id:"a-doc", inputmode:"numeric", autocomplete:"off", maxlength:"18"});
    var pix = el("input", {type:"radio", name:"forma", value:"PIX"}), cartao = el("input", {type:"radio", name:"forma", value:"CREDIT_CARD"});
    pix.checked = true;
    var parc = el("select", {id:"a-parc"}), max = p.parcelas_max || 1, n;
    for(n = 1; n <= max; n++) parc.appendChild(el("option", {value:String(n), text: n === 1 ? "À vista: " + EB.reais2(p.preco_centavos) : n + "x de " + EB.reais2(Math.round(p.preco_centavos / n))}));
    var cParc = el("div", {class:"campo", hidden:true}, [el("label", {for:"a-parc", text:"Parcelas"}), parc]);
    function forma(){ cParc.hidden = !(cartao.checked && max > 1); bt.textContent = cartao.checked ? "Ir para o cartão" : "Gerar o Pix"; }
    var aceite = el("input", {type:"checkbox", id:"a-ok"});
    var erro = el("p", {class:"erro-form", role:"alert"}), bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit"});
    pix.addEventListener("change", forma); cartao.addEventListener("change", forma); forma();
    var f = el("form", {class:"form", novalidate:true}, [
      el("p", {class:"pequeno suave"}, ["Conta: ", el("b", {text:perfil.email}), ". O acesso abre neste e-mail."]),
      el("div", {class:"campo"}, [el("label", {for:"a-nome", text:"Nome completo ou razão social"}), nome]),
      el("div", {class:"campo"}, [el("label", {for:"a-doc", text:"CPF ou CNPJ"}), doc]),
      el("fieldset", {class:"as-formas"}, [el("legend", {text:"Como quer pagar"}), el("label", {}, [pix, "Pix"]), el("label", {}, [cartao, "Cartão de crédito"])]),
      cParc,
      el("label", {class:"check"}, [aceite, el("span", {}, ["Li e aceito os ", el("a", {class:"link", href:EB.raiz + "termos/", target:"_blank", rel:"noopener", text:"Termos de uso e compra"}), "."])]),
      erro, bt,
      el("p", {class:"pequeno suave", text:"Pagamento único, sem renovação automática. Processado pelo Asaas; os dados do cartão não passam pelo nosso site. " + INFO.garantia})]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault();
      var d = doc.value.replace(/\D/g, "");
      if(nome.value.trim().length < 3){ erro.textContent = "Preencha o nome."; nome.focus(); return; }
      if(d.length !== 11 && d.length !== 14){ erro.textContent = MSG.cpf_cnpj_invalido; doc.focus(); return; }
      if(!aceite.checked){ erro.textContent = "Para continuar, aceite os termos."; aceite.focus(); return; }
      var ehCartao = cartao.checked;
      bt.disabled = true; bt.textContent = "Gerando a cobrança…"; erro.textContent = "";
      EB.checkout({produto_id:p.id, forma: ehCartao ? "CREDIT_CARD" : "PIX", parcelas: ehCartao ? Number(parc.value) : 1, cpf_cnpj:d, nome:nome.value.trim()}).then(function(r){
        EB.track("checkout", {plano:chave, forma: ehCartao ? "cartao" : "pix"});
        if(r.ja_tem_acesso){ pronto(); return; }
        if(r.pix){ mostrarPix(p, r); return; }
        if(r.link){ location.href = r.link; return; }
        throw {codigo:"sem_link"};
      }).catch(function(e){
        if(e && e.codigo === "login_necessario"){ pedirEmail(p); return; }
        bt.disabled = false; forma();
        erro.textContent = MSG[e && e.codigo] || "Não foi possível gerar a cobrança agora. Tente de novo em instantes.";
      });
    });
    box.appendChild(f);
  }

  function mostrarPix(p, r){
    topo(null);
    box.appendChild(el("p", {}, ["Pague ", el("b", {text:EB.reais2(r.valor_centavos)}), " com o Pix abaixo. Esta tela avisa quando o pagamento cair."]));
    if(r.pix.imagem_base64) box.appendChild(el("img", {class:"as-qr", width:"240", height:"240", alt:"QR Code do Pix", src:"data:image/png;base64," + r.pix.imagem_base64}));
    var copia = el("textarea", {class:"as-copia", rows:"3", readonly:true, "aria-label":"Código Pix copia e cola"}); copia.value = r.pix.payload || "";
    var bt = el("button", {class:"btn btn-grande btn-bloco", type:"button", text:"Copiar o código Pix"});
    bt.addEventListener("click", function(){
      copia.select();
      (navigator.clipboard ? navigator.clipboard.writeText(copia.value) : Promise.reject()).catch(function(){ document.execCommand("copy"); }).then(function(){ bt.textContent = "Copiado"; });
    });
    var st = el("p", {class:"suave", role:"status", text:"Aguardando o pagamento…"});
    box.appendChild(copia); box.appendChild(bt); box.appendChild(st);
    esperar(p, st);
  }

  /* Pergunta ao banco a cada 5 s (15 min no máximo); o acesso só aparece depois do aviso do Asaas. */
  function esperar(p, st){
    var fim = Date.now() + 15 * 60000;
    (function ver(){
      EB.rpc("minha_area").then(function(a){
        if((a.planos || []).some(function(x){ return x.slug === p.slug && !x.expirado; })) return pronto();
        throw 0;
      }).catch(function(){
        if(Date.now() < fim) setTimeout(ver, 5000);
        else st.textContent = "Ainda não recebemos o aviso do pagamento. Se você já pagou, o acesso abre sozinho: confira em Minha conta daqui a pouco.";
      });
    })();
  }

  function pronto(){
    topo(null);
    box.appendChild(el("div", {class:"aviso-box ok", role:"status"}, [el("b", {text:"Pagamento confirmado. "}),
      chave === "teste" ? "A cobrança e a liberação funcionaram." :
      chave === "pro" ? "O seu EB Pro está ativo. Os textos pagos da newsletter chegam neste mesmo e-mail em até 1 dia útil." :
      "O seu EB Essencial está ativo. Liberamos os textos pagos da newsletter neste mesmo e-mail em até 1 dia útil."]));
    box.appendChild(el("p", {style:"margin-top:20px"}, [el("a", {class:"btn btn-grande", href:EB.raiz + "membros/", text:"Abrir a minha conta"})]));
    box.querySelector("h1").focus();
  }

  EB.rpc("produto_venda", {p_slug:SLUG[chave]}).then(function(p){
    if(!p){ fechado(); return; }
    return EB.sessao().then(function(s){
      if(!s){ pedirEmail(p); return; }
      return EB.rpc("minha_area").then(function(a){
        if(!a || !a.perfil){ pedirEmail(p); return; }
        if((a.planos || []).some(function(x){ return x.slug === p.slug && !x.expirado; })){ pronto(); return; }
        pagar(p, a.perfil);
      });
    });
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(volta); return; }
    topo(null); EB.aviso(box.appendChild(el("div")), "Não foi possível abrir a compra agora. Tente recarregar a página.", "erro");
  });
})();
