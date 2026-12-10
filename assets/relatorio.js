/* Estratégia Bitcoin · página do relatório grátis (/relatorio/), produto de entrada do EB Pro.
   Formulário curto: grava o e-mail na lista de espera do EB Pro (origem "outlook-2027") e libera o PDF na hora.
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
    el("p", {class:"pequeno suave", style:"margin-top:10px", text:"Você entra na lista do EB Pro e recebe o aviso quando abrir vagas. Sem spam; sai quando quiser."})
  ]);
  box.appendChild(f);

  function liberar(){
    EB.track("relatorio_download", {edicao: ORIGEM});
    box.innerHTML = "";
    var baixar = el("a", {class:"btn btn-grande btn-bloco", href:PDF, download:"", text:"Baixar o PDF"});
    var pro = el("div", {class:"aviso-box", style:"margin-top:20px"}, [
      el("b", {text:"Próximo passo: o EB Pro."}),
      " Os oito sensores do relatório mudam toda semana. O EB Pro mostra o Painel Richter completo e avisa quando o preço cruza as linhas que separam os cenários. Você já está na lista.",
      el("div", {style:"margin-top:12px"}, [el("a", {class:"btn btn-contorno", href:EB.raiz + "pro/?utm_source=site&utm_medium=relatorio&utm_campaign=" + ORIGEM, text:"Conhecer o EB Pro"})])
    ]);
    box.appendChild(el("div", {class:"liberado"}, [
      el("h2", {text:"Pronto. O relatório é seu."}),
      el("p", {class:"suave pequeno", text:"Se o download não começar sozinho, use o botão abaixo."}),
      baixar, pro,
      el("p", {class:"pequeno suave", style:"margin-top:16px"}, ["Quer o Painel on-chain todo domingo? ",
        el("a", {class:"link", href:((window.EB_CONFIG || {}).LINKS || {}).newsletter || "https://estrategiabitcoin.substack.com/subscribe", target:"_blank", rel:"noopener", text:"Assine a newsletter grátis"}), "."])
    ]));
    // Beta grátis: aparece só quando o produto "pro-beta" estiver publicado e com vaga
    if(EB.configurado()){
      EB.rpc("planos").then(function(ps){
        var b = (ps || []).filter(function(x){ return x.slug === "pro-beta" && x.gratuito && x.vagas_restantes !== 0; })[0];
        if(!b) return;
        var vagas = b.vagas_restantes == null ? "" : " Restam " + b.vagas_restantes + " vagas.";
        pro.innerHTML = "";
        pro.appendChild(el("b", {text:"Beta grátis do EB Pro aberto."}));
        pro.appendChild(document.createTextNode(" Use o Painel Richter completo e os alertas de graça até o lançamento." + vagas));
        pro.appendChild(el("div", {style:"margin-top:12px"}, [el("a", {class:"btn", href:EB.raiz + "membros/?beta=1", text:"Entrar no beta grátis"})]));
      }).catch(function(){ /* sem beta: fica o convite da lista */ });
    }
    try{ var a = document.createElement("a"); a.href = PDF; a.download = ""; document.body.appendChild(a); a.click(); a.remove(); }catch(e){}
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
