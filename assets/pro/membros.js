/* EB Inteligência · /membros/: situação do Pro, Painel Richter de hoje, preferências de alerta e conteúdos.
   Quem não é Pro vê o convite para o /pro/. O dado do painel vem só pela função painel_richter (membro Pro). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("membros-box");
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }

  function numero(rotulo, valor, nota){
    return el("div", {class:"cartao numero"}, [el("span", {text:rotulo}), el("b", {text:valor}), nota ? el("span", {text:nota}) : null]);
  }
  function distancia(preco, nivel){
    if(preco == null || nivel == null || !Number(nivel)) return null;
    var d = (Number(preco) / Number(nivel) - 1) * 100;
    return (d >= 0 ? "preço " : "preço ") + Math.abs(d).toLocaleString("pt-BR", {maximumFractionDigits:1}) + "% " + (d >= 0 ? "acima" : "abaixo");
  }

  function painel(alvo){
    alvo.appendChild(el("p", {class:"suave", text:"Carregando o Painel Richter…"}));
    EB.rpc("painel_richter", {p_dias:30}).then(function(d){
      alvo.innerHTML = "";
      var h = d && d.hoje;
      if(!h){ alvo.appendChild(el("div", {class:"aviso-box", text:"O Painel Richter começa a aparecer aqui assim que o primeiro dado do dia for carregado."})); return; }
      alvo.appendChild(el("p", {}, ["Zona de hoje: ", el("span", {class:"zona " + (h.zona || ""), text: EB.ZONAS[h.zona] || "–"}), el("span", {class:"suave pequeno", text:"  ·  dado de " + EB.data(h.dia)})]));
      alvo.appendChild(el("div", {class:"grade", style:"margin-top:16px"}, [
        numero("Preço", EB.dolar(h.preco)),
        numero("Preço realizado", EB.dolar(h.preco_realizado), distancia(h.preco, h.preco_realizado)),
        numero("Custo dos holders de curto prazo", EB.dolar(h.custo_curto), distancia(h.preco, h.custo_curto)),
        numero("Custo dos holders de longo prazo", EB.dolar(h.custo_longo), distancia(h.preco, h.custo_longo)),
        numero("MVRV", h.mvrv == null ? "–" : Number(h.mvrv).toLocaleString("pt-BR", {maximumFractionDigits:2}), "abaixo de 1: acumulação · acima de 3: euforia")
      ]));
      var al = (d.alertas || []).slice(0, 5);
      alvo.appendChild(el("h3", {text:"Últimos alertas"}));
      if(!al.length) alvo.appendChild(el("p", {class:"suave", text:"Nenhum alerta disparado ainda."}));
      else alvo.appendChild(el("ul", {class:"lista"}, al.map(function(a){ return el("li", {}, [el("span", {class:"meta", text:EB.data(a.em)}), el("div", {text:a.texto})]); })));
    }).catch(function(){ alvo.innerHTML = ""; EB.aviso(alvo, "Não foi possível carregar o painel agora. Tente de novo em instantes.", "erro"); });
  }

  function preferencias(p){
    var a = p.alertas || {};
    var opcoes = [["email", "Alertas por e-mail"], ["whatsapp", "Alertas no WhatsApp"], ["pre_alerta", "Pré-alertas (preço a 5% de um nível, só WhatsApp)"], ["boletim", "Boletim das 7h (só WhatsApp)"]];
    var caixas = {}, msg = el("p", {class:"pequeno suave", role:"status"});
    var f = el("form", {class:"form"}, opcoes.map(function(o){
      var c = el("input", {type:"checkbox", name:o[0]}); c.checked = a[o[0]] !== false; caixas[o[0]] = c;
      c.addEventListener("change", salvar);
      return el("label", {class:"check"}, [c, el("span", {text:o[1]})]);
    }).concat([msg]));
    function salvar(){
      var v = {}; Object.keys(caixas).forEach(function(k){ v[k] = caixas[k].checked; });
      msg.textContent = "Salvando…";
      EB.rpc("atualizar_perfil", {p_nome:p.nome, p_consent_eb:!!p.consent_eb, p_alertas:v})
        .then(function(){ msg.textContent = "Salvo."; }).catch(function(){ msg.textContent = "Não foi possível salvar. Tente de novo."; });
    }
    var numero = ((window.EB_CONFIG || {}).WHATSAPP_NUMERO || "").replace(/\D/g, "");
    var wa;
    if(p.whatsapp_ligado) wa = el("p", {class:"pequeno"}, ["WhatsApp ligado no número com final " + (p.whatsapp_final || "") + ". Para desligar, mande PARAR para o número do EB."]);
    else if(!numero) wa = el("p", {class:"pequeno suave", text:"Os alertas no WhatsApp entram em breve."});
    else {
      wa = el("button", {class:"btn", type:"button", style:"margin-top:8px", text:"Ligar o WhatsApp"});
      wa.addEventListener("click", function(){
        wa.disabled = true;
        var janela = window.open("", "_blank");   // abre já no clique, para o navegador não bloquear
        EB.rpc("gerar_vinculo_whatsapp").then(function(r){
          var u = "https://wa.me/" + numero + "?text=" + encodeURIComponent("ATIVAR " + r.codigo);
          if(janela) janela.location.href = u; else location.href = u;
          wa.textContent = "Envie a mensagem que abriu no WhatsApp";
        }).catch(function(){ if(janela) janela.close(); wa.disabled = false; wa.textContent = "Tentar de novo"; });
      });
    }
    return el("div", {class:"cartao"}, [el("p", {class:"rotulo", text:"Seus alertas"}), f, wa]);
  }

  function conteudos(lista){
    if(!lista.length) return el("p", {class:"suave", text:"Os textos do Pro aparecem aqui."});
    return el("ul", {class:"lista"}, lista.map(function(c){
      return el("li", {}, [el("a", {href:"conteudo/?c=" + encodeURIComponent(c.slug)}, [
        el("span", {class:"meta", text:EB.data(c.publicado_em)}),
        el("div", {}, [el("b", {text:c.titulo}), c.nivel === "pro" ? el("span", {class:"tag-pro", text:"PRO"}) : null]),
        c.resumo ? el("div", {class:"suave pequeno", text:c.resumo}) : null
      ])]);
    }));
  }

  function telaNaoPro(area){
    var p = area.perfil;
    box.appendChild(el("p", {class:"rotulo", text:"EB Inteligência"}));
    box.appendChild(el("h1", {class:"disp", text:"Olá, " + (p.nome || p.email)}));
    var pend = area.pedidos_abertos || [];
    if(pend.length){
      box.appendChild(el("div", {class:"aviso-box", style:"margin:16px 0"}, ["Seu pagamento de ", el("b", {text:pend[0].produto}), " ainda não foi confirmado. Pix leva alguns segundos; cartão, alguns minutos. ",
        pend[0].link ? el("a", {class:"link", href:pend[0].link, target:"_blank", rel:"noopener", text:"Abrir a cobrança"}) : null]));
    } else {
      var venc = (area.planos || []).some(function(x){ return x.da_pro && x.expirado; });
      box.appendChild(el("p", {text: venc ? "Seu acesso ao Pro venceu. Renove para voltar a ver o Painel Richter completo e receber os alertas."
                                          : "Sua conta está criada, mas o Pro ainda não está ativo neste e-mail."}));
      box.appendChild(el("p", {class:"pequeno suave", text:"Comprou com outro e-mail? Saia e entre com o e-mail da compra."}));
    }
    var acoes = el("div", {style:"margin-top:12px"}, [el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text: "Conhecer o EB Inteligência"})]);
    box.appendChild(acoes);
    oferecerBeta(acoes);
    box.appendChild(el("h2", {class:"disp", text:"Textos recentes"}));
    box.appendChild(conteudos(area.conteudos || []));
  }

  var MSG_BETA = {beta_lotado:"As vagas do beta acabaram. Você continua na lista e avisamos quando abrir o lote de fundador.",
                  beta_fechado:"O beta está fechado agora.", acesso_revogado:"Este e-mail não pode entrar no beta. Fale com a gente."};
  function oferecerBeta(acoes){
    EB.rpc("planos").then(function(ps){
      var b = (ps || []).filter(function(x){ return x.slug === "pro-beta" && x.gratuito && x.vagas_restantes !== 0; })[0];
      if(!b) return;
      var erro = el("p", {class:"erro-form", role:"alert"});
      var bt = el("button", {class:"btn btn-grande", type:"button", style:"margin-left:8px", text:"Ativar meu beta grátis"});
      bt.addEventListener("click", function(){
        bt.disabled = true; bt.textContent = "Ativando…";
        EB.rpc("entrar_beta").then(function(){ EB.track("beta", {}); location.href = EB.raiz + "membros/"; })
          .catch(function(e){ bt.disabled = false; bt.textContent = "Ativar meu beta grátis"; erro.textContent = MSG_BETA[e && e.codigo] || "Não foi possível ativar agora. Tente de novo."; });
      });
      acoes.appendChild(bt); acoes.appendChild(erro);
      if(new URLSearchParams(location.search).get("beta") === "1") bt.focus();
    }).catch(function(){});
  }

  function telaPro(area){
    var p = area.perfil;
    box.appendChild(el("p", {class:"rotulo", text:"EB Inteligência · ativo" + (p.pro_ate && p.pro_ate !== "infinity" ? " até " + EB.data(p.pro_ate) : "")}));
    box.appendChild(el("h1", {class:"disp", text:"Olá, " + (p.nome || p.email)}));
    box.appendChild(el("h2", {class:"disp", text:"Painel Richter"}));
    var alvo = el("div"); box.appendChild(alvo); painel(alvo);
    box.appendChild(el("div", {style:"display:flex;gap:12px;flex-wrap:wrap;margin-top:20px"}, [
      el("a", {class:"btn btn-grande", href:EB.raiz + "membros/indicadores/", text:"Ver os gráficos dos indicadores"}),
      el("a", {class:"btn btn-grande", href:EB.raiz + "membros/laboratorio/", text:"Laboratório de estratégias"})
    ]));
    box.appendChild(el("h2", {class:"disp", text:"Textos do Pro"}));
    box.appendChild(conteudos(area.conteudos || []));
    box.appendChild(el("h2", {class:"disp", text:"Preferências"}));
    box.appendChild(preferencias(p));
    if(p.papel === "admin") box.appendChild(el("div", {class:"aviso-box", style:"margin-top:32px"}, [
      el("b", {text:"Área do fundador: "}), el("a", {class:"link", href:EB.raiz + "membros/admin/", text:"liberar e revogar acessos ao Pro"})]));
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return EB.rpc("minha_area").then(function(area){
      box.innerHTML = "";
      if(!area || !area.perfil){ EB.irParaLogin(); return; }
      if(!area.perfil.completo){ location.href = EB.raiz + "entrar/?completar=1&volta=" + encodeURIComponent(location.pathname); return; }
      if(area.perfil.pro) telaPro(area); else telaNaoPro(area);
      var sair = el("button", {class:"btn btn-contorno", type:"button", style:"margin-top:40px", text:"Sair"});
      sair.addEventListener("click", function(){ EB.sair(); location.href = EB.raiz + "entrar/"; });
      box.appendChild(el("div", {}, [el("a", {class:"link pequeno", href:EB.raiz + "entrar/?completar=1", text:"Meus dados"})]));
      box.appendChild(sair);
    });
  }).catch(function(e){
    if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
    EB.aviso(box, "Não foi possível abrir a área agora. Tente de novo em instantes.", "erro");
  });
})();
