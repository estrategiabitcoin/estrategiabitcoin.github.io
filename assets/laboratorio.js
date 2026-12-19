/* Laboratório de estratégias do EB: lê laboratorio/resultados.json (gerado por scripts/laboratorio/laboratorio.py) e mostra
   cada regra com a ficha, o veredito do filtro de risco, os números por janela e a curva contra a base. Tudo é simulação. */
(function(){
  "use strict";
  var me = document.currentScript, RAIZ = (me && me.getAttribute("data-raiz")) || "../";
  var box = document.getElementById("lab-box");
  function el(t, a, f){ var e = document.createElement(t); if(a) for(var k in a){ if(a[k] == null) continue; if(k === "class") e.className = a[k]; else if(k === "text") e.textContent = a[k]; else if(k === "html") e.innerHTML = a[k]; else e.setAttribute(k, a[k]); }
    (f || []).forEach(function(x){ if(x != null) e.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); return e; }
  function num(v, c){ return v == null || isNaN(v) ? "sem dado" : Number(v).toLocaleString("pt-BR", {minimumFractionDigits:c, maximumFractionDigits:c}); }
  function pct(v){ return v == null ? "sem dado" : (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), 1) + "%"; }
  function dt(s){ var p = String(s).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function vez(v){ return num(v, 3) + "×"; }
  function selo(v){ return el("span", {class:"lab-selo " + (v === "aprovada" ? "ok" : "nao"), text:v === "aprovada" ? "Aprovada" : "Reprovada"}); }
  function linhaJan(nome, m, b){
    return el("tr", {}, [el("td", {text:nome}), el("td", {class:"num", text:m ? num(m.sharpe, 2) : "—"}), el("td", {class:"num suave", text:b ? num(b.sharpe, 2) : "—"}),
      el("td", {class:"num", text:m ? pct(m.cagr) : "—"}), el("td", {class:"num suave", text:b ? pct(b.cagr) : "—"}),
      el("td", {class:"num", text:m ? pct(m.queda) : "—"}), el("td", {class:"num suave", text:b ? pct(b.queda) : "—"}),
      el("td", {class:"num", text:m ? String(m.operacoes) : "—"}), el("td", {class:"num", text:m ? num(m.exposicao, 0) + "%" : "—"})]);
  }
  function tabela(cab, linhas){ return el("div", {class:"tab-wrap lab-tab"}, [el("table", {}, [el("thead", {}, [el("tr", {}, cab.map(function(c){ return el("th", {text:c}); }))]), el("tbody", {}, linhas)])]); }
  function ficha(f){
    return el("dl", {class:"lab-ficha"}, [["Entrada", f.entrada], ["Saída", f.saida], ["Stop", f.stop], ["Tamanho", f.tamanho], ["Regra de parada", f.parada]].reduce(function(a, p){ a.push(el("dt", {text:p[0]})); a.push(el("dd", {text:p[1]})); return a; }, []));
  }
  function grafico(caixa, rows, series, op){
    if(!window.EBG || !rows.length) return;
    setTimeout(function(){ try{ EBG.chart(caixa, rows, Object.assign({series:series, marca:"Estratégia Bitcoin"}, op || {})); }catch(e){ console.error(e); } }, 30);
  }
  function cartaoOper(x, R){
    var B = x.base, det = el("details", {class:"lab-card", id:x.id});
    det.appendChild(el("summary", {}, [el("span", {class:"lab-nome", text:x.nome}), selo(x.veredito), el("span", {class:"lab-sub", text:"Ajuste escolhido na montagem: " + x.escolhido + " · " + x.ajustes + " ajustes testados · origem: " + x.origem})]));
    var corpo = el("div", {class:"lab-corpo"}); det.appendChild(corpo);
    corpo.appendChild(el("h4", {text:"Ficha da regra"})); corpo.appendChild(ficha(x.ficha));
    corpo.appendChild(el("h4", {text:x.veredito === "aprovada" ? "Passou em todas as checagens" : "Por que foi reprovada"}));
    corpo.appendChild(x.motivos.length ? el("ul", {class:"lab-motivos"}, x.motivos.map(function(m){ return el("li", {text:m}); })) : el("p", {class:"suave", text:"Nenhuma checagem falhou."}));
    corpo.appendChild(el("h4", {text:"Números por janela (regra × comprar e segurar)"}));
    corpo.appendChild(tabela(["Janela", "Sharpe", "Segurar", "Retorno ao ano", "Segurar", "Queda máxima", "Segurar", "Operações", "Tempo comprado"],
      [linhaJan("Montagem", x.montagem, B.montagem), linhaJan("Validação", x.validacao, B.validacao), linhaJan("Teste (aberto depois do veredito)", x.teste, B.teste)]));
    corpo.appendChild(el("h4", {text:"Robustez na validação"}));
    corpo.appendChild(el("ul", {class:"lab-rob"}, [
      el("li", {text:"Com custo dobrado (" + num(R.regras.custo_dobrado_pct, 1) + "% por operação): Sharpe " + num(x.custo_dobrado.sharpe, 2)}),
      el("li", {text:"Com o sinal atrasado em 1 dia: Sharpe " + num(x.atraso.sharpe, 2)}),
      el("li", {text:"Com o ajuste mediano da grade (" + x.mediano + "): Sharpe " + num(x.mediano_validacao.sharpe, 2)}),
      el("li", {text:"Walk-forward desde 2018 (ajuste refeito todo ano só com os 3 anos anteriores): Sharpe " + num(x.walk_forward.regra.sharpe, 2) + " contra " + num(x.walk_forward.segurar.sharpe, 2) + " de segurar; queda máxima " + pct(x.walk_forward.regra.queda) + " contra " + pct(x.walk_forward.segurar.queda)})]));
    corpo.appendChild(el("h4", {text:"Patrimônio desde 2015 (base 100, escala log)"}));
    var g = el("div", {class:"lab-graf"}); corpo.appendChild(g);
    var base = {}; R.base_curva.forEach(function(p){ base[p[0]] = p[1]; });
    var rows = x.curva.map(function(p){ return {d:p[0], a:p[1], b:base[p[0]]}; });
    det.addEventListener("toggle", function(){ if(det.open && !g._feito){ g._feito = true; grafico(g, rows, [{k:"a", n:x.nome, c:"#fddd10"}, {k:"b", n:"Comprar e segurar", c:"#a1a3ab", w:1.2}], {log:true, fy:function(v){ return num(v, 0); }}); } });
    return det;
  }
  function cartaoAcum(x){
    var det = el("details", {class:"lab-card", id:x.id});
    det.appendChild(el("summary", {}, [el("span", {class:"lab-nome", text:x.nome}), selo(x.veredito), el("span", {class:"lab-sub", text:"Ajuste escolhido na montagem: " + x.escolhido + " · " + x.ajustes + " ajustes testados · origem: " + x.origem})]));
    var corpo = el("div", {class:"lab-corpo"}); det.appendChild(corpo);
    corpo.appendChild(el("h4", {text:"Ficha da regra"})); corpo.appendChild(ficha(x.ficha));
    corpo.appendChild(el("h4", {text:x.veredito === "aprovada" ? "Passou em todas as checagens" : "Por que foi reprovada"}));
    corpo.appendChild(x.motivos.length ? el("ul", {class:"lab-motivos"}, x.motivos.map(function(m){ return el("li", {text:m}); })) : el("p", {class:"suave", text:"Nenhuma checagem falhou."}));
    corpo.appendChild(el("h4", {text:"Patrimônio final dividido pelo do DCA simples, com o mesmo dinheiro"}));
    corpo.appendChild(tabela(["Janela", "Regra ÷ DCA"], [
      el("tr", {}, [el("td", {text:"Montagem"}), el("td", {class:"num", text:vez(x.montagem)})]),
      el("tr", {}, [el("td", {text:"Validação"}), el("td", {class:"num", text:vez(x.validacao)})]),
      el("tr", {}, [el("td", {text:"Validação com custo dobrado"}), el("td", {class:"num", text:vez(x.custo_dobrado)})]),
      el("tr", {}, [el("td", {text:"Validação com o ajuste mediano (" + x.mediano + ")"}), el("td", {class:"num", text:vez(x.mediano_validacao)})]),
      el("tr", {}, [el("td", {text:"Teste (aberto depois do veredito)"}), el("td", {class:"num", text:vez(x.teste)})])]));
    var J = x.janelas;
    corpo.appendChild(el("p", {class:"lab-p", text:"Em " + J.n + " janelas de 4 anos (uma começando a cada mês, todas terminando antes do teste), a regra bateu o DCA em " + num(J.vitorias, 0) + "% delas. Mediana " + vez(J.mediana) + ", pior " + vez(J.pior) + ", melhor " + vez(J.melhor) + "."}));
    corpo.appendChild(el("h4", {text:"Regra ÷ DCA, começando em janeiro de 2015"}));
    var g = el("div", {class:"lab-graf"}); corpo.appendChild(g);
    var rows = x.curva.map(function(p){ return {d:p[0], a:p[1]}; });
    det.addEventListener("toggle", function(){ if(det.open && !g._feito){ g._feito = true; grafico(g, rows, [{k:"a", n:"Regra ÷ DCA", c:"#fddd10"}], {hl:[{v:1, t:"empate", c:"#737373"}], fy:function(v){ return num(v, 2) + "×"; }}); } });
    return det;
  }
  function montar(R){
    box.innerHTML = "";
    var J = R.regras.janelas;
    box.appendChild(el("div", {class:"pl-cab pn-topo"}, [
      el("p", {class:"pl-trilha", text:"Ferramentas · Laboratório"}),
      el("h1", {class:"pl-h1", text:"Laboratório de estratégias"}),
      el("p", {class:"pl-desc", text:"Regras conhecidas de análise técnica, de tendência, de regime e as nossas regras de aporte, todas passando pelo mesmo teste rígido. A maioria reprova, e aqui você vê o motivo de cada reprovação."}),
      el("p", {class:"pl-meta"}, ["Testado em " + dt(R.feito_em) + " · Dados: ", el("a", {href:"https://bitview.space/", target:"_blank", rel:"noopener", text:"Bitview (bitview.space)"}), ", ", el("a", {href:"https://creativecommons.org/licenses/by/4.0/deed.pt-br", target:"_blank", rel:"noopener", text:"CC BY 4.0"}), " · Gráficos: TradingView"])]));
    box.appendChild(el("div", {class:"lab-aviso"}, [el("b", {text:"Simulação com dados passados. "}), "Não é recomendação de investimento nem sinal de compra e venda. Caixa parado não rende juros na conta e o imposto sobre as vendas não entra."]));

    var ops = R.operacao, acs = R.acumulacao, aprov = ops.concat(acs).filter(function(x){ return x.veredito === "aprovada"; });
    var resumo = el("section", {class:"lab-sec"}, [el("h2", {text:"O resultado"}),
      el("p", {class:"lab-p", text:aprov.length ? aprov.length + " de " + (ops.length + acs.length) + " regras passaram no filtro de risco." : "Nenhuma das " + (ops.length + acs.length) + " regras passou no filtro de risco. Esse é um resultado válido: um teste que aprova tudo não serve para nada."})]);
    resumo.appendChild(el("h3", {text:"Regras de compra e venda, contra comprar e segurar"}));
    resumo.appendChild(tabela(["Regra", "Ajuste", "Sharpe na validação", "Segurar", "Queda máx. na validação", "Segurar", "Veredito"], ops.map(function(x){
      return el("tr", {}, [el("td", {}, [el("a", {href:"#" + x.id, text:x.nome})]), el("td", {class:"suave", text:x.escolhido}), el("td", {class:"num", text:num(x.validacao.sharpe, 2)}), el("td", {class:"num suave", text:num(x.base.validacao.sharpe, 2)}),
        el("td", {class:"num", text:pct(x.validacao.queda)}), el("td", {class:"num suave", text:pct(x.base.validacao.queda)}), el("td", {}, [selo(x.veredito)])]); })));
    resumo.appendChild(el("h3", {text:"Regras de aporte mensal, contra o DCA simples com o mesmo dinheiro"}));
    resumo.appendChild(tabela(["Regra", "Ajuste", "Montagem", "Validação", "Janelas de 4 anos que bateram o DCA", "Veredito"], acs.map(function(x){
      return el("tr", {}, [el("td", {}, [el("a", {href:"#" + x.id, text:x.nome})]), el("td", {class:"suave", text:x.escolhido}), el("td", {class:"num", text:vez(x.montagem)}), el("td", {class:"num", text:vez(x.validacao)}),
        el("td", {class:"num", text:num(x.janelas.vitorias, 0) + "%"}), el("td", {}, [selo(x.veredito)])]); })));
    box.appendChild(resumo);

    var met = el("section", {class:"lab-sec"}, [el("h2", {text:"Como testamos"}),
      el("ul", {class:"lab-regras"}, [
        el("li", {text:"Sem olhar o futuro: o sinal sai no fechamento do dia e a operação acontece na abertura do dia seguinte."}),
        el("li", {text:"Custo de " + num(R.regras.custo_pct, 1) + "% em toda compra e venda desde o primeiro teste, e o teste de novo com o custo dobrado."}),
        el("li", {text:"Dados separados por data, nunca sorteados: montagem de " + dt(J.montagem[0]) + " a " + dt(J.montagem[1]) + " (60%), validação de " + dt(J.validacao[0]) + " a " + dt(J.validacao[1]) + " (20%) e teste de " + dt(J.teste[0]) + " a " + dt(J.teste[1]) + " (20%). O teste ficou guardado e só foi aberto depois do veredito."}),
        el("li", {text:"Cada regra tem uma grade de ajustes. O melhor ajuste é escolhido só na montagem, e mostramos também o ajuste mediano: se só o melhor funciona, a regra é frágil."}),
        el("li", {text:"Walk-forward: de 2018 em diante, o ajuste é refeito todo ano com os 3 anos anteriores e usado no ano seguinte."}),
        el("li", {text:"O modelo de regime foi ajustado só com dados até 2020, e no walk-forward é reajustado a cada ano só com o passado. A variação do modelo (3 regimes no retorno de 4 semanas) foi escolhida entre 6 testadas."})]),
      el("h3", {text:"O filtro de risco"}),
      el("p", {class:"lab-p", text:"Regras de compra e venda passam só se, ao mesmo tempo: o Sharpe (retorno por unidade de risco) supera o de comprar e segurar na montagem e na validação; o retorno ao ano é positivo nas duas; a queda máxima na validação não é pior que a de segurar; há pelo menos " + R.regras.min_operacoes + " operações na validação; e a vantagem continua com o custo dobrado, com o sinal atrasado em 1 dia e com o ajuste mediano."}),
      el("p", {class:"lab-p", text:"Regras de aporte passam só se terminam com mais patrimônio que o DCA simples, com o mesmo dinheiro, na montagem e na validação; batem o DCA em pelo menos 60% das janelas de 4 anos; não ficam abaixo de 0,90× o DCA em nenhuma janela; e mantêm a vantagem com o custo dobrado e com o ajuste mediano."}),
      el("h3", {text:"Testes do próprio motor"}),
      el("ul", {class:"lab-regras"}, R.testes_do_motor.map(function(t){ return el("li", {text:"Passou: " + t + "."}); }))]);
    box.appendChild(met);

    var sec1 = el("section", {class:"lab-sec"}, [el("h2", {text:"Regras de compra e venda"}), el("p", {class:"lab-p suave", text:"Clique em cada regra para ver a ficha, os números e o gráfico."})]);
    ops.forEach(function(x){ sec1.appendChild(cartaoOper(x, R)); }); box.appendChild(sec1);
    var sec2 = el("section", {class:"lab-sec"}, [el("h2", {text:"Regras de aporte mensal"}), el("p", {class:"lab-p suave", text:"Todas aportam o mesmo valor por mês que o DCA simples: o que a regra deixa de comprar num mês fica guardado (sem juros) para os meses em que ela manda comprar mais."})]);
    acs.forEach(function(x){ sec2.appendChild(cartaoAcum(x)); }); box.appendChild(sec2);

    if(R.variacoes && R.variacoes.length){
      var VV = R.variacoes, sec4 = el("section", {class:"lab-sec", id:"variacoes"}, [el("h2", {text:"Variações da Escala de Richter"}),
        el("p", {class:"lab-p", text:"Criadas em " + dt(R.variacoes_feito_em) + ", depois do primeiro teste, para atacar os pontos fracos da regra original: segurar o aporte só na euforia, usar a sobra guardada quando o MVRV cai abaixo de um limite e fazer a conta em reais com o caixa rendendo CDI. Passaram pelo mesmo motor e pelo mesmo filtro, sem afrouxar nada."}),
        el("p", {class:"lab-p suave", text:"Como nasceram depois de vermos os resultados, o teste guardado já não é surpresa para elas. A prova honesta é o que acontecer daqui para frente: elas serão acompanhadas a cada trimestre. " + (R.fonte_brl || "")})]);
      sec4.appendChild(tabela(["Regra", "Conta", "Ajuste", "Montagem", "Validação", "Teste", "Janelas de 4 anos que bateram o DCA", "Pior janela", "Veredito"], VV.map(function(x){
        return el("tr", {}, [el("td", {}, [el("a", {href:"#" + x.id, text:x.nome.replace(" (em reais, caixa no CDI)", "")})]), el("td", {class:"suave", text:x.moeda === "brl" ? "R$, caixa no CDI" : "US$, caixa sem juros"}),
          el("td", {class:"suave", text:x.escolhido}), el("td", {class:"num", text:vez(x.montagem)}), el("td", {class:"num", text:vez(x.validacao)}), el("td", {class:"num", text:vez(x.teste)}),
          el("td", {class:"num", text:num(x.janelas.vitorias, 0) + "%"}), el("td", {class:"num", text:vez(x.janelas.pior)}), el("td", {}, [selo(x.veredito)])]); })));
      VV.forEach(function(x){ sec4.appendChild(cartaoAcum(x)); });
      box.appendChild(sec4);
    }
    var A = R.acerto_escala;
    var sec3 = el("section", {class:"lab-sec", id:"escala"}, [el("h2", {text:"Acerto histórico da Escala de Richter"}),
      el("p", {class:"lab-p", text:"O que aconteceu com o preço 1 ano depois de cada semana, separado pela zona da Escala naquela semana. De " + dt(A.desde) + " a " + dt(A.ate) + ". Os cortes da Escala (MVRV 1 e 3) são os do método, não foram ajustados a estes dados."}),
      tabela(["Zona naquela semana", "Semanas", "Retorno em 1 ano (mediana)", "Semanas com ganho em 1 ano", "Pior", "Melhor"], A.zonas.map(function(z){
        return el("tr", {}, [el("td", {text:z.zona}), el("td", {class:"num", text:String(z.semanas)}), el("td", {class:"num", text:pct(z.mediana)}), el("td", {class:"num", text:num(z.positivo, 0) + "%"}), el("td", {class:"num", text:pct(z.pior)}), el("td", {class:"num", text:pct(z.melhor)})]); })),
      el("p", {class:"lab-p suave", text:"Como regra de aporte com o mesmo dinheiro, a Escala não bateu o DCA simples com folga. A variação que segura o aporte só na euforia quase nunca perdeu do DCA (na pior janela de 4 anos, 0,998×), mas ganhou pouco (mediana de +1,6%), porque a euforia é rara: só 5% dos dias desde 2015, e nenhum no ciclo 2024–25. A Escala funciona melhor como leitura do ciclo, para saber onde estamos, do que como fórmula de aporte."})]);
    box.appendChild(sec3);
    box.appendChild(el("p", {class:"lab-p suave", text:"Refeito a cada trimestre com os dados novos. Quer testar uma regra sua? Use a Calculadora DCA, que agora traz a ficha de desempenho de cada simulação."}));
    if(location.hash){ var alvo = document.getElementById(location.hash.slice(1)); if(alvo && alvo.tagName === "DETAILS"){ alvo.open = true; setTimeout(function(){ alvo.scrollIntoView({block:"start"}); }, 80); } }
  }
  fetch(RAIZ + "laboratorio/resultados.json?h=" + Math.floor(Date.now() / 36e5)).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).then(montar).catch(function(e){
    console.error(e); box.innerHTML = "<p class='suave' style='padding-top:24px'>Não foi possível carregar o Laboratório agora. Tente de novo em instantes.</p>";
  });
})();
