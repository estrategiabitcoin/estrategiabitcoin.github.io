"""Variações da regra da Escala de Richter (19/12/2026, pedidas depois do primeiro teste) · mesmo motor e mesmo filtro.
1) só segura o aporte na euforia; 2) usa a sobra em parcelas quando o MVRV fica abaixo de um limite;
3) conta em reais com o caixa rendendo CDI (aplicada à regra original, ao Swing e às duas variações)."""
import json, warnings, logging; warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)
import numpy as np, pandas as pd
import laboratorio as L
from laboratorio import br

B = L.CFG["aporte"]; mv, o, c = L.mv, L.o, L.c
BRL = json.load(open("/home/claude/lab/brl.json"))
PTAX = pd.Series(BRL["ptax"]); PTAX.index = pd.to_datetime(PTAX.index); PTAX = PTAX.sort_index()
CDI = BRL["cdi"]
def fx(d): return float(PTAX[PTAX.index <= d].iloc[-1])

def acumular(regra, de, ate, moeda="usd", juros=False, custo=L.CFG["custo"]):
    res = 0.0; btc = 0.0; ant = None
    for d in L.MESES:
        if d < pd.Timestamp(de) or d > pd.Timestamp(ate): continue
        if juros and ant is not None: res *= 1 + CDI.get(ant.strftime("%Y-%m"), 0) / 100
        res += B; ant = d
        ontem = L.df.index[L.df.index.get_loc(d) - 1]
        compra, venda = regra(ontem, res, btc); compra = min(compra, res)
        p = o[d] * (fx(d) if moeda == "brl" else 1)
        if venda > 0: res += venda * p * (1 - custo); btc -= venda
        if compra > 0: btc += compra * (1 - custo) / p; res -= compra
    fim = min(pd.Timestamp(ate), L.df.index[-1])
    return btc * c[fim] * (fx(fim) if moeda == "brl" else 1) + res

def razao(regra, de, ate, **k): return acumular(regra, de, ate, **k) / acumular(L.r_dca, de, ate, **k)

BASE = (2, 1, .5, 0)
def r_euforia(mult): return lambda d, res, btc: (mult[L.faixa(mv[d])] * B, 0)
def r_reserva(p):
    lim, meses = p
    def f(d, res, btc):
        x = mv[d]; compra = BASE[L.faixa(x)] * B
        if x < lim: compra += max(0.0, res - compra) / meses
        return compra, 0
    return f

V1 = dict(id="richter-euforia", nome="Escala de Richter: segura só na euforia", origem="Variação de 19/12 (criada depois do primeiro teste)",
          ficha=dict(entrada="todo mês: 2× o aporte com MVRV < 1, 1× de 1 a 3", saida="não vende", stop="não tem", tamanho="na euforia (MVRV ≥ 3) não compra e guarda o aporte", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
          grade=[(2, 1, 1, 0), (1.5, 1, 1, 0), (2, 1, 1, .5)], f=r_euforia, rot=lambda p: "multiplicadores " + "/".join(f"{x:g}".replace(".", ",") for x in p))
V2 = dict(id="richter-reserva", nome="Escala de Richter: usa a sobra abaixo de um limite", origem="Variação de 19/12 (criada depois do primeiro teste)",
          ficha=dict(entrada="aporte pela faixa do MVRV (2/1/0,5/0) e, com o MVRV abaixo do limite, mais uma parcela da sobra guardada", saida="não vende", stop="não tem", tamanho="mesmo dinheiro do DCA simples", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
          grade=[(1.25, 12), (1.5, 12), (2.0, 12), (1.5, 6)], f=r_reserva, rot=lambda p: f"limite MVRV {br(p[0])}, sobra em {p[1]} parcelas")
ORIG = [E for E in L.ACUM if E["id"] in ("richter", "swing")]

def avaliar(E, moeda="usd", juros=False):
    k = dict(moeda=moeda, juros=juros)
    res = sorted([(p, razao(E["f"](p), *L.JAN["montagem"], **k), razao(E["f"](p), *L.JAN["validacao"], **k)) for p in E["grade"]], key=lambda x: -x[1])
    esc, med = res[0], res[len(res) // 2]; rg = E["f"](esc[0])
    J = L.janelas_4a(L.JAN["validacao"][1]); rz = np.array([razao(rg, a, b, **k) for a, b in J])
    v2 = razao(rg, *L.JAN["validacao"], custo=L.CFG["custo_dobrado"], **k)
    mot = []
    if not esc[1] > 1: mot.append(f"na montagem termina com {br(esc[1])}× o patrimônio do DCA simples")
    if not esc[2] > 1: mot.append(f"na validação termina com {br(esc[2])}× o patrimônio do DCA simples")
    if not (rz > 1).mean() >= L.CFG["acum_min_vitorias"]: mot.append(f"bate o DCA em só {(rz>1).mean()*100:.0f}% das janelas de 4 anos (mínimo 60%)")
    if not rz.min() >= L.CFG["acum_pior"]: mot.append(f"na pior janela de 4 anos fica em {br(rz.min())}× o DCA (mínimo 0,90)")
    if not v2 > 1: mot.append(f"com custo dobrado, fica em {br(v2)}× o DCA na validação")
    if not med[2] > 1: mot.append(f"o ajuste mediano ({E['rot'](med[0])}) fica em {br(med[2])}× o DCA na validação")
    T = razao(rg, *L.JAN["teste"], **k)
    curva = [[str(d.date()), round(razao(rg, L.CFG["inicio"], d, **k), 3)] for d in L.MESES if d > pd.Timestamp(L.CFG["inicio"]) and d.month in (1, 4, 7, 10)]
    sufixo = "" if moeda == "usd" else "-cdi"
    nome = E["nome"] + ("" if moeda == "usd" else " (em reais, caixa no CDI)")
    return dict(id=E["id"] + sufixo, nome=nome, origem=E["origem"], ficha=E["ficha"], ajustes=len(E["grade"]), escolhido=E["rot"](esc[0]), mediano=E["rot"](med[0]),
                montagem=round(esc[1], 3), validacao=round(esc[2], 3), teste=round(T, 3), custo_dobrado=round(v2, 3), mediano_validacao=round(med[2], 3),
                janelas=dict(n=len(J), vitorias=round(float((rz > 1).mean() * 100), 0), mediana=round(float(np.median(rz)), 3), pior=round(float(rz.min()), 3), melhor=round(float(rz.max()), 3)),
                veredito="aprovada" if not mot else "reprovada", motivos=mot, curva=curva, posterior=True, moeda=moeda)

if __name__ == "__main__":
    out = [avaliar(V1), avaliar(V2)] + [avaliar(E, "brl", True) for E in ORIG + [V1, V2]]
    for x in out:
        print(f"{x['veredito'].upper():10} {x['nome']} [{x['escolhido']}] mont {br(x['montagem'],3)} val {br(x['validacao'],3)} teste {br(x['teste'],3)} | janelas: {x['janelas']['vitorias']:.0f}% vitórias, mediana {br(x['janelas']['mediana'],3)}, pior {br(x['janelas']['pior'],3)}")
        for m in x["motivos"]: print("     -", m)
    json.dump(out, open("/home/claude/lab/variacoes.json", "w"), ensure_ascii=False)
