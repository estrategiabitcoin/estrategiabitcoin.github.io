/* EB Inteligência · /pro/: caixa de compra.
   Enquanto nenhum plano pago estiver publicado, mostra só a lista de espera (lista.js).
   Quando "pro-fundador" (ou "pro-anual") é publicado no banco, a mesma página passa a vender:
   pede o CPF, cria a cobrança pela função checkout (Asaas) e mostra o Pix ou leva ao cartão. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("compra-box"), lista = document.getElementById("lista-box");
  if(!box || !EB.configurado()) return;
  var MSG = {lote_esgotado:"As vagas deste lote acabaram.", venda_encerrada:"O prazo deste lote terminou.",
             cpf_cnpj_invalido:"Confira o CPF.", login_necessario:"Entre com o seu e-mail para continuar."};

  function emBreve(){
    box.appendChild(el("p", {class:"pequeno", style:"margin:0 0 12px", text:"O lote de fundador ainda não abriu. Entre na lista e avisamos por e-mail no dia da abertura."}));
  }

  function vender(p){
    if(lista) lista.hidden = true;
    var v = document.getElementById("vagas");
    if(v && p.vagas_restantes != null) v.textContent = p.vagas_restantes + " de " + p.vagas + " vagas de fundador";
    if(p.venda_ate && v) v.textContent += " · até " + EB.data(p.venda_ate);
    EB.sessao().then(function(s){
      if(!s){
        box.appendChild(el("a", {class:"btn btn-grande btn-bloco", href:EB.raiz + "entrar/?volta=" + encodeURIComponent("/pro/#comprar"), text:"Garantir minha vaga"}));
        box.appendChild(el("p", {class:"pequeno suave", text:"Primeiro você entra com o seu e-mail; depois escolhe Pix ou cartão."}));
        return;
      }
      formulario(p);
    });
  }

  function formulario(p){
    var cpf = el("input", {id:"c-cpf", inputmode:"numeric", autocomplete:"off", maxlength:"18", placeholder:"000.000.000-00", required:true});
    var pix = el("input", {type:"radio", name:"forma", value:"PIX", checked:true});
    var cartao = el("input", {type:"radio", name:"forma", value:"CREDIT_CARD"});
    var erro = el("p", {class:"erro-form", role:"alert"});
    var bt = el("button", {class:"btn btn-grande btn-bloco", type:"submit", text:"Pagar " + EB.reais(p.preco_centavos)});
    var f = el("form", {class:"form", novalidate:true}, [
      el("div", {class:"campo"}, [el("label", {for:"c-cpf", text:"CPF (para a cobrança)"}), cpf]),
      el("div", {class:"formas"}, [el("label", {}, [pix, "Pix"]), el("label", {}, [cartao, "Cartão"])]),
      erro, bt,
      el("p", {class:"pequeno suave", text:"Pagamento pelo Asaas. Garantia de 7 dias. Ao pagar, você concorda com os Termos de uso."})]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault();
      var doc = cpf.value.replace(/\D/g, "");
      if(doc.length !== 11 && doc.length !== 14){ erro.textContent = "Confira o CPF."; cpf.focus(); return; }
      bt.disabled = true; bt.textContent = "Gerando a cobrança…"; erro.textContent = "";
      EB.checkout({produto_id:p.id, forma: cartao.checked ? "CREDIT_CARD" : "PIX", cpf_cnpj:doc}).then(function(r){
        EB.track("checkout", {forma: cartao.checked ? "cartao" : "pix"});
        if(r.ja_tem_acesso){ location.href = EB.raiz + "membros/"; return; }
        if(r.pix){ mostrarPix(r); return; }
        if(r.link){ location.href = r.link; return; }
        throw {codigo:"sem_link"};
      }).catch(function(e){
        bt.disabled = false; bt.textContent = "Pagar " + EB.reais(p.preco_centavos);
        erro.textContent = MSG[e && e.codigo] || "Não foi possível gerar a cobrança agora. Tente de novo em instantes.";
      });
    });
    box.appendChild(f);
  }

  function mostrarPix(r){
    box.innerHTML = "";
    box.appendChild(el("p", {}, [el("b", {text:"Pague com Pix para liberar o acesso."})]));
    if(r.pix.imagem_base64) box.appendChild(el("img", {class:"pix-qr", alt:"QR Code do Pix", src:"data:image/png;base64," + r.pix.imagem_base64}));
    var copia = el("textarea", {class:"copia", rows:"3", readonly:true}); copia.value = r.pix.payload || "";
    var bt = el("button", {class:"btn btn-contorno btn-bloco", type:"button", style:"margin-top:8px", text:"Copiar o código Pix"});
    bt.addEventListener("click", function(){ copia.select(); try{ navigator.clipboard.writeText(copia.value); }catch(_){ document.execCommand("copy"); } bt.textContent = "Copiado"; });
    box.appendChild(copia); box.appendChild(bt);
    box.appendChild(el("p", {class:"pequeno suave", text:"Assim que o Pix cair, o acesso abre sozinho. Depois é só entrar em /membros/ com este e-mail."}));
    box.appendChild(el("a", {class:"btn btn-grande btn-bloco", style:"margin-top:8px", href:EB.raiz + "membros/", text:"Já paguei: abrir a área Pro"}));
  }

  EB.rpc("planos").then(function(ps){
    var pagos = (ps || []).filter(function(x){ return x.da_pro && !x.gratuito && x.vagas_restantes !== 0; });
    var p = pagos.filter(function(x){ return x.slug === "pro-fundador"; })[0] || pagos[0];
    if(p) vender(p); else emBreve();
  }).catch(emBreve);
})();
