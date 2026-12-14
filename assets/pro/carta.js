/* EB Pro · /membros/carta/: a carta do mês para o cliente final, com a marca da assessoria ou gestora assinante.
   A carta vem do Supabase (função cartas, só Pro; rascunho só o admin vê e publica com admin_publicar_carta).
   A marca (nome, logo, cor, assinatura) fica salva só neste navegador. Imprimir gera o PDF. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("carta-box");
  if(!box) return;
  var CHAVE = "eb-carta-marca", MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  function lerMarca(){ try{ return JSON.parse(localStorage.getItem(CHAVE) || "{}"); }catch(e){ return {}; } }
  function gravarMarca(m){ try{ localStorage.setItem(CHAVE, JSON.stringify(m)); return true; }catch(e){ return false; } }
  function mesDa(c){ var m = String(c.slug).match(/(\d{4})-(\d{2})$/); if(m) return MESES[+m[2] - 1] + " de " + m[1]; var d = new Date(c.publicado_em); return MESES[d.getMonth()] + " de " + d.getFullYear(); }
  /* Logo: reduz para no máximo 480 px de largura e guarda como imagem PNG dentro do navegador. */
  function lerLogo(arq){ return new Promise(function(ok, falha){
    if(!arq || !/^image\//.test(arq.type)) return falha(new Error("arquivo"));
    var fr = new FileReader(); fr.onload = function(){ var im = new Image(); im.onload = function(){ var w = Math.min(480, im.width), h = Math.round(im.height * w / im.width);
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(im, 0, 0, w, h); ok(cv.toDataURL("image/png")); }; im.onerror = falha; im.src = fr.result; };
    fr.onerror = falha; fr.readAsDataURL(arq); }); }

  function montar(perfil, lista){
    var marca = lerMarca(), atual = lista[0] || null;
    box.appendChild(el("p", {class:"rotulo nao-imprimir", text:"EB Pro · carta do mês"}));
    box.appendChild(el("h1", {class:"disp nao-imprimir", text:"A carta do mês, com a sua marca"}));
    box.appendChild(el("p", {class:"suave nao-imprimir", style:"max-width:76ch", text:"Um resumo do mês em linguagem de cliente final: onde o bitcoin está no ciclo, quem está comprando e vendendo, o que muda no Brasil e o que acompanhar. Ponha o nome e o logo da sua empresa, imprima ou salve em PDF e mande aos seus clientes. A marca fica salva só neste navegador."}));
    if(!lista.length){ box.appendChild(el("div", {class:"aviso-box", style:"margin-top:16px", text:"A primeira carta aparece aqui assim que for publicada."})); return; }

    var fNome = el("input", {type:"text", id:"m-nome", maxlength:"80", value:marca.nome || "", placeholder:"Nome da sua empresa"});
    var fAss = el("input", {type:"text", id:"m-ass", maxlength:"120", value:marca.ass || "", placeholder:"Ex.: Ana Souza, assessora de investimentos"});
    var fCor = el("input", {type:"color", id:"m-cor", value:marca.cor || "#21428b", style:"padding:2px;min-height:44px"});
    var fLogo = el("input", {type:"file", id:"m-logo", accept:"image/png,image/jpeg,image/svg+xml"});
    var fCred = el("input", {type:"checkbox", id:"m-cred"}); fCred.checked = marca.credito !== false;
    var bTiraLogo = el("button", {type:"button", class:"mini", style:"margin-top:6px;padding:0 10px", text:"Tirar o logo"});
    var sel = el("select", {id:"m-carta"}, lista.map(function(c, i){ return el("option", {value:String(i), text:(c.publicado ? "" : "[rascunho] ") + c.titulo}); }));
    var msg = el("span", {class:"pequeno suave", role:"status"});
    box.appendChild(el("form", {class:"fp-form nao-imprimir", onsubmit:function(e){ e.preventDefault(); }}, [
      el("div", {style:"grid-column:1/-1"}, [el("label", {for:"m-carta", text:"Carta"}), sel]),
      el("div", {}, [el("label", {for:"m-nome", text:"Nome da empresa"}), fNome]),
      el("div", {}, [el("label", {for:"m-ass", text:"Quem assina o envio"}), fAss]),
      el("div", {}, [el("label", {for:"m-logo", text:"Logo (PNG ou JPG)"}), fLogo, bTiraLogo]),
      el("div", {}, [el("label", {for:"m-cor", text:"Cor da marca"}), fCor]),
      el("div", {style:"grid-column:1/-1"}, [el("label", {style:"display:flex;gap:8px;align-items:center;font-weight:500"}, [fCred, "Mostrar no rodapé que a análise é do Estratégia Bitcoin"])]),
      el("div", {style:"grid-column:1/-1"}, [msg])]));

    var acoes = el("div", {class:"nao-imprimir", style:"display:flex;gap:10px;flex-wrap:wrap;margin:0 0 16px"});
    var bPrint = el("button", {type:"button", class:"btn", text:"Imprimir ou salvar em PDF"}); bPrint.addEventListener("click", function(){ window.print(); });
    acoes.appendChild(bPrint);
    var bPub = null;
    if(perfil && perfil.papel === "admin"){
      bPub = el("button", {type:"button", class:"btn btn-contorno"});
      bPub.addEventListener("click", function(){ var pub = !atual.publicado; bPub.disabled = true;
        EB.rpc("admin_publicar_carta", {p_slug:atual.slug, p_publicar:pub}).then(function(){ atual.publicado = pub; sel.options[sel.selectedIndex].text = (pub ? "" : "[rascunho] ") + atual.titulo; desenhar(); msg.textContent = pub ? "Carta publicada para os assinantes." : "Carta voltou para rascunho."; })
          .catch(function(){ msg.textContent = "Não foi possível mudar agora."; }).then(function(){ bPub.disabled = false; }); });
      acoes.appendChild(bPub);
    }
    box.appendChild(acoes);
    var folha = el("article", {class:"carta-folha"}); box.appendChild(folha);

    function salvar(){ marca.nome = fNome.value.trim(); marca.ass = fAss.value.trim(); marca.cor = fCor.value; marca.credito = fCred.checked; if(!gravarMarca(marca)) msg.textContent = "Este navegador não deixou salvar a marca (modo privado?)."; desenhar(); }
    [fNome, fAss, fCor, fCred].forEach(function(f){ f.addEventListener("input", salvar); f.addEventListener("change", salvar); });
    fLogo.addEventListener("change", function(){ lerLogo(fLogo.files[0]).then(function(d){ marca.logo = d; salvar(); msg.textContent = "Logo salvo neste navegador."; }).catch(function(){ msg.textContent = "Não consegui ler essa imagem. Use PNG ou JPG."; }); });
    bTiraLogo.addEventListener("click", function(){ delete marca.logo; fLogo.value = ""; salvar(); });
    sel.addEventListener("change", function(){ atual = lista[+sel.value]; desenhar(); });

    function desenhar(){
      if(bPub) bPub.textContent = atual.publicado ? "Voltar para rascunho" : "Publicar para os assinantes";
      folha.innerHTML = ""; folha.style.setProperty("--cor", marca.cor || "#21428b");
      var topo = el("header", {class:"cf-topo"}, [
        marca.logo ? el("img", {src:marca.logo, alt:marca.nome || "Logo", class:"cf-logo"}) : null,
        el("div", {class:"cf-marca", text:marca.nome || "Nome da sua empresa"})]);
      folha.appendChild(topo);
      if(!atual.publicado) folha.appendChild(el("p", {class:"cf-rasc", text:"Rascunho: só o fundador vê esta versão até publicar."}));
      folha.appendChild(el("p", {class:"cf-mes", text:"Carta de " + mesDa(atual)}));
      var tit = atual.titulo.replace(/^Carta de [^:]+:\s*/i, ""); folha.appendChild(el("h2", {class:"cf-tit", text:tit.charAt(0).toUpperCase() + tit.slice(1)}));
      if(atual.resumo) folha.appendChild(el("p", {class:"cf-resumo", text:atual.resumo}));
      var corpo = el("div", {class:"cf-corpo"}); corpo.appendChild(EB.textoAula(atual.texto || "")); folha.appendChild(corpo);
      folha.appendChild(el("footer", {class:"cf-rodape"}, [
        marca.ass || marca.nome ? el("p", {}, ["Enviado por ", el("b", {text:[marca.ass, marca.nome].filter(Boolean).join(", ")})]) : null,
        marca.credito !== false ? el("p", {class:"cf-cred", text:"Análise e dados: Estratégia Bitcoin (estrategiabitcoin.github.io). Conteúdo educativo, não é recomendação de investimento."})
          : el("p", {class:"cf-cred", text:"Conteúdo educativo, não é recomendação de investimento."})]));
    }
    desenhar();
  }

  window.EBTrava(box, "Carta do mês").then(function(perfil){
    return EB.rpc("cartas").then(function(l){ montar(perfil, Array.isArray(l) ? l : []); });
  }).catch(function(e){ console.error(e); EB.aviso(box, "Não foi possível carregar a carta agora. Tente recarregar a página.", "erro"); });
})();
