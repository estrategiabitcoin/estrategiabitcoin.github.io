/* EB Pro · /membros/ = Minha conta: painel pessoal, ferramentas, textos do Pro, alertas e dados. O Painel Richter de hoje fica na Visão geral
   (/indicadores/, assets/painel-richter.js), aberto para o Pro; aqui ele não se repete. Antes: situação do Pro, Painel Richter de hoje, preferências de alerta e conteúdos.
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

  /* Alertas do Pro: desde 19/12/2026 chegam no canal privado do Telegram (um canal para todos os membros Pro).
     O convite vem do banco (canal_alertas, só Pro). E-mail e WhatsApp entram depois; as preferências deles voltam junto. */
  function preferencias(p){
    var corpo = el("div", {}, [el("p", {class:"suave pequeno", text:"Carregando…"})]);
    EB.rpc("canal_alertas").then(function(c){
      corpo.innerHTML = "";
      if(c && c.liberado && c.link){
        corpo.appendChild(el("p", {text:"Os alertas do Pro chegam no canal privado do Telegram" + (c.canal ? " \u201c" + c.canal + "\u201d" : "") + ": mudança de zona da Escala, cruzamento do custo dos holders de curto e de longo prazo, pré-alerta a 5% de um nível e o boletim das 7h."}));
        corpo.appendChild(el("a", {class:"btn", href:c.link, target:"_blank", rel:"noopener", style:"margin-top:8px", text:"Entrar no canal de alertas"}));
        corpo.appendChild(el("p", {class:"pequeno suave", style:"margin-top:10px", text:"O convite é seu: não repasse. Para parar de receber, é só sair do canal."}));
      } else {
        corpo.appendChild(el("p", {class:"suave", text:"Os alertas no Telegram estão sendo ligados. O convite do canal aparece aqui assim que ele estiver no ar."}));
      }
    }).catch(function(){ corpo.innerHTML = ""; corpo.appendChild(el("p", {class:"suave", text:"Os alertas no Telegram estão sendo ligados. O convite do canal aparece aqui assim que ele estiver no ar."})); });
    return el("div", {class:"cartao"}, [el("p", {class:"rotulo", text:"Seus alertas"}), corpo]);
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
    box.appendChild(el("p", {class:"rotulo", text:"EB Pro"}));
    box.appendChild(el("h1", {class:"disp", text:"Olá, " + (p.nome || p.email)}));
    var pend = area.pedidos_abertos || [];
    var ess = (area.planos || []).filter(function(x){ return x.slug === "eb-essencial" && !x.expirado; })[0];
    if(ess) box.appendChild(el("div", {class:"aviso-box ok", style:"margin:16px 0"}, [el("b", {text:"EB Essencial ativo" + (ess.expira_em ? " até " + EB.data(ess.expira_em) : "") + ". "}),
      "Os textos pagos chegam pelo Substack neste e-mail; a liberação leva até 1 dia útil depois da compra. As ferramentas do Essencial no site chegam a partir de março de 2027. ",
      el("a", {class:"link", href:"https://estrategiabitcoin.substack.com/archive", target:"_blank", rel:"noopener", text:"Abrir os textos"})]));
    if(pend.length){
      box.appendChild(el("div", {class:"aviso-box", style:"margin:16px 0"}, ["Seu pagamento de ", el("b", {text:pend[0].produto}), " ainda não foi confirmado. Pix leva alguns segundos; cartão, alguns minutos. ",
        pend[0].link ? el("a", {class:"link", href:pend[0].link, target:"_blank", rel:"noopener", text:"Abrir a cobrança"}) : null]));
    } else if(!ess){
      var venc = (area.planos || []).some(function(x){ return x.da_pro && x.expirado; });
      box.appendChild(el("p", {text: venc ? "Seu acesso ao Pro venceu. Renove para voltar a ver o Painel Richter completo e receber os alertas."
                                          : "Sua conta está criada, mas o Pro ainda não está ativo neste e-mail."}));
      box.appendChild(el("p", {class:"pequeno suave", text:"Comprou com outro e-mail? Saia e entre com o e-mail da compra."}));
    }
    var acoes = el("div", {style:"margin-top:12px"}, [el("a", {class:"btn btn-grande", href:EB.raiz + "pro/", text: "Conhecer o EB Pro"})]);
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

  /* Painel pessoal: os gráficos que o membro escolheu (meu_painel / salvar_painel no Supabase).
     Quem ainda não montou o dele vê o painel padrão (EBCAT.PADRAO). */
  function meuPainel(alvo){
    var CAT = window.EBCAT;
    if(!CAT || !window.EBG){ alvo.appendChild(el("p", {class:"suave", text:"O painel não carregou. Recarregue a página."})); return; }
    alvo.appendChild(el("p", {class:"suave", text:"Carregando o seu painel…"}));
    var itens = [], grade = el("div", {class:"painel-grade"}), msg = el("p", {class:"pequeno suave", role:"status"});
    var PER = {0:"tudo", 365:"1 ano", 730:"2 anos", 1461:"4 anos"};
    function salvar(){
      msg.textContent = "Salvando…";
      return EB.rpc("salvar_painel", {p_itens:itens}).then(function(r){ itens = r || itens; msg.textContent = "Painel salvo."; })
        .catch(function(){ msg.textContent = "Não foi possível salvar agora. Tente de novo."; });
    }
    function botao(txt, rot, fn){ var b = el("button", {type:"button", class:"mini", title:rot, "aria-label":rot, text:txt}); b.addEventListener("click", fn); return b; }
    function desenhar(){
      grade.innerHTML = "";
      if(!itens.length) grade.appendChild(el("p", {class:"suave", text:"Seu painel está vazio. Adicione um gráfico abaixo ou fixe um pela página de Gráficos."}));
      itens.forEach(function(it, i){
        var m = CAT.porId(it.id); if(!m) return;
        var cmp = it.cmp ? CAT.porId(it.cmp) : null, v = CAT.valor(it.id);
        var fig = el("div", {class:"grafico grafico-p"});
        var url = EB.raiz + "graficos/?m=" + encodeURIComponent(it.id) + "&d=" + (it.dias || 0) + (it.cmp ? "&cmp=" + encodeURIComponent(it.cmp) : "");
        var card = el("article", {class:"cartao painel-card"}, [
          el("div", {class:"painel-topo"}, [
            el("div", {}, [el("a", {class:"painel-tit", href:url, text:m.nome + (cmp ? " × " + cmp.nome : "")}),
                           el("div", {class:"painel-val", text:v.texto}),
                           el("div", {class:"pequeno suave", text:(PER[it.dias] || "") + (v.data ? " · dado de " + v.data.split("-").reverse().join("/") : "")})]),
            el("div", {class:"painel-acoes"}, [
              botao("↑", "Subir", function(){ if(i > 0){ var t = itens[i - 1]; itens[i - 1] = itens[i]; itens[i] = t; desenhar(); salvar(); } }),
              botao("↓", "Descer", function(){ if(i < itens.length - 1){ var t = itens[i + 1]; itens[i + 1] = itens[i]; itens[i] = t; desenhar(); salvar(); } }),
              botao("✕", "Tirar do painel", function(){ itens.splice(i, 1); desenhar(); salvar(); })
            ])
          ]), fig]);
        grade.appendChild(card);
        requestAnimationFrame(function(){ CAT.grafico(fig, it.id, {cmp:it.cmp, dias:0, janela:it.dias}); });
      });
    }
    function adicionar(){
      var sel = el("select", {"aria-label":"Gráfico para adicionar"}), per = el("select", {"aria-label":"Período"});
      CAT.GRUPOS.forEach(function(g){
        var og = el("optgroup", {label:(g.secao ? g.secao + " · " : "") + g.nome});
        g.itens.filter(function(m){ return !CAT.bloqueada(m) && (CAT.temDado(m) || m.bvd); }).forEach(function(m){ og.appendChild(el("option", {value:m.id, text:m.nome})); });
        if(og.children.length) sel.appendChild(og);
      });
      [[1461,"4 anos"],[730,"2 anos"],[365,"1 ano"],[0,"Tudo"]].forEach(function(p){ per.appendChild(el("option", {value:String(p[0]), text:p[1]})); });
      var bt = el("button", {type:"button", class:"btn", text:"Adicionar ao painel"});
      bt.addEventListener("click", function(){
        if(itens.length >= 24){ msg.textContent = "O painel aceita até 24 gráficos."; return; }
        itens.push({id:sel.value, cmp:null, dias:Number(per.value)}); desenhar(); salvar();
      });
      var padrao = el("button", {type:"button", class:"btn btn-contorno", text:"Voltar ao painel padrão"});
      padrao.addEventListener("click", function(){ itens = CAT.PADRAO.map(function(x){ return {id:x.id, cmp:null, dias:x.dias}; }); desenhar(); salvar(); });
      return el("div", {class:"painel-add"}, [sel, per, bt, padrao,
        el("a", {class:"link", href:EB.raiz + "graficos/", text:"Abrir os Gráficos para comparar indicadores"}), msg]);
    }
    Promise.all([CAT.carregar(), EB.rpc("meu_painel")]).then(function(r){
      itens = Array.isArray(r[1]) ? r[1] : CAT.PADRAO.map(function(x){ return {id:x.id, cmp:null, dias:x.dias}; });
      itens = itens.filter(function(it){ var m = CAT.porId(it.id); return m && (CAT.temDado(m) || m.bvd); });
      alvo.innerHTML = "";
      alvo.appendChild(el("p", {class:"suave", style:"max-width:70ch", text:"Os gráficos que você escolheu, sempre atualizados. Arraste e dê zoom em cada um; ordene, tire e adicione gráficos como quiser. Para comparar dois indicadores, monte na página de Gráficos e clique em “Fixar no meu painel”."}));
      alvo.appendChild(grade); alvo.appendChild(adicionar());
      desenhar();
    }).catch(function(e){ console.error(e); alvo.innerHTML = ""; EB.aviso(alvo, "Não foi possível carregar o seu painel agora. Tente de novo em instantes.", "erro"); });
  }

  function telaPro(area){
    var p = area.perfil;
    box.appendChild(el("p", {class:"rotulo", text:"Minha conta · EB Pro ativo" + (p.pro_ate && p.pro_ate !== "infinity" ? " até " + EB.data(p.pro_ate) : "")}));
    box.appendChild(el("h1", {class:"disp", text:"Olá, " + (p.nome || p.email)}));
    box.appendChild(el("div", {class:"aviso-box ok", style:"margin-top:8px"}, [el("b", {text:"O Painel Richter de hoje está na Visão geral, "}), "aberto para você: os níveis de curto e longo prazo, a distância do preço e os últimos alertas. ", el("a", {class:"link", href:EB.raiz + "indicadores/#painel-richter", text:"Abrir a Visão geral"})]));
    box.appendChild(el("h2", {class:"disp", id:"painel", text:"Meu painel"}));
    var alvoP = el("div"); box.appendChild(alvoP); meuPainel(alvoP);
    box.appendChild(el("h2", {class:"disp", text:"Ferramentas do Pro"}));
    box.appendChild(el("div", {class:"grade", style:"margin-top:12px"}, [
      ["graficos/", "Gráficos", "Todas as métricas com busca, comparar duas no mesmo gráfico e o histórico dia a dia."],
      ["membros/alocacao/", "Simulador de alocação", "Quanto da carteira em bitcoin, com rebalanceamento, contra o CDI, em reais."],
      ["membros/imposto/", "Imposto sobre bitcoin", "DARF do mês, imposto do exterior e o que vai na declaração."],
      ["membros/impostos-brasil/", "Impostos do Brasil", "Os impostos pagos no ano, ao vivo, a arrecadação federal ano a ano, os dias trabalhados para pagar impostos e cada tributo."],
      ["membros/carta/", "Carta do mês", "O resumo do mês para o seu cliente, com a marca da sua empresa."]
    ].map(function(f){ return el("a", {class:"cartao", href:EB.raiz + f[0], style:"text-decoration:none;color:inherit;display:block"}, [el("b", {text:f[1]}), el("p", {class:"suave pequeno", style:"margin:6px 0 0", text:f[2]})]); })));
    box.appendChild(el("h2", {class:"disp", text:"Textos do Pro"}));
    box.appendChild(conteudos(area.conteudos || []));
    box.appendChild(el("h2", {class:"disp", text:"Alertas"}));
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
