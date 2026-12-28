/* Estratégia Bitcoin · /alertas/: o cliente liga alertas prontos, cria os próprios e escolhe onde receber.
   Regras e limites ficam no banco (20261228150000_alertas_do_cliente.sql): Grátis 1, Essencial 10, Pro 100; um aviso por
   fechamento, só quando o valor cruza o limite. Aqui é só a tela.
   Quem tem a conta grátis sem ter entrado por e-mail vê tudo e confirma o e-mail na hora de ligar o primeiro alerta.
   ?metrica=mvrv abre o formulário com a métrica escolhida (link "Criar alerta" da página de Gráficos). */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el, box = document.getElementById("alertas-box");
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
  var q = new URLSearchParams(location.search);
  var cat = null, meu = null, logado = false, porMetrica = {}, porModelo = {};
  var NOME_PLANO = {gratis:"Grátis", essencial:"Essencial", pro:"Pro"}, K_PEND = "eb-alerta-pendente";
  var GRUPOS = [["fundo", "Sinais de fundo"], ["topo", "Sinais de topo"], ["tendencia", "Mudança de tendência"]];
  var COND = {acima:"subir acima de", abaixo:"cair abaixo de", cruza:"cruzar, para cima ou para baixo,"};
  var ERROS = {alerta_repetido:"Você já tem este alerta ligado.", valor_invalido:"Confira o valor.", muitos_alertas:"Apague alertas antigos antes de criar outro.",
    ja_incluido:"Este alerta já é automático no seu plano.", so_membros_pro:"Esta métrica é do EB Pro.", sem_dado:"Esta métrica está sem dado hoje. Tente amanhã.",
    telegram_desligado:"O Telegram ainda está sendo ligado."};

  function fmt(m, v, casas){
    if(v == null) return "–";
    var c = casas == null ? m.casas : casas, n = Math.abs(v).toLocaleString("pt-BR", {minimumFractionDigits: casas == null ? c : 0, maximumFractionDigits:c});
    var neg = v < 0 && Number(Math.abs(v).toFixed(c)) !== 0 ? "−" : "";
    return neg + ({usd:"US$ ", usdmi:"US$ ", brl:"R$ "}[m.formato] || "") + n + ({pct:"%", usdmi:" milhões"}[m.formato] || "");
  }
  function limite(m, v){ return fmt(m, v, 6); }
  function dia(iso){ return iso ? iso.split("-").reverse().join("/") : ""; }
  function selo(s){ return el("span", {class:"pl-tier " + s, text:NOME_PLANO[s]}); }
  function titulo(a){ var mo = a.modelo && porModelo[a.modelo], m = porMetrica[a.metrica];
    return mo ? mo.titulo : m.nome + ({acima:" acima de ", abaixo:" abaixo de ", cruza:" cruza "}[a.condicao]) + limite(m, a.valor); }
  /* "60.000", "0,8", "R$ 300 mil" não: só número. Ponto com 3 casas é milhar, como se escreve aqui. */
  function ler(t){
    t = String(t).replace(/[−–]/g, "-").replace(/US\$|R\$|%|\s/gi, "");
    if(!/^-?[\d.,]+$/.test(t)) return NaN;
    if(t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
    else if(/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    return t.split(".").length > 2 || t === "" || t === "-" ? NaN : Number(t);
  }
  function plano(){ return meu ? meu.plano : "gratis"; }
  function lerPend(){ try{ var p = JSON.parse(localStorage.getItem(K_PEND) || "null"); return p && Date.now() - p.em < 36e5 ? p.args : null; }catch(e){ return null; } }
  function gravarPend(a){ try{ if(a) localStorage.setItem(K_PEND, JSON.stringify({args:a, em:Date.now()})); else localStorage.removeItem(K_PEND); }catch(e){} }

  /* ---------- Partes da tela: cada uma se redesenha sozinha ---------- */
  var pConta = el("p", {class:"al-conta"}), pRecado = el("div", {class:"al-recado", role:"status"}), pCanais = el("section", {class:"al-sec", id:"onde"}),
      pMeus = el("section", {class:"al-sec", id:"meus"}), pProntos = el("section", {class:"al-sec", id:"prontos"}), pForm = el("section", {class:"al-sec", id:"criar"}), pAvisos = el("section", {class:"al-sec", id:"avisos"});

  function recado(filhos, tipo){ pRecado.innerHTML = ""; if(!filhos) return; pRecado.appendChild(el("div", {class:"aviso-box " + (tipo || "")}, [].concat(filhos))); pRecado.scrollIntoView({block:"nearest", behavior:"smooth"}); }
  function recadoLimite(){
    var p = plano(), n = meu ? meu.limite : 1;
    if(p === "pro") return recado("O Pro tem " + n + " alertas ligados ao mesmo tempo. Desligue um para ligar outro.");
    recado(["O plano " + NOME_PLANO[p] + " tem " + (n === 1 ? "1 alerta ligado" : n + " alertas ligados") + " por vez. Desligue " + (n === 1 ? "o atual" : "um") + " para trocar, ou ",
      el("a", {class:"link", href:EB.raiz + "planos/", text: p === "gratis" ? "tenha 10 no Essencial ou 100 no Pro" : "tenha 100 no Pro"}), "."]);
  }
  function erro(e){
    var c = e && e.codigo;
    if(c === "login_necessario"){ EB.irParaLogin("/alertas/"); return; }
    if(c === "limite_do_plano"){ recadoLimite(); return; }
    recado(ERROS[c] || "Não foi possível salvar agora. Tente de novo em instantes.", "erro");
  }
  function mudar(fn, args, ok){
    return EB.rpc(fn, args).then(function(n){ meu = n; recado(null); desenhar(); if(ok) recado(ok, "ok"); return true; }).catch(function(e){ desenhar(); erro(e); return false; });
  }
  function criar(args, ok){
    if(!logado){ gravarPend(args); pedirEmail(); return Promise.resolve(false); }
    return mudar("criar_alerta", args, ok);
  }

  /* Conta grátis sem login: confirma o e-mail (link, sem senha) antes do primeiro alerta. */
  function pedirEmail(){
    var c = null; try{ c = JSON.parse(localStorage.getItem("eb-conta") || "null"); }catch(e){}
    var i = el("input", {type:"email", id:"al-email", autocomplete:"email", inputmode:"email", value:(c && c.email) || "", placeholder:"seu@email.com"}), er = el("p", {class:"erro-form", role:"alert"});
    var b = el("button", {type:"submit", class:"btn", text:"Receber o link"});
    var f = el("form", {class:"al-linha", novalidate:true}, [i, b]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault(); var em = i.value.trim().toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){ er.textContent = "Confira o e-mail."; i.focus(); return; }
      b.disabled = true; b.textContent = "Enviando…";
      EB.enviarLink(em, "/alertas/").then(function(){ recado([el("b", {text:"Confira o seu e-mail. "}), "Enviamos um link para " + em + ". Abra neste mesmo aparelho e o alerta que você escolheu é ligado sozinho. Não chegou em 2 minutos? Olhe no spam."], "ok"); })
        .catch(function(e){ b.disabled = false; b.textContent = "Receber o link"; er.textContent = e.status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : "Não foi possível enviar agora. Tente de novo."; });
    });
    recado([el("b", {text:"Falta confirmar o seu e-mail. "}), "É para lá que o alerta vai. Enviamos um link de acesso, sem senha.", f, er]); i.focus();
  }

  function cabecalho(){
    pConta.innerHTML = "";
    if(!meu){ pConta.appendChild(selo("gratis")); pConta.appendChild(document.createTextNode(" 1 alerta grátis para começar")); return; }
    pConta.appendChild(selo(meu.plano));
    pConta.appendChild(document.createTextNode(" " + meu.usados + " de " + meu.limite + (meu.limite === 1 ? " alerta ligado" : " alertas ligados")));
  }

  function canais(){
    pCanais.innerHTML = ""; if(!logado || !meu) return;
    var c = meu.canais, msg = el("p", {class:"pequeno suave al-msg", role:"status"});
    function op(chave, texto, nota, ligado){
      var i = el("input", {type:"checkbox"}); i.checked = ligado;
      i.addEventListener("change", function(){ var a = {}; a[chave] = i.checked; i.disabled = true; mudar("salvar_canais_alerta", a); });
      return el("label", {class:"al-op"}, [i, el("span", {}, [el("b", {text:texto}), el("span", {class:"suave pequeno", text:nota})])]);
    }
    var cx = el("div", {class:"cartao al-canais"}, [op("p_email", "E-mail", c.endereco, c.email)]);
    if(c.telegram_ligado){
      cx.appendChild(op("p_telegram", "Telegram", "Conversa direta com o robô, só com os seus alertas.", c.telegram));
      var d = el("button", {type:"button", class:"al-txt", text:"Desconectar o Telegram"});
      d.addEventListener("click", function(){ d.disabled = true; EB.rpc("desligar_meu_telegram").then(recarregar).catch(erro); });
      cx.appendChild(d);
    } else if(c.telegram_disponivel){
      var b = el("button", {type:"button", class:"btn btn-contorno al-bt", text:"Ligar o meu Telegram"});
      b.addEventListener("click", function(){
        b.disabled = true; var jan = window.open("", "_blank");   // abre já no toque: depois da resposta, o celular bloquearia
        EB.rpc("meu_codigo_telegram").then(function(r){
          if(!/^https:\/\/t\.me\//.test(r.link)) throw new Error("link");
          if(jan){ jan.opener = null; jan.location = r.link; } 
          msg.innerHTML = ""; msg.appendChild(document.createTextNode("No Telegram, toque em Começar (ou Iniciar). ")); msg.appendChild(el("a", {class:"link", href:r.link, target:"_blank", rel:"noopener", text:"Abrir o Telegram"})); esperarTelegram(0);
        }).catch(function(e){ if(jan) jan.close(); b.disabled = false; erro(e); });
      });
      cx.appendChild(el("div", {class:"al-op al-op-bt"}, [el("span", {}, [el("b", {text:"Telegram"}), el("span", {class:"suave pequeno", text:"Os seus alertas numa conversa direta com o nosso robô."})]), b]));
    }
    if(!c.email && !(c.telegram_ligado && c.telegram)) cx.appendChild(el("p", {class:"pequeno al-atencao", text:"Nenhum canal ligado: os avisos só aparecem nesta página."}));
    cx.appendChild(msg);
    pCanais.appendChild(el("h2", {class:"disp", text:"Onde receber"})); pCanais.appendChild(cx);
  }
  function esperarTelegram(n){
    if(n > 40) return;
    setTimeout(function(){ EB.rpc("meus_alertas_cliente").then(function(r){ if(r.canais.telegram_ligado){ meu = r; desenhar(); recado("Telegram ligado. Os seus alertas passam a chegar lá também.", "ok"); } else esperarTelegram(n + 1); }).catch(function(){ esperarTelegram(n + 1); }); }, 3000);
  }

  function meus(){
    pMeus.innerHTML = "";
    var l = meu ? meu.alertas : [], pago = plano() !== "gratis";
    if(!l.length && !pago) return;
    pMeus.appendChild(el("h2", {class:"disp", text:"Os seus alertas"}));
    if(pago) pMeus.appendChild(el("div", {class:"al-item al-auto"}, [el("div", {}, [el("b", {text:"Alertas da Escala de Richter"}), el("p", {class:"suave pequeno", text: plano() === "pro"
      ? "Mudança de zona, custo de curto e de longo prazo, pré-alerta e boletim das 7h. Automáticos no Pro, não contam no limite."
      : "Mudança de zona e cruzamento do custo de curto e de longo prazo. Automáticos no Essencial, não contam no limite."})]), el("a", {class:"link pequeno", href:EB.raiz + "membros/#alertas", text:"Configurar"})]));
    l.forEach(function(a){
      var m = porMetrica[a.metrica]; if(!m) return;
      var estado = !a.ativo ? (a.recorrente ? "Desligado" : a.ultimo_em ? "Avisou em " + dia(a.ultimo_em) + " e desligou" : "Desligado") : !a.valendo ? "Pausado: fora do seu plano" : a.recorrente ? "Avisa sempre que cruzar" : "Avisa uma vez";
      var hoje = m.valor != null ? "Fechou em " + fmt(m, m.valor) + " · " : "";
      var bl = el("button", {type:"button", class:"al-txt", text: a.ativo ? "Desligar" : "Ligar"}), ba = el("button", {type:"button", class:"al-txt", text:"Apagar", "aria-label":"Apagar o alerta " + titulo(a)});
      bl.addEventListener("click", function(){ bl.disabled = true; mudar("mudar_alerta", {p_id:a.id, p_ativo:!a.ativo}); });
      ba.addEventListener("click", function(){ ba.disabled = true; mudar("apagar_alerta", {p_id:a.id}); });
      pMeus.appendChild(el("div", {class:"al-item" + (a.ativo && a.valendo ? "" : " al-off")}, [el("div", {}, [el("b", {text:titulo(a)}),
        el("p", {class:"suave pequeno", text:hoje + estado + (a.disparos ? " · " + a.disparos + (a.disparos === 1 ? " aviso" : " avisos") + (a.ultimo_em ? ", o último em " + dia(a.ultimo_em) : "") : "")})]), el("div", {class:"al-acoes"}, [bl, ba])]));
    });
  }

  function prontos(){
    pProntos.innerHTML = "";
    pProntos.appendChild(el("h2", {class:"disp", text:"Alertas prontos"}));
    pProntos.appendChild(el("p", {class:"suave", text:"Os níveis que marcaram fundos, topos e viradas do bitcoin. Ligue o que interessa."}));
    var p = plano();
    GRUPOS.forEach(function(g){
      var l = cat.modelos.filter(function(x){ return x.sinal === g[0]; }); if(!l.length) return;
      pProntos.appendChild(el("h3", {text:g[1]}));
      var ul = el("div", {class:"al-lista"});
      l.forEach(function(mo){
        var m = porMetrica[mo.metrica], a = meu && meu.alertas.filter(function(x){ return x.ativo && x.metrica === mo.metrica && x.condicao === mo.condicao && x.valor === mo.valor; })[0];
        var fechado = mo.selo === "pro" && p !== "pro", auto = mo.incluido && p !== "gratis";
        var hist = mo.vezes_5a == null ? "" : mo.vezes_5a === 0 ? "Não aconteceu nos últimos 5 anos" : (mo.vezes_5a === 1 ? "1 vez" : mo.vezes_5a + " vezes") + " em 5 anos" + (mo.ultima_vez ? ", a última em " + dia(mo.ultima_vez) : "");
        var meta = [m.valor != null ? "Fechou em " + fmt(m, m.valor) : null, hist].filter(Boolean).join(" · ");
        var acao;
        if(auto) acao = el("span", {class:"al-incluido", text:"Automático no seu plano"});
        else if(fechado) acao = el("a", {class:"al-pro", href:EB.raiz + "planos/", "aria-label":mo.titulo + ": só no EB Pro. Ver os planos"}, [selo("pro")]);
        else {
          var i = el("input", {type:"checkbox", role:"switch", "aria-label":mo.titulo}); i.checked = !!a;
          i.addEventListener("change", function(){ var on = i.checked; i.disabled = true; (on ? criar({p_modelo:mo.slug}) : mudar("apagar_alerta", {p_id:a.id})).then(function(){ i.disabled = false; if(!logado) i.checked = false; }); });
          acao = el("span", {class:"al-chave"}, [i, el("i", {"aria-hidden":"true"})]);
        }
        ul.appendChild(el(auto || fechado ? "div" : "label", {class:"al-item" + (fechado ? " al-off" : "")}, [el("div", {}, [el("b", {text:mo.titulo}), el("p", {class:"suave pequeno", text:mo.texto}), meta ? el("p", {class:"al-meta", text:meta}) : null]), acao]));
      });
      pProntos.appendChild(ul);
    });
  }

  /* Formulário: guarda o que a pessoa já digitou quando a tela se redesenha */
  var F = {metrica:q.get("metrica") || "preco", condicao:"abaixo", valor:"", sempre:true};
  function form(){
    pForm.innerHTML = "";
    var p = plano(); if(!porMetrica[F.metrica] || (porMetrica[F.metrica].selo === "pro" && p !== "pro")) F.metrica = "preco";
    var sm = el("select", {id:"al-m"}), sc = el("select", {id:"al-c"}), iv = el("input", {id:"al-v", type:"text", inputmode:"decimal", autocomplete:"off", placeholder:"Ex.: 0,8"}), frase = el("p", {class:"al-frase", role:"status"});
    var grupos = []; cat.metricas.forEach(function(m){ if(grupos.indexOf(m.grupo) < 0) grupos.push(m.grupo); });
    grupos.forEach(function(g){ var og = el("optgroup", {label:g}); cat.metricas.filter(function(m){ return m.grupo === g; }).forEach(function(m){
      og.appendChild(el("option", {value:m.chave, text:m.nome, disabled:m.selo === "pro" && p !== "pro"})); }); sm.appendChild(og); });
    [["abaixo", "Cair abaixo de"], ["acima", "Subir acima de"], ["cruza", "Cruzar (os dois lados)"]].forEach(function(c){ sc.appendChild(el("option", {value:c[0], text:c[1]})); });
    sm.value = F.metrica; sc.value = F.condicao; iv.value = F.valor;
    var rs = el("input", {type:"radio", name:"al-r", value:"sempre"}), ru = el("input", {type:"radio", name:"al-r", value:"uma"}); rs.checked = F.sempre; ru.checked = !F.sempre;
    var b = el("button", {type:"submit", class:"btn", text:"Criar alerta"}), un = el("span", {class:"al-un"});
    function conta(){
      F = {metrica:sm.value, condicao:sc.value, valor:iv.value, sempre:rs.checked};
      var m = porMetrica[F.metrica], v = ler(iv.value); un.textContent = {usd:"em dólar", brl:"em reais", pct:"em %", usdmi:"em milhões de dólares"}[m.formato] || "";
      iv.placeholder = "Ex.: " + (m.valor == null ? "1" : Math.abs(m.valor) >= 100 ? (Math.round(m.valor / 1000) * 1000 || Math.round(m.valor)).toLocaleString("pt-BR") : m.valor.toLocaleString("pt-BR", {maximumFractionDigits:m.casas}));
      frase.innerHTML = ""; frase.appendChild(document.createTextNode(m.texto + (m.valor != null ? " Fechou em " + fmt(m, m.valor) + " em " + dia(m.dia) + "." : "")));
      if(iv.value.trim() === ""){ return null; }
      if(isNaN(v)){ frase.appendChild(el("b", {class:"al-atencao", text:" Escreva só o número, como 0,8 ou 60.000."})); return null; }
      var t = " Você será avisado quando " + COND[F.condicao] + " " + limite(m, v) + ".";
      if(m.valor != null && F.condicao !== "cruza" && (m.valor >= v) === (F.condicao === "acima")) t += " Já está " + F.condicao + ": o aviso sai na próxima vez que cruzar.";
      frase.appendChild(el("b", {text:t})); return v;
    }
    [sm, sc, rs, ru].forEach(function(x){ x.addEventListener("change", conta); }); iv.addEventListener("input", conta);
    var f = el("form", {class:"cartao al-form", novalidate:true}, [
      el("div", {class:"al-campos"}, [
        el("div", {}, [el("label", {for:"al-m", text:"Avisar quando"}), sm]), el("div", {}, [el("label", {for:"al-c", text:"Condição"}), sc]),
        el("div", {}, [el("label", {for:"al-v"}, ["Valor ", un]), iv])]),
      frase,
      el("div", {class:"al-rep", role:"radiogroup", "aria-label":"Quantas vezes avisar"}, [el("label", {}, [rs, " Sempre que cruzar"]), el("label", {}, [ru, " Só uma vez"])]), b]);
    f.addEventListener("submit", function(ev){ ev.preventDefault(); var v = conta(); if(v == null){ if(iv.value.trim() === "") frase.appendChild(el("b", {class:"al-atencao", text:" Escreva o valor."})); iv.focus(); return; }
      b.disabled = true; var dados = {p_metrica:F.metrica, p_condicao:F.condicao, p_valor:v, p_recorrente:F.sempre};
      criar(dados, "Alerta criado.").then(function(ok){ b.disabled = false; if(ok){ F.valor = ""; form(); } }); });
    pForm.appendChild(el("h2", {class:"disp", text:"Criar o seu"}));
    pForm.appendChild(el("p", {class:"suave", text:"Escolha a métrica e o valor que importa para você."}));
    pForm.appendChild(f); conta();
  }

  function avisos(){
    pAvisos.innerHTML = ""; var l = meu ? meu.avisos : []; if(!l.length) return;
    pAvisos.appendChild(el("h2", {class:"disp", text:"Últimos avisos"}));
    pAvisos.appendChild(el("ul", {class:"lista"}, l.map(function(a){ return el("li", {}, [el("span", {class:"meta", text:dia(a.dia)}), el("div", {}, [el("b", {text:a.titulo})]), el("div", {class:"suave pequeno", text:a.texto}),
      a.pagina ? el("a", {class:"link pequeno", href:EB.raiz + "graficos/?m=" + encodeURIComponent(a.pagina), text:"Ver o gráfico"}) : null]); })));
  }
  function desenhar(){ cabecalho(); canais(); meus(); prontos(); avisos(); if(!pForm.firstChild || pForm.getAttribute("data-plano") !== plano()){ form(); pForm.setAttribute("data-plano", plano()); } }
  function recarregar(){ return Promise.all([EB.rpc("meus_alertas_cliente")]).then(function(r){ meu = r[0]; desenhar(); }); }

  EB.sessao().then(function(s){
    logado = !!s;
    return Promise.all([EB.rpc("alertas_catalogo"), logado ? EB.rpc("meus_alertas_cliente") : null]);
  }).then(function(r){
    cat = r[0]; meu = r[1];
    cat.metricas.forEach(function(m){ porMetrica[m.chave] = m; }); cat.modelos.forEach(function(m){ porModelo[m.slug] = m; });
    box.innerHTML = "";
    box.appendChild(el("h1", {class:"disp", text:"Alertas"}));
    box.appendChild(el("p", {class:"al-intro", text:"Escolha o que acompanhar. No dia em que o valor cruzar o limite, o aviso chega à noite, depois do fechamento das 21h de Brasília."}));
    [pConta, el("p", {class:"al-atalhos"}, [el("a", {class:"link", href:"#prontos", text:"Alertas prontos"}), el("a", {class:"link", href:"#criar", text:"Criar o seu"})]), pRecado, pMeus, pCanais, pProntos, pForm, pAvisos, el("p", {class:"educativo", text:"Um alerta avisa que um número cruzou um limite; não diz o que fazer. Conteúdo educativo, não é recomendação de investimento. O envio depende de serviços de terceiros e pode atrasar ou falhar."})].forEach(function(x){ box.appendChild(x); });
    desenhar();
    var pend = lerPend();
    if(logado && pend){ gravarPend(null); criar(pend, "E-mail confirmado e alerta ligado."); }
    if(q.get("metrica")) pForm.scrollIntoView();
    else if(location.hash){ var h = document.getElementById(location.hash.slice(1)); if(h) h.scrollIntoView(); }
  }).catch(function(e){ console.error(e); EB.aviso(box, "Não foi possível abrir os alertas agora. Tente de novo em instantes.", "erro"); });
})();
