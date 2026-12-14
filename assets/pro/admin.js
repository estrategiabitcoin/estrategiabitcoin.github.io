/* EB Inteligência · /membros/admin/: o fundador libera e revoga o acesso pelo e-mail.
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
      box.appendChild(el("p", {class:"rotulo", text:"EB Inteligência · teste fechado"}));
      box.appendChild(el("h1", {class:"disp", text:"Clientes e pedidos"}));
      box.appendChild(el("p", {class:"suave", text:"Enquanto o pagamento não é automático, o Pro só abre para os e-mails que você liberar aqui. A pessoa entra em estrategiabitcoin.com.br/entrar/ com esse e-mail e recebe o link de acesso."}));
      box.appendChild(conversas);
      box.appendChild(el("h2", {class:"disp", text:"Liberar acesso"}));
      box.appendChild(formulario());
      box.appendChild(lista);
      carregarConversas();
      carregar();
    });
  }).catch(function(){ EB.aviso(box, "Não foi possível abrir agora. Tente de novo em instantes.", "erro"); });
})();
