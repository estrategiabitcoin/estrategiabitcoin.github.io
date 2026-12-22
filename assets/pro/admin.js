/* EB Pro · /membros/admin/: o fundador libera e revoga o acesso pelo e-mail.
   Enquanto o pagamento não é automático, é só por aqui que alguém vira membro Pro.
   As funções do banco (admin_*) recusam quem não é admin; esta página só desenha. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("admin-box");
  if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
  var MSG = {so_admin:"Esta página é só do fundador.", email_invalido:"Confira o e-mail.", prazo_invalido:"Prazo inválido."};
  var lista = el("div"), conversas = el("div");
  var PERFIL = {gestora:"Gestora", family_office:"Family office", assessoria:"Assessoria", empresa:"Empresa", pessoa_fisica:"Pessoa física", outro:"Outro"};

  function carregarConversas(){
    conversas.innerHTML = "";
    EB.rpc("admin_pedidos_conversa").then(function(ps){
      ps = ps || [];
      var novos = ps.filter(function(p){ return p.situacao === "novo"; }).length;
      conversas.appendChild(el("h2", {class:"disp", text:"Pedidos de conversa (" + novos + " novos)"}));
      conversas.appendChild(el("p", {class:"suave pequeno", text:"Vêm do formulário da página /pro/. Responda em até 2 dias úteis, como a página promete."}));
      if(!ps.length){ conversas.appendChild(el("p", {class:"suave", text:"Nenhum ainda."})); return; }
      conversas.appendChild(tabela(["Quando", "Quem", "Contato", "Mensagem", "Situação"], ps.map(function(p){
        var sel = el("select", {}, ["novo","conversando","cliente","descartado"].map(function(s){ var o = el("option", {value:s, text:s}); if(s === p.situacao) o.selected = true; return o; }));
        sel.addEventListener("change", function(){ EB.rpc("admin_situacao_conversa", {p_id:p.id, p_situacao:sel.value}).catch(function(){ alert("Não foi possível salvar agora."); }); });
        return [EB.data(p.created_at),
          el("span", {}, [el("b", {text:p.nome}), el("br"), document.createTextNode([p.empresa, PERFIL[p.perfil]].filter(Boolean).join(" · ") || "–")]),
          el("span", {}, [el("a", {class:"link", href:"mailto:" + p.email, text:p.email}), el("br"), document.createTextNode(p.telefone || "")]),
          p.mensagem || "–", sel];
      })));
    }).catch(function(){ EB.aviso(conversas, "Não foi possível carregar os pedidos de conversa.", "erro"); });
  }

  /* Contas grátis (/cadastro/): desde 19/12/2026 o benefício é um texto pago por mês no site (/texto-do-mes/), sem cortesia no Substack.
     O CSV serve para incluir as contas como assinantes grátis da newsletter.
     O CSV traz só os e-mails novos desde a última exportação neste navegador (ou todos, no outro botão). */
  var contas = el("div");
  function csv(linhas){ return "email\n" + linhas.map(function(c){ return String(c.email).replace(/[\r\n,;"]/g, ""); }).join("\n") + "\n"; }
  function baixar(nome, texto){ var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], {type:"text/csv"})); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  var PERF = {pf:"Pessoa física", assessor:"Assessor", gestora:"Gestora / family office", empresa:"Empresa", outro:"Outro"};
  function carregarContas(){
    contas.innerHTML = "";
    EB.rpc("admin_contas_gratis").then(function(cs){
      cs = cs || [];
      var ult = ""; try{ ult = localStorage.getItem("eb-admin-substack") || ""; }catch(e){}
      var novas = cs.filter(function(c){ return !ult || c.criado_em > ult; });
      contas.appendChild(el("h2", {class:"disp", text:"Contas grátis (" + cs.length + ")"}));
      contas.appendChild(el("p", {class:"suave pequeno", text:"Quem cria a conta grátis lê um texto pago por mês no site (/texto-do-mes/); não precisa dar cortesia no Substack. O CSV serve para incluir quem aceitou receber novidades como assinante grátis da newsletter (Substack: Subscribers, Add subscribers, sem cortesia)."}));
      var b1 = el("button", {class:"btn", type:"button", text:"Baixar CSV das novas (" + novas.length + ")"});
      var b2 = el("button", {class:"btn btn-contorno", type:"button", style:"margin-left:8px", text:"Baixar CSV de todas"});
      b1.disabled = !novas.length;
      b1.addEventListener("click", function(){ baixar("contas-gratis-novas-" + new Date().toISOString().slice(0, 10) + ".csv", csv(novas)); try{ localStorage.setItem("eb-admin-substack", cs.length ? cs[0].criado_em : new Date().toISOString()); }catch(e){} carregarContas(); });
      b2.addEventListener("click", function(){ baixar("contas-gratis-todas-" + new Date().toISOString().slice(0, 10) + ".csv", csv(cs)); });
      contas.appendChild(el("p", {}, [b1, b2]));
      if(ult) contas.appendChild(el("p", {class:"suave pequeno", text:"Última exportação das novas: " + EB.data(ult) + "."}));
      if(!cs.length){ contas.appendChild(el("p", {class:"suave", text:"Nenhuma conta ainda."})); return; }
      contas.appendChild(tabela(["Quando", "Nome", "E-mail", "Perfil", "Novidades"], cs.slice(0, 50).map(function(c){
        return [EB.data(c.criado_em), c.nome || "sem nome", c.email, PERF[c.perfil] || c.perfil || "sem perfil", c.novidades ? "sim" : "não"];
      })));
    }).catch(function(e){ EB.aviso(contas, MSG[e && e.codigo] || "Não foi possível carregar as contas grátis.", "erro"); });
  }

  /* Vendas do site (Asaas). O acesso no site abre sozinho; os textos pagos no Substack são liberados à mão. */
  var vendas = el("div");
  function carregarVendas(){
    vendas.innerHTML = "";
    EB.rpc("admin_vendas").then(function(vs){
      vs = vs || [];
      var ST = {pago:"pago", aguardando:"aguardando pagamento", estornado:"devolvido"};
      var faltam = vs.filter(function(v){ return v.status === "pago" && !v.textos_liberados_em && v.slug !== "teste-compra"; }).length;
      vendas.appendChild(el("h2", {class:"disp", text:"Vendas (" + vs.filter(function(v){ return v.status === "pago"; }).length + " pagas, " + faltam + " sem os textos)"}));
      vendas.appendChild(el("p", {class:"suave pequeno", text:"O acesso no site abre sozinho. Os textos pagos, não: no Substack, inclua o e-mail como assinante com cortesia de 1 ano (Subscribers, Add subscribers) e marque aqui. A página promete até 1 dia útil. Se devolver uma venda, tire também a cortesia no Substack."}));
      if(!vs.length){ vendas.appendChild(el("p", {class:"suave", text:"Nenhuma ainda."})); return; }
      vendas.appendChild(tabela(["Quando", "Nome", "Cliente", "Plano", "Situação", "Textos no Substack"], vs.map(function(v){
        var t = "–";
        if(v.status === "pago" && v.slug !== "teste-compra"){
          t = el("input", {type:"checkbox", "aria-label":"Textos liberados para " + v.email}); t.checked = !!v.textos_liberados_em;
          t.addEventListener("change", function(){ EB.rpc("admin_textos_liberados", {p_pedido:v.id, p_feito:t.checked}).then(carregarVendas).catch(function(){ alert("Não foi possível salvar agora."); carregarVendas(); }); });
        }
        return [EB.data(v.criado_em), v.nome || "–", v.email, v.produto + " · " + EB.reais(v.valor_centavos) + (v.forma === "PIX" ? " no Pix" : " em " + v.parcelas + "x"), ST[v.status] || v.status, t];
      })));
    }).catch(function(){ EB.aviso(vendas, "Não foi possível carregar as vendas.", "erro"); });
  }

  function prazo(v){ return v ? "até " + EB.data(v) : "sem prazo"; }

  function carregar(){
    lista.innerHTML = "";
    lista.appendChild(el("p", {class:"suave", text:"Carregando os membros…"}));
    EB.rpc("admin_membros").then(function(d){
      lista.innerHTML = "";
      var m = d.membros || [], p = d.pendentes || [];
      lista.appendChild(el("h2", {class:"disp", text:"Com acesso (" + m.length + ")"}));
      if(!m.length) lista.appendChild(el("p", {class:"suave", text:"Ninguém ainda."}));
      else lista.appendChild(tabela(["E-mail", "Nome", "Como entrou", "Acesso", ""], m.map(function(x){
        var como = x.origem === "cortesia" ? "liberado por você" : x.origem === "compra" ? "compra" : "beta grátis";
        return [x.email, x.nome || "–", como, prazo(x.expira_em), x.papel === "admin" ? el("span", {class:"suave pequeno", text:"você"}) : botaoRevogar(x.email)];
      })));
      lista.appendChild(el("h2", {class:"disp", text:"Liberados que ainda não entraram (" + p.length + ")"}));
      lista.appendChild(el("p", {class:"suave pequeno", text:"O acesso vira Pro no primeiro login com este e-mail."}));
      if(!p.length) lista.appendChild(el("p", {class:"suave", text:"Nenhum."}));
      else lista.appendChild(tabela(["E-mail", "Nota", "Acesso", ""], p.map(function(x){
        return [x.email, x.nota || "–", prazo(x.expira_em), botaoRevogar(x.email)];
      })));
      lista.appendChild(el("p", {class:"suave pequeno", style:"margin-top:24px", text:"Lista de espera: " + (d.lista_espera || 0) + " e-mails."}));
    }).catch(function(e){ lista.innerHTML = ""; EB.aviso(lista, MSG[e && e.codigo] || "Não foi possível carregar a lista agora.", "erro"); });
  }

  function tabela(cab, linhas){
    return el("table", {class:"tab"}, [
      el("thead", {}, [el("tr", {}, cab.map(function(c, i){ return el("th", {class: i === 1 ? "esconde" : null, text:c}); }))]),
      el("tbody", {}, linhas.map(function(l){ return el("tr", {}, l.map(function(c, i){
        return el("td", {class: i === 1 ? "esconde" : null}, [typeof c === "string" ? document.createTextNode(c) : c]); })); }))
    ]);
  }

  function botaoRevogar(email){
    var b = el("button", {class:"btn btn-contorno", type:"button", text:"Revogar"});
    b.addEventListener("click", function(){
      if(!confirm("Tirar o acesso Pro de " + email + "?")) return;
      b.disabled = true;
      EB.rpc("admin_revogar_pro", {p_email:email}).then(carregar)
        .catch(function(e){ b.disabled = false; alert(MSG[e && e.codigo] || "Não foi possível revogar agora."); });
    });
    return b;
  }

  function formulario(){
    var email = el("input", {type:"email", id:"a-email", required:true, autocomplete:"off", placeholder:"nome@exemplo.com"});
    var dias = el("select", {id:"a-dias"}, [
      el("option", {value:"", text:"Sem prazo"}), el("option", {value:"30", text:"30 dias"}),
      el("option", {value:"90", text:"90 dias"}), el("option", {value:"365", text:"1 ano"})]);
    var nota = el("input", {type:"text", id:"a-nota", maxlength:"200", placeholder:"Ex.: sócio, testador, amigo"});
    var msg = el("div", {style:"margin-top:12px"});
    var bt = el("button", {class:"btn btn-grande", type:"submit", text:"Liberar acesso"});
    var f = el("form", {class:"form cartao", style:"margin:20px 0 32px"}, [
      el("div", {class:"linha-form"}, [
        el("div", {class:"campo"}, [el("label", {for:"a-email", text:"E-mail"}), email]),
        el("div", {class:"campo"}, [el("label", {for:"a-dias", text:"Por quanto tempo"}), dias])]),
      el("div", {class:"campo"}, [el("label", {for:"a-nota", text:"Nota (só você vê)"}), nota]),
      bt, msg]);
    f.addEventListener("submit", function(ev){
      ev.preventDefault(); bt.disabled = true; msg.innerHTML = "";
      EB.rpc("admin_liberar_pro", {p_email:email.value, p_dias: dias.value ? Number(dias.value) : null, p_nota: nota.value || null})
        .then(function(r){
          bt.disabled = false;
          EB.aviso(msg, r.situacao === "liberado"
            ? r.email + " já tinha conta e agora é membro Pro."
            : r.email + " está liberado. Vira Pro assim que entrar pela primeira vez em estrategiabitcoin.com.br/entrar/.", "ok");
          email.value = ""; nota.value = ""; carregar();
        })
        .catch(function(e){ bt.disabled = false; EB.aviso(msg, MSG[e && e.codigo] || "Não foi possível liberar agora.", "erro"); });
    });
    return f;
  }

  EB.sessao().then(function(s){
    if(!s){ EB.irParaLogin(); return; }
    return EB.rpc("meu_perfil").then(function(p){
      box.innerHTML = "";
      if(!p || p.papel !== "admin"){ EB.aviso(box, "Esta página é só do fundador.", "erro"); return; }
      box.appendChild(el("p", {class:"rotulo", text:"Área do fundador"}));
      box.appendChild(el("h1", {class:"disp", text:"Clientes e pedidos"}));
      box.appendChild(el("p", {class:"suave", text:"As compras no site abrem o acesso sozinhas. Aqui você também libera o Pro à mão. A pessoa entra em estrategiabitcoin.com.br/entrar/ com esse e-mail e recebe o link de acesso."}));
      box.appendChild(vendas);
      box.appendChild(conversas);
      box.appendChild(contas);
      box.appendChild(el("h2", {class:"disp", text:"Liberar acesso"}));
      box.appendChild(formulario());
      box.appendChild(lista);
      carregarVendas();
      carregarConversas();
      carregarContas();
      carregar();
    });
  }).catch(function(){ EB.aviso(box, "Não foi possível abrir agora. Tente de novo em instantes.", "erro"); });
})();
