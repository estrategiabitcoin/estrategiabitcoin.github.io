/* EB Pro · /membros/imposto/: imposto de renda sobre criptoativos, pessoa física residente no Brasil.
   Regras usadas (conferidas em 14/12/2026; a MP 1.303/2025, que mudava tudo, perdeu a validade):
   - Corretora no Brasil: ganho de capital (Lei 8.981/1995 e Lei 13.259/2016). Isento se o total vendido no mês,
     somando todos os criptoativos, for até R$ 35 mil. Acima disso, o ganho do mês paga 15% até R$ 5 milhões,
     17,5% de 5 a 10 milhões, 20% de 10 a 30 milhões e 22,5% acima. DARF código 4600 até o último dia útil do mês seguinte.
     Prejuízo não compensa ganho de outro mês.
   - Corretora no exterior: aplicação financeira no exterior (Lei 14.754/2023, IN RFB 2.180/2024). 15% sobre o resultado
     do ano, sem isenção, na declaração anual; perda compensa ganho do mesmo ano e o que sobrar passa para os anos seguintes.
   - Carteira própria: a Receita ainda não definiu (art. 3º, § 3º da Lei 14.754). O usuário escolhe o tratamento.
   Custo pelo preço médio em reais, por ativo. As operações ficam só neste navegador (localStorage); nada vai para o servidor. */
(function(){
  "use strict";
  var EB = window.EB, el = EB.el;
  var box = document.getElementById("imposto-box");
  if(!box) return;

  var CHAVE = "eb-imposto-ops", ISENCAO = 35000;
  var FAIXAS = [[5e6, .15], [1e7, .175], [3e7, .20], [Infinity, .225]];
  var MES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  var CUST = {br:"Corretora no Brasil", ext:"Corretora no exterior", cp:"Carteira própria"};

  function br(v, d){ return Number(v).toLocaleString("pt-BR", {minimumFractionDigits:d == null ? 2 : d, maximumFractionDigits:d == null ? 2 : d}); }
  function reais(v){ return (v < 0 ? "−" : "") + "R$ " + br(Math.abs(v)); }
  function qtd(v){ return Number(v).toLocaleString("pt-BR", {maximumFractionDigits:8}); }
  function num(t){ if(typeof t === "number") return t; t = String(t || "").trim().replace(/\s|R\$/g, ""); if(/,\d+$/.test(t) || /\.\d{3}(,|$)/.test(t)) t = t.replace(/\./g, "").replace(",", "."); return parseFloat(t); }
  function dataISO(t){ t = String(t || "").trim(); var m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if(m) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; }
  function dm(iso){ return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4); }
  function impostoGanho(g){ var imp = 0, base = 0; FAIXAS.forEach(function(f){ if(g > base){ imp += (Math.min(g, f[0]) - base) * f[1]; } base = f[0]; }); return imp; }
  function ultimoDiaUtil(ano, mes){ var d = new Date(Date.UTC(ano, mes + 1, 0)); while(d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }

  function ler(){ try{ return JSON.parse(localStorage.getItem(CHAVE) || "[]"); }catch(e){ return []; } }
  function gravar(ops){ try{ localStorage.setItem(CHAVE, JSON.stringify(ops)); return true; }catch(e){ return false; } }

  /* Calcula tudo a partir das operações (em ordem de data). cpComo: "br" ou "ext". */
  function calcular(ops, cpComo, perdaAnterior){
    var pos = {}, meses = {}, anosExt = {}, erros = [], fim = {};
    ops.slice().sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t === "compra" ? -1 : 1); }).forEach(function(o, i){
      var p = pos[o.a] = pos[o.a] || {q:0, custo:0};
      var regime = o.c === "cp" ? cpComo : o.c;
      if(o.t === "compra"){ p.q += o.q; p.custo += o.v; }
      else {
        if(o.q > p.q + 1e-12){ erros.push("Venda de " + qtd(o.q) + " " + o.a + " em " + dm(o.d) + " maior que o saldo (" + qtd(p.q) + "). Falta registrar alguma compra?"); }
        var medio = p.q > 0 ? p.custo / p.q : 0, custoVenda = medio * Math.min(o.q, p.q), ganho = o.v - custoVenda;
        p.q = Math.max(0, p.q - o.q); p.custo = Math.max(0, p.custo - custoVenda);
        if(regime === "br"){ var k = o.d.slice(0, 7), m = meses[k] = meses[k] || {k:k, vendas:0, ganho:0, ops:0}; m.vendas += o.v; m.ganho += ganho; m.ops++; }
        else { var a = o.d.slice(0, 4), x = anosExt[a] = anosExt[a] || {a:a, ganhos:0, perdas:0, vendas:0}; x.vendas += o.v; if(ganho >= 0) x.ganhos += ganho; else x.perdas += -ganho; }
      }
      fim[o.d.slice(0, 4)] = JSON.parse(JSON.stringify(pos));
    });
    var M = Object.keys(meses).sort().map(function(k){ var m = meses[k], isento = m.vendas <= ISENCAO;
      var imp = !isento && m.ganho > 0 ? impostoGanho(m.ganho) : 0, an = +k.slice(0, 4), me = +k.slice(5, 7) - 1;
      m.isento = isento; m.imposto = imp; m.venc = ultimoDiaUtil(me === 11 ? an + 1 : an, (me + 1) % 12); return m; });
    var carregada = Math.max(0, perdaAnterior || 0);
    var A = Object.keys(anosExt).sort().map(function(a){ var x = anosExt[a], liq = x.ganhos - x.perdas - carregada;
      x.usada = Math.min(carregada, Math.max(0, x.ganhos - x.perdas)); x.base = Math.max(0, liq); x.imposto = x.base * .15; carregada = Math.max(0, -liq); x.sobra = carregada; return x; });
    return {meses:M, anos:A, erros:erros, fim:fim, pos:pos};
  }

  function montar(){
    var ops = ler(), cpComo = "ext", perdaAnt = 0;
    box.appendChild(el("p", {class:"rotulo", text:"EB Pro · imposto sobre bitcoin"}));
    box.appendChild(el("h1", {class:"disp", text:"Quanto de imposto, e o que vai na declaração"}));
    box.appendChild(el("p", {class:"suave", style:"max-width:76ch", text:"Registre as compras e vendas com o valor em reais. A conta separa o que foi vendido em corretora no Brasil (mês a mês, com a isenção de R$ 35 mil) do que foi vendido no exterior (no ano, 15%), calcula o preço médio e monta o que vai na declaração. As operações ficam salvas só neste navegador: nada é enviado ao EB."}));
    box.appendChild(el("div", {class:"aviso-box", style:"margin:14px 0;max-width:80ch"}, ["Regras de 14/12/2026: a MP 1.303/2025, que acabava com a isenção e criava alíquota única, perdeu a validade. ", el("b", {text:"Confira sempre com o seu contador antes de pagar ou declarar."}), " Isto é uma ferramenta de conta, não consultoria tributária."]));

    // formulário de uma operação
    var fD = el("input", {type:"date", id:"o-d"}), fT = el("select", {id:"o-t"}, [el("option", {value:"compra", text:"Compra"}), el("option", {value:"venda", text:"Venda"})]);
    var fA = el("input", {type:"text", id:"o-a", value:"BTC", maxlength:"12"}), fQ = el("input", {type:"text", id:"o-q", inputmode:"decimal", placeholder:"0,05"});
    var fV = el("input", {type:"text", id:"o-v", inputmode:"decimal", placeholder:"15.000,00"}), fC = el("select", {id:"o-c"}, Object.keys(CUST).map(function(k){ return el("option", {value:k, text:CUST[k]}); }));
    var bAdd = el("button", {type:"submit", class:"btn", text:"Adicionar"}), msg = el("p", {class:"pequeno", role:"status", style:"grid-column:1/-1;margin:0"});
    var form = el("form", {class:"fp-form nao-imprimir"}, [
      el("div", {}, [el("label", {for:"o-d", text:"Data"}), fD]), el("div", {}, [el("label", {for:"o-t", text:"Operação"}), fT]),
      el("div", {}, [el("label", {for:"o-a", text:"Ativo"}), fA]), el("div", {}, [el("label", {for:"o-q", text:"Quantidade"}), fQ]),
      el("div", {}, [el("label", {for:"o-v", text:"Valor total em R$ (com taxas)"}), fV]), el("div", {}, [el("label", {for:"o-c", text:"Onde"}), fC]),
      el("div", {style:"align-self:end"}, [bAdd]), msg]);
    form.addEventListener("submit", function(e){ e.preventDefault();
      var o = {d:fD.value, t:fT.value, a:(fA.value || "BTC").trim().toUpperCase(), q:num(fQ.value), v:num(fV.value), c:fC.value};
      if(!o.d || !(o.q > 0) || !(o.v > 0)){ msg.textContent = "Preencha a data, a quantidade e o valor em reais."; return; }
      ops.push(o); gravar(ops); fQ.value = ""; fV.value = ""; msg.textContent = "Operação adicionada."; tudo(); });
    box.appendChild(el("h2", {class:"fp-h2 nao-imprimir", text:"1. Suas operações"})); box.appendChild(form);

    // importar
    var ta = el("textarea", {rows:"4", style:"width:100%;font:inherit;font-size:.85rem;background:var(--fundo);color:var(--texto);border:1px solid var(--linha);border-radius:8px;padding:10px", placeholder:"data;operação;ativo;quantidade;valor em R$;onde\n15/03/2024;compra;BTC;0,1;32.000,00;brasil\n20/11/2024;venda;BTC;0,05;28.500,00;exterior"});
    var bImp = el("button", {type:"button", class:"btn btn-contorno", text:"Importar estas linhas"}), msgImp = el("span", {class:"pequeno suave", style:"margin-left:10px"});
    bImp.addEventListener("click", function(){
      var n = 0, ruins = 0;
      ta.value.split(/\r?\n/).forEach(function(l){ l = l.trim(); if(!l) return; var c = l.split(/[;\t]/); if(c.length < 5){ ruins++; return; }
        var d = dataISO(c[0]), t = /^v/i.test(c[1]) ? "venda" : /^c/i.test(c[1]) ? "compra" : null, onde = (c[5] || "brasil").toLowerCase();
        var o = {d:d, t:t, a:(c[2] || "BTC").trim().toUpperCase(), q:num(c[3]), v:num(c[4]), c:/ext|fora/.test(onde) ? "ext" : /cart|pr[oó]pria|cold/.test(onde) ? "cp" : "br"};
        if(!o.d || !o.t || !(o.q > 0) || !(o.v > 0)){ ruins++; return; } ops.push(o); n++; });
      gravar(ops); msgImp.textContent = n + " operações importadas" + (ruins ? ", " + ruins + " linhas não entendidas (cabeçalho conta)." : "."); ta.value = ""; tudo(); });
    box.appendChild(el("details", {class:"nao-imprimir", style:"margin:-6px 0 14px"}, [el("summary", {class:"pequeno", style:"cursor:pointer", text:"Colar várias operações de uma vez (planilha ou extrato)"}),
      el("p", {class:"pequeno suave", text:"Uma operação por linha, separada por ponto e vírgula ou tabulação: data; compra ou venda; ativo; quantidade; valor total em R$; onde (brasil, exterior ou carteira)."}), ta, el("div", {style:"margin-top:8px"}, [bImp, msgImp])]));

    var tabOps = el("table", {}); box.appendChild(el("div", {class:"tab-wrap nao-imprimir"}, [tabOps]));

    // opções
    var fCp = el("select", {id:"o-cp"}, [el("option", {value:"ext", text:"Como no exterior (Lei 14.754, 15% no ano)"}), el("option", {value:"br", text:"Como no Brasil (ganho de capital no mês)"})]);
    var fPerda = el("input", {type:"text", id:"o-perda", inputmode:"decimal", value:"0"});
    var fAno = el("select", {id:"o-ano"});
    box.appendChild(el("form", {class:"fp-form nao-imprimir", onsubmit:function(e){ e.preventDefault(); }}, [
      el("div", {}, [el("label", {for:"o-cp", text:"Venda saindo de carteira própria"}), fCp]),
      el("div", {}, [el("label", {for:"o-perda", text:"Prejuízo no exterior de anos antes das operações registradas (R$)"}), fPerda]),
      el("div", {}, [el("label", {for:"o-ano", text:"Ano do relatório"}), fAno])]));
    [fCp, fPerda, fAno].forEach(function(f){ f.addEventListener("change", tudo); });

    var avisos = el("div"), kpis = el("div", {class:"fp-kpis"}), tabMes = el("table", {}), tabAno = el("table", {}), tabBens = el("table", {});
    box.appendChild(el("h2", {class:"fp-h2", id:"t-rel", text:"2. Relatório"})); box.appendChild(avisos); box.appendChild(kpis);
    box.appendChild(el("h2", {class:"fp-h2", text:"Vendas em corretora no Brasil, mês a mês"}));
    box.appendChild(el("p", {class:"suave pequeno", text:"Isento quando o total vendido no mês, somando todos os criptoativos, fica em até R$ 35 mil. Acima disso, o ganho do mês paga 15% (até R$ 5 milhões de ganho), 17,5%, 20% ou 22,5% nas faixas seguintes. O DARF (código 4600) vence no último dia útil do mês seguinte; confira feriados. Prejuízo não abate ganho de outro mês."}));
    box.appendChild(el("div", {class:"tab-wrap"}, [tabMes]));
    box.appendChild(el("h2", {class:"fp-h2", text:"Vendas no exterior, no ano"}));
    box.appendChild(el("p", {class:"suave pequeno", text:"Aplicação financeira no exterior (Lei 14.754/2023): 15% sobre o resultado do ano, sem isenção, pago junto com a declaração anual. Perda abate ganho do mesmo ano, inclusive de outras aplicações no exterior que você tenha (some por fora), e o que sobrar passa para os anos seguintes."}));
    box.appendChild(el("div", {class:"tab-wrap"}, [tabAno]));
    box.appendChild(el("h2", {class:"fp-h2", text:"Bens e Direitos: o que declarar em 31/12"}));
    box.appendChild(el("p", {class:"suave pequeno", text:"Grupo 08 (Criptoativos), código 01 para bitcoin. O valor declarado é o custo de aquisição (preço médio × quantidade), não o valor de mercado."}));
    box.appendChild(el("div", {class:"tab-wrap"}, [tabBens]));
    var bPrint = el("button", {type:"button", class:"btn btn-contorno nao-imprimir", style:"margin-top:16px", text:"Imprimir ou salvar em PDF"});
    bPrint.addEventListener("click", function(){ window.print(); }); box.appendChild(bPrint);
    box.appendChild(el("p", {class:"fp-nota", text:"Valores em reais informados por você, com as taxas somadas na compra e descontadas na venda. Permuta entre criptoativos conta como venda: registre a venda do que saiu e a compra do que entrou, pelo valor em reais do dia. Rendimentos de staking e empréstimo de cripto não entram nesta conta. Ferramenta de cálculo do EB Pro; não substitui o contador nem a orientação da Receita Federal."}));

    function tabelaOps(){
      tabOps.innerHTML = "";
      if(!ops.length){ tabOps.appendChild(el("tbody", {}, [el("tr", {}, [el("td", {class:"suave", text:"Nenhuma operação ainda. Adicione acima ou cole do seu extrato."})])])); return; }
      tabOps.appendChild(el("thead", {}, [el("tr", {}, ["Data", "Operação", "Ativo", "Quantidade", "Valor (R$)", "Onde", ""].map(function(t){ return el("th", {text:t}); }))]));
      var ord = ops.map(function(o, i){ return {o:o, i:i}; }).sort(function(a, b){ return a.o.d < b.o.d ? 1 : a.o.d > b.o.d ? -1 : 0; });
      tabOps.appendChild(el("tbody", {}, ord.map(function(x){ var o = x.o, bx = el("button", {type:"button", class:"mini", title:"Apagar", "aria-label":"Apagar esta operação", text:"✕"});
        bx.addEventListener("click", function(){ ops.splice(x.i, 1); gravar(ops); tudo(); });
        return el("tr", {}, [el("td", {text:dm(o.d)}), el("td", {text:o.t === "compra" ? "Compra" : "Venda"}), el("td", {text:o.a}), el("td", {class:"num", text:qtd(o.q)}), el("td", {class:"num", text:reais(o.v)}), el("td", {text:CUST[o.c]}), el("td", {}, [bx])]); })));
    }
    function tudo(){
      cpComo = fCp.value; perdaAnt = num(fPerda.value) || 0;
      tabelaOps();
      var R = calcular(ops, cpComo, perdaAnt);
      var anos = {}; ops.forEach(function(o){ anos[o.d.slice(0, 4)] = 1; }); var lista = Object.keys(anos).sort().reverse();
      var antes = fAno.value; fAno.innerHTML = ""; lista.forEach(function(a){ fAno.appendChild(el("option", {value:a, text:a})); });
      var ano = lista.indexOf(antes) >= 0 ? antes : lista[0]; if(ano) fAno.value = ano;
      avisos.innerHTML = ""; R.erros.forEach(function(t){ avisos.appendChild(el("div", {class:"aviso-box erro", style:"margin:8px 0", text:t})); });
      var Mano = R.meses.filter(function(m){ return m.k.slice(0, 4) === ano; }), Aano = R.anos.filter(function(x){ return x.a === ano; })[0];
      var impBr = Mano.reduce(function(s, m){ return s + m.imposto; }, 0), impExt = Aano ? Aano.imposto : 0;
      kpis.innerHTML = "";
      [["Ano", ano || "sem ano", ops.length + " operações registradas"], ["DARFs do ano (Brasil)", reais(impBr), (function(n){ return n + (n === 1 ? " mês" : " meses") + " com imposto"; })(Mano.filter(function(m){ return m.imposto > 0; }).length)],
       ["Na declaração (exterior)", reais(impExt), Aano ? "15% sobre " + reais(Aano.base) : "sem vendas no exterior"], ["Meses isentos", String(Mano.filter(function(m){ return m.isento; }).length), "vendas até R$ 35 mil no mês"]].forEach(function(k){
        kpis.appendChild(el("div", {}, [el("p", {class:"rotulo", text:k[0]}), el("div", {class:"v", text:k[1]}), el("p", {class:"d", text:k[2]})])); });
      tabMes.innerHTML = "";
      tabMes.appendChild(el("thead", {}, [el("tr", {}, ["Mês", "Total vendido", "Ganho", "Situação", "Imposto (DARF 4600)", "Vencimento"].map(function(t){ return el("th", {text:t}); }))]));
      tabMes.appendChild(el("tbody", {}, Mano.length ? Mano.map(function(m){ var mm = +m.k.slice(5) - 1;
        return el("tr", {}, [el("td", {text:MES[mm] + " de " + m.k.slice(0, 4)}), el("td", {class:"num", text:reais(m.vendas)}), el("td", {class:"num " + (m.ganho >= 0 ? "pos" : "neg"), text:reais(m.ganho)}),
          el("td", {text:m.isento ? "Isento (até R$ 35 mil)" : m.ganho > 0 ? "Tributável" : "Prejuízo, sem imposto"}), el("td", {class:"num", text:m.imposto ? reais(m.imposto) : "não há"}), el("td", {text:m.imposto ? dm(m.venc) : "não há"})]); })
        : [el("tr", {}, [el("td", {class:"suave", text:"Sem vendas em corretora no Brasil neste ano."})])]));
      tabAno.innerHTML = "";
      tabAno.appendChild(el("thead", {}, [el("tr", {}, ["Ano", "Total vendido", "Ganhos", "Perdas", "Prejuízo de anos anteriores usado", "Base", "Imposto (15%)", "Prejuízo que passa adiante"].map(function(t){ return el("th", {text:t}); }))]));
      tabAno.appendChild(el("tbody", {}, R.anos.length ? R.anos.slice().reverse().map(function(x){
        return el("tr", {class:x.a === ano ? "atual" : ""}, [el("td", {text:x.a}), el("td", {class:"num", text:reais(x.vendas)}), el("td", {class:"num pos", text:reais(x.ganhos)}), el("td", {class:"num neg", text:reais(x.perdas)}),
          el("td", {class:"num", text:reais(x.usada)}), el("td", {class:"num", text:reais(x.base)}), el("td", {class:"num", text:reais(x.imposto)}), el("td", {class:"num", text:reais(x.sobra)})]); })
        : [el("tr", {}, [el("td", {class:"suave", text:"Sem vendas no exterior."})])]));
      tabBens.innerHTML = "";
      var P = ano && R.fim[ano] ? R.fim[ano] : (function(){ var ult = null; Object.keys(R.fim).sort().forEach(function(a){ if(a <= ano) ult = R.fim[a]; }); return ult || {}; })();
      tabBens.appendChild(el("thead", {}, [el("tr", {}, ["Ativo", "Quantidade em 31/12/" + (ano || ""), "Preço médio", "Valor a declarar (custo)", "Texto sugerido para a discriminação"].map(function(t){ return el("th", {text:t}); }))]));
      var ativos = Object.keys(P).filter(function(a){ return P[a].q > 1e-12; });
      tabBens.appendChild(el("tbody", {}, ativos.length ? ativos.map(function(a){ var p = P[a], medio = p.custo / p.q;
        return el("tr", {}, [el("td", {text:a}), el("td", {class:"num", text:qtd(p.q)}), el("td", {class:"num", text:reais(medio)}), el("td", {class:"num", text:reais(p.custo)}),
          el("td", {style:"white-space:normal;min-width:260px", text:qtd(p.q) + " " + a + " adquiridos ao custo médio de " + reais(medio) + " por unidade. Custódia: [corretora ou carteira própria]."})]); })
        : [el("tr", {}, [el("td", {class:"suave", text:"Sem saldo no fim do ano."})])]));
    }
    tudo();
  }

  window.EBTrava(box, "Imposto sobre bitcoin", "essencial").then(montar);
})();
