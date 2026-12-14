/* EB Inteligência · um texto (análise de quarta e sexta, série, PDF). Título e resumo para todos;
   o corpo só chega do banco se o texto for aberto ou a pessoa for Pro (função conteudo_detalhe). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("conteudo-box");
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
  var slug = new URLSearchParams(location.search).get("c") || "";
  if(!/^[a-z0-9-]+$/.test(slug)){ EB.aviso(box, "Texto não encontrado.", "erro"); return; }

  EB.rpc("conteudo_detalhe", {p_slug: slug}).then(function(c){
    box.innerHTML = "";
    if(!c || c.erro){ EB.aviso(box, "Texto não encontrado.", "erro"); return; }
    document.title = c.titulo + " · EB Inteligência";
    box.appendChild(el("p", {class:"rotulo", text:EB.data(c.publicado_em) + (c.nivel === "pro" ? " · EB Inteligência" : "")}));
    box.appendChild(el("h1", {class:"disp", text:c.titulo}));
    if(c.resumo) box.appendChild(el("p", {class:"suave", text:c.resumo}));
    if(!c.liberado){
      box.appendChild(el("div", {class:"aviso-box", style:"margin-top:24px"}, [
        el("b", {text:"Este texto é do EB Inteligência. "}),
        c.logado ? "O Pro não está ativo neste e-mail." : "Entre com o e-mail da compra para ler.",
        el("div", {style:"margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"}, [
          c.logado ? null : el("a", {class:"btn", href:EB.raiz + "entrar/?volta=" + encodeURIComponent(location.pathname + location.search), text:"Entrar"}),
          el("a", {class:"btn btn-contorno", href:EB.raiz + "pro/", text:"Conhecer o EB Inteligência"})
        ])
      ]));
      return;
    }
    if(c.video_embed_url && EB.videoPermitido(c.video_embed_url)){
      box.appendChild(el("div", {style:"position:relative;padding-top:56.25%;margin:24px 0"}, [
        el("iframe", {src:c.video_embed_url, title:c.titulo, allow:"fullscreen; picture-in-picture", allowfullscreen:true, loading:"lazy", style:"position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:8px"})]));
    }
    if(c.texto){ var t = el("div", {class:"texto", style:"margin-top:24px"}); t.appendChild(EB.textoAula(c.texto)); box.appendChild(t); }
    if(c.tem_arquivo){
      var bt = el("button", {class:"btn", type:"button", style:"margin-top:20px", text:"Baixar " + (c.arquivo_nome || "o arquivo")});
      bt.addEventListener("click", function(){
        bt.disabled = true;
        EB.rpc("arquivo_do_conteudo", {p_slug: slug}).then(function(r){ return EB.assinarArquivo(r.path, c.arquivo_nome); })
          .then(function(u){ location.href = u; }).catch(function(){ bt.textContent = "Não foi possível baixar agora"; })
          .then(function(){ bt.disabled = false; });
      });
      box.appendChild(bt);
    }
    box.appendChild(el("p", {class:"educativo", text:"Conteúdo educativo sobre o Bitcoin e os dados da rede. Não é recomendação de compra ou venda, nem previsão de preço."}));
  }).catch(function(){ EB.aviso(box, "Não foi possível abrir o texto agora. Tente de novo.", "erro"); });
})();
