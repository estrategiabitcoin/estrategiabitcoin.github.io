/* EB Pro · trava das ferramentas do Pro (simulador de alocação, imposto, carta).
   Uso: EBTrava(caixa, "Nome da ferramenta").then(function(perfil){ ...monta a ferramenta... });
   EBTrava(caixa, "Nome", "essencial") abre também para o EB Essencial.
   Quem não entrou vai para o login; quem entrou sem o plano vê o convite. */
window.EBTrava = function(box, nome, plano){
  var EB = window.EB, el = EB.el;
  return new Promise(function(ok){
    if(!EB.configurado()){ EB.avisoNaoConfigurado(box); return; }
    EB.sessao().then(function(s){
      if(!s){ EB.irParaLogin(); return; }
      return EB.rpc("meu_perfil").then(function(p){
        if(p && (p.pro || (plano === "essencial" && p.essencial))){ box.innerHTML = ""; ok(p); return; }
        box.innerHTML = "";
        box.appendChild(el("p", {class:"rotulo", text:plano === "essencial" ? "EB Essencial" : "EB Pro"}));
        box.appendChild(el("h1", {class:"disp", text:nome}));
        box.appendChild(el("p", {text:(plano === "essencial" ? "Esta ferramenta abre a partir do EB Essencial." : "Esta ferramenta é do EB Pro.") + " A sua conta ainda não tem acesso."}));
        box.appendChild(el("a", {class:"btn btn-grande", href:EB.raiz + "planos/", text:"Ver os planos"}));
      });
    }).catch(function(e){
      if(e && e.codigo === "login_necessario"){ EB.irParaLogin(); return; }
      box.innerHTML = ""; EB.aviso(box, "Não foi possível conferir o seu acesso agora. Tente recarregar a página.", "erro");
    });
  });
};
