"""Laboratório de estratégias do EB · motor de teste com as regras rígidas.
Regras: sinal no fechamento do dia t, operação na abertura do dia t+1; custo em toda operação; dados separados por data
(60% montagem, 20% validação, 20% teste guardado); o teste só é aberto depois do veredito; filtro de risco com motivos."""
import json, math, warnings, logging
import numpy as np, pandas as pd
from scipy.stats import norm
def br(x, d=2): return f"{x:.{d}f}".replace(".", ",")
from tecnicos import carregar, ema, rsi_wilder, tendencia
warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)

CFG = dict(inicio="2015-01-01", custo=0.002, custo_dobrado=0.004, min_operacoes=4,
           acum_min_vitorias=0.60, acum_pior=0.90, aporte=100.0)

df = carregar()
df = df[df.index <= "2026-12-18"]
o, c, mv = df["o"], df["c"], df["mvrv"]
dias = df.index[df.index >= CFG["inicio"]]
n = len(dias); i_tr, i_va = int(n * .6), int(n * .8)
JAN = {"montagem": (dias[0], dias[i_tr - 1]), "validacao": (dias[i_tr], dias[i_va - 1]), "teste": (dias[i_va], dias[-1])}

# ---------- motor ----------
ret_open = (o.shift(-1) / o - 1)            # retorno de abrir em t até abrir em t+1

def rodar(sinal, custo=CFG["custo"], atraso=0):
    """sinal[t] decidido no fechamento de t → posição da abertura de t+1 à abertura de t+2"""
    s = sinal.reindex(df.index).ffill().fillna(0).clip(0, 1).shift(atraso).fillna(0)
    pos = s.shift(1).fillna(0)               # posição vigente durante o dia (de abrir t a abrir t+1) = decisão de t-1
    r = pos * ret_open - custo * pos.diff().abs().fillna(pos)
    return r.fillna(0), pos

def metricas(r, pos, de, ate):
    r = r[(r.index >= de) & (r.index <= ate)]; p = pos[(pos.index >= de) & (pos.index <= ate)]
    if len(r) < 30: return None
    eq = (1 + r).cumprod(); anos = len(r) / 365
    cagr = eq.iloc[-1] ** (1 / anos) - 1
    sd = r.std(); dn = r[r < 0].std()
    sharpe = r.mean() / sd * math.sqrt(365) if sd > 0 else 0
    sortino = r.mean() / dn * math.sqrt(365) if dn and dn > 0 else 0
    dd = (eq / eq.cummax() - 1).min()
    entradas = int(((p > 0.05) & (p.shift(1).fillna(0) <= 0.05)).sum())
    return dict(cagr=round(cagr * 100, 1), sharpe=round(sharpe, 2), sortino=round(sortino, 2), queda=round(dd * 100, 1),
                operacoes=entradas, exposicao=round(p.mean() * 100, 0), retorno=round((eq.iloc[-1] - 1) * 100, 0))

# ---------- regime (modelo oculto de Markov, 3 estados no retorno de 4 semanas) ----------
from hmmlearn.hmm import GaussianHMM
w = df.resample("W-SUN").agg({"c": "last"}).dropna(); w = w[w.index <= df.index[-1]]
r4 = np.log(w["c"] / w["c"].shift(4)).dropna(); r4 = r4[r4.index >= "2012-01-01"]
def ajustar_hmm(ate, seeds=10):
    X = r4[r4.index <= ate].values.reshape(-1, 1); best = None
    for sd in range(seeds):
        m = GaussianHMM(3, covariance_type="diag", n_iter=300, random_state=sd); m.fit(X)
        ll = m.score(X); best = (ll, m) if best is None or ll > best[0] else best
    return best[1]
def filtrar(m):
    ordem = np.argsort(m.means_[:, 0]); a = None; P = []
    for x in r4.values:
        b = np.array([norm.pdf(x, m.means_[s, 0], math.sqrt(m.covars_[s][0][0])) for s in range(3)])
        a = (m.startprob_ if a is None else a @ m.transmat_) * b; a /= a.sum(); P.append(a[ordem])
    return pd.DataFrame(P, index=r4.index, columns=["queda", "lateral", "alta"]), m, ordem
HMM_ATE = "2020-12-31"
PREG, MREG, OREG = filtrar(ajustar_hmm(HMM_ATE, 15))
def preg_diario(P): return P.reindex(df.index).ffill()

# ---------- estratégias de operação ----------
def st_ema(f, s): return (ema(c, f) > ema(c, s)).astype(float)
def estado(entrar, sair):
    s = np.zeros(len(c)); dentro = False; E, S = entrar.values, sair.values
    for i in range(len(c)):
        if not dentro and E[i]: dentro = True
        elif dentro and S[i]: dentro = False
        s[i] = 1.0 if dentro else 0.0
    return pd.Series(s, index=c.index)
def st_z(wn, e):
    z = (c - c.rolling(wn).mean()) / c.rolling(wn).std(ddof=0)
    return estado((z < e).fillna(False), (z >= 0).fillna(False))
RSI14 = rsi_wilder(c, 14)
def st_rsi(lo, hi): return estado((RSI14 < lo).fillna(False), (RSI14 > hi).fillna(False))
def st_macd(a, b, g):
    m = ema(c, a) - ema(c, b); return (m > ema(m, g)).astype(float)
def st_bb(wn, k):
    mm, dp = c.rolling(wn).mean(), c.rolling(wn).std(ddof=0)
    return estado((c < mm - k * dp).fillna(False), (c > mm + k * dp).fillna(False))
TEND = tendencia(c)
VOL = np.sqrt((c.pct_change().fillna(0) ** 2).ewm(alpha=2 / 37, adjust=False).mean()) * math.sqrt(365)
def st_tend(alvo):
    alvo_s = (TEND / 10 * alvo / VOL).clip(0, 1).fillna(0).values; s = np.zeros(len(c)); atual = 0.0
    for i, x in enumerate(alvo_s):
        if abs(x - atual) > 0.1: atual = x
        s[i] = atual
    return pd.Series(s, index=c.index)
def st_regime(lim, P=None):
    P = preg_diario(PREG if P is None else P); return (P["queda"] < lim).astype(float)

OPER = [
 dict(id="ema", nome="Cruzamento de médias exponenciais", origem="Artigo do X (ludoonchart)",
      ficha=dict(entrada="média rápida cruza para cima da lenta", saida="cruza de volta para baixo", stop="não tem (a saída é o próprio cruzamento)", tamanho="100% em bitcoin ou 100% em caixa", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(10, 50), (20, 50), (20, 100), (50, 100), (50, 200), (10, 200)], f=lambda p: st_ema(*p), rot=lambda p: f"{p[0]}/{p[1]} dias"),
 dict(id="zscore", nome="Reversão à média (z-score)", origem="Artigo do X (ludoonchart)",
      ficha=dict(entrada="preço cai abaixo da média por mais de N desvios", saida="preço volta à média", stop="não tem", tamanho="100% ou 0%", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(w_, e) for w_ in (20, 50, 100) for e in (-1.5, -2.0, -2.5)], f=lambda p: st_z(*p), rot=lambda p: f"{p[0]} dias, {br(p[1],1).replace("-","−")} desvios"),
 dict(id="rsi", nome="RSI (sobrevendido e sobrecomprado)", origem="fastquant (post do X)",
      ficha=dict(entrada="RSI de 14 dias abaixo do nível baixo", saida="RSI acima do nível alto", stop="não tem", tamanho="100% ou 0%", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(25, 65), (30, 70), (35, 75), (30, 60)], f=lambda p: st_rsi(*p), rot=lambda p: f"entra < {p[0]}, sai > {p[1]}"),
 dict(id="macd", nome="MACD", origem="fastquant (post do X)",
      ficha=dict(entrada="linha do MACD cruza para cima do sinal", saida="cruza de volta", stop="não tem", tamanho="100% ou 0%", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(12, 26, 9), (8, 21, 5), (19, 39, 9), (24, 52, 18)], f=lambda p: st_macd(*p), rot=lambda p: f"{p[0]}/{p[1]}/{p[2]} dias"),
 dict(id="bollinger", nome="Bandas de Bollinger", origem="fastquant (post do X)",
      ficha=dict(entrada="preço fecha abaixo da banda de baixo", saida="preço fecha acima da banda de cima", stop="não tem", tamanho="100% ou 0%", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(20, 2.0), (20, 2.5), (50, 2.0), (50, 2.5)], f=lambda p: st_bb(*p), rot=lambda p: f"{p[0]} dias, {br(p[1],1).replace("-","−")} desvios"),
 dict(id="tendencia", nome="Tendência com alvo de volatilidade", origem="pysystemtrade (post do X)",
      ficha=dict(entrada="força da tendência positiva (cruzamentos 16/64, 32/128 e 64/256 dias)", saida="força zero ou negativa", stop="a posição encolhe quando a volatilidade sobe", tamanho="proporcional à força ÷ volatilidade, no máximo 100%, sem alavancagem", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[0.4, 0.6, 0.8, 1.0], f=lambda p: st_tend(p), rot=lambda p: f"alvo de {p*100:.0f}% de volatilidade ao ano"),
 dict(id="regime", nome="Filtro de regime (modelo oculto de Markov)", origem="hmmlearn (post do X)",
      ficha=dict(entrada="probabilidade do regime de queda abaixo do limite (leitura de domingo)", saida="probabilidade acima do limite", stop="não tem", tamanho="100% ou 0%", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[0.3, 0.5, 0.7], f=lambda p: st_regime(p), rot=lambda p: f"sai com {p*100:.0f}% de chance de queda"),
]

def avaliar_oper(E):
    base_r, base_p = rodar(pd.Series(1.0, index=c.index))
    B = {k: metricas(base_r, base_p, *v) for k, v in JAN.items()}
    res = []
    for p in E["grade"]:
        r, pos = rodar(E["f"](p)); res.append((p, r, pos, metricas(r, pos, *JAN["montagem"]), metricas(r, pos, *JAN["validacao"])))
    res.sort(key=lambda x: -x[3]["sharpe"]); esc = res[0]; med = res[len(res) // 2]
    sinal = E["f"](esc[0])
    r2, p2 = rodar(sinal, CFG["custo_dobrado"]); r3, p3 = rodar(sinal, atraso=1)
    M, V = esc[3], esc[4]; V2 = metricas(r2, p2, *JAN["validacao"]); V3 = metricas(r3, p3, *JAN["validacao"])
    motivos = []
    if not (M["sharpe"] > B["montagem"]["sharpe"]): motivos.append(f"Sharpe na montagem {br(M['sharpe'])} não passa o de segurar ({br(B['montagem']['sharpe'])})")
    if not (V["sharpe"] > B["validacao"]["sharpe"]): motivos.append(f"Sharpe na validação {br(V['sharpe'])} não passa o de segurar ({br(B['validacao']['sharpe'])})")
    if not (M["cagr"] > 0 and V["cagr"] > 0): motivos.append(f"retorno anual negativo (montagem {'+' if M['cagr']>=0 else ''}{br(M['cagr'],1)}%, validação {'+' if V['cagr']>=0 else ''}{br(V['cagr'],1)}%)")
    if not (V["queda"] >= B["validacao"]["queda"]): motivos.append(f"queda máxima na validação {V['queda']:.0f}% pior que a de segurar ({B['validacao']['queda']:.0f}%)")
    if not (V["operacoes"] >= CFG["min_operacoes"]): motivos.append(f"só {V['operacoes']} operações na validação (mínimo {CFG['min_operacoes']})")
    if not (V2["sharpe"] > B["validacao"]["sharpe"]): motivos.append(f"com custo dobrado, Sharpe na validação cai para {br(V2['sharpe'])}")
    if not (med[4]["sharpe"] > B["validacao"]["sharpe"]): motivos.append(f"o ajuste mediano ({E['rot'](med[0])}) não passa na validação (Sharpe {br(med[4]['sharpe'])})")
    if not (V3["sharpe"] > B["validacao"]["sharpe"]): motivos.append(f"atrasando o sinal em 1 dia, Sharpe na validação cai para {br(V3['sharpe'])}")
    veredito = "aprovada" if not motivos else "reprovada"
    # teste aberto só agora, depois do veredito
    T = metricas(esc[1], esc[2], *JAN["teste"])
    wf = walk_forward(E)
    curva = (1 + esc[1][esc[1].index >= CFG["inicio"]]).cumprod() * 100
    return dict(id=E["id"], nome=E["nome"], origem=E["origem"], ficha=E["ficha"], ajustes=len(E["grade"]), escolhido=E["rot"](esc[0]),
                mediano=E["rot"](med[0]), montagem=M, validacao=V, teste=T, custo_dobrado=V2, atraso=V3, mediano_validacao=med[4],
                base=B, veredito=veredito, motivos=motivos, walk_forward=wf, curva=semanal_curva(curva))

def walk_forward(E):
    rs = []; base = []
    for ano in range(2018, 2027):
        de_m, ate_m = pd.Timestamp(f"{ano-3}-01-01"), pd.Timestamp(f"{ano-1}-12-31")
        de_a, ate_a = pd.Timestamp(f"{ano}-01-01"), min(pd.Timestamp(f"{ano}-12-31"), df.index[-1])
        if E["id"] == "regime":
            P, _, _ = filtrar(ajustar_hmm(str(ate_m.date()), 5)); fz = lambda p: st_regime(p, P)
        else: fz = E["f"]
        melhor = max(E["grade"], key=lambda p: (metricas(*rodar(fz(p)), de_m, ate_m) or {"sharpe": -9})["sharpe"])
        r, pos = rodar(fz(melhor)); rs.append(r[(r.index >= de_a) & (r.index <= ate_a)])
    r = pd.concat(rs); pos = (r != 0).astype(float)
    br, bp = rodar(pd.Series(1.0, index=c.index))
    m = metricas(r, pos, "2018-01-01", str(df.index[-1].date())); b = metricas(br, bp, "2018-01-01", str(df.index[-1].date()))
    return dict(regra=m, segurar=b)

def semanal_curva(s):
    s = s.resample("W-SUN").last().dropna(); return [[str(d.date()), round(float(v), 2)] for d, v in s.items()]

# ---------- estratégias de acumulação (aporte mensal, mesmo dinheiro) ----------
MESES = [d for d in df.index if d.day == 1]
def acumular(regra, de, ate, custo=CFG["custo"], P=None):
    """regra(dia, reserva, btc) → (compra_em_dinheiro, venda_em_btc). Aporte B no dia 1 de cada mês, opera na abertura."""
    B = CFG["aporte"]; reserva = 0.0; btc = 0.0; posto = 0.0
    for d in MESES:
        if d < pd.Timestamp(de) or d > pd.Timestamp(ate): continue
        reserva += B; posto += B
        ontem = df.index[df.index.get_loc(d) - 1]   # decide com o dado de ontem
        compra, venda = regra(ontem, reserva, btc)
        compra = min(compra, reserva)
        if venda > 0: reserva += venda * o[d] * (1 - custo); btc -= venda
        if compra > 0: btc += compra * (1 - custo) / o[d]; reserva -= compra
    fim = min(pd.Timestamp(ate), df.index[-1])
    return btc * c[fim] + reserva, posto
def r_dca(d, res, btc): return CFG["aporte"], 0
def faixa(x): return 0 if x < 1 else 1 if x < 2 else 2 if x < 3 else 3
def r_richter(mult):
    return lambda d, res, btc: (mult[faixa(mv[d])] * CFG["aporte"], 0)
def r_swing(venda):
    mult = (3, 1.25, 0.25, 0)
    def f(d, res, btc):
        x = mv[d]
        if x >= 3: return 0, btc * venda
        compra = mult[faixa(x)] * CFG["aporte"]
        if x < 1: compra += 0.25 * max(0, res - compra)
        return compra, 0
    return f
PD = preg_diario(PREG)
def r_dca_regime(mult):
    def f(d, res, btc):
        p = PD.loc[d]; k = int(np.argmax(p.values)) if p.notna().all() else 1
        return mult[k] * CFG["aporte"], 0
    return f
ACUM = [
 dict(id="richter", nome="Regra da Escala de Richter", origem="Calculadora DCA do EB",
      ficha=dict(entrada="todo mês: aporte × multiplicador da faixa do MVRV", saida="não vende", stop="não tem", tamanho="usa só o dinheiro separado no mês e a sobra dos meses anteriores", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(2, 1, .5, 0), (1.5, 1, .75, .25), (3, 1.25, .25, 0)], f=r_richter, rot=lambda p: "multiplicadores " + "/".join(f"{x:g}".replace(".", ",") for x in p)),
 dict(id="swing", nome="Swing Richter", origem="Calculadora DCA do EB",
      ficha=dict(entrada="aporte pela faixa do MVRV; recompra 25% do caixa por mês com MVRV < 1", saida="vende uma fatia do bitcoin por mês com MVRV ≥ 3", stop="não tem", tamanho="mesmo dinheiro do DCA simples", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[.05, .1, .2], f=r_swing, rot=lambda p: f"vende {p*100:.0f}% por mês na euforia"),
 dict(id="dca-regime", nome="DCA com filtro de regime", origem="Combinação do EB (hmmlearn)",
      ficha=dict(entrada="aporte maior ou menor conforme o regime do mercado (queda, lateral, alta)", saida="não vende", stop="não tem", tamanho="mesmo dinheiro do DCA simples", parada="se for aprovada, sai do ar quando passar 12 meses seguidos atrás da base"),
      grade=[(1.5, 1, .5), (.5, 1, 1.5), (2, 1, .5)], f=r_dca_regime, rot=lambda p: "multiplicadores queda/lateral/alta " + "/".join(f"{x:g}".replace(".", ",") for x in p)),
]
def razao(regra, de, ate, custo=CFG["custo"]):
    a, _ = acumular(regra, de, ate, custo); b, _ = acumular(r_dca, de, ate, custo); return a / b
def janelas_4a(ate_max):
    ini = [d for d in MESES if d >= pd.Timestamp(CFG["inicio"]) and d + pd.DateOffset(years=4) <= pd.Timestamp(ate_max)]
    return [(d, d + pd.DateOffset(years=4)) for d in ini]
def avaliar_acum(E):
    res = []
    for p in E["grade"]:
        rg = E["f"](p); res.append((p, razao(rg, *JAN["montagem"]), razao(rg, *JAN["validacao"])))
    res.sort(key=lambda x: -x[1]); esc = res[0]; med = res[len(res) // 2]; rg = E["f"](esc[0])
    J = janelas_4a(JAN["validacao"][1]); rz = np.array([razao(rg, a, b) for a, b in J])
    v2 = razao(rg, *JAN["validacao"], custo=CFG["custo_dobrado"])
    motivos = []
    if not (esc[1] > 1): motivos.append(f"na montagem termina com {br(esc[1])}× o patrimônio do DCA simples")
    if not (esc[2] > 1): motivos.append(f"na validação termina com {br(esc[2])}× o patrimônio do DCA simples")
    if not ((rz > 1).mean() >= CFG["acum_min_vitorias"]): motivos.append(f"bate o DCA em só {(rz>1).mean()*100:.0f}% das janelas de 4 anos (mínimo {CFG['acum_min_vitorias']*100:.0f}%)")
    if not (rz.min() >= CFG["acum_pior"]): motivos.append(f"na pior janela de 4 anos fica em {br(rz.min())}× o DCA (mínimo {br(CFG['acum_pior'])})")
    if not (v2 > 1): motivos.append(f"com custo dobrado, fica em {br(v2)}× o DCA na validação")
    if not (med[2] > 1): motivos.append(f"o ajuste mediano ({E['rot'](med[0])}) fica em {br(med[2])}× o DCA na validação")
    T = razao(rg, *JAN["teste"])
    # curva: patrimônio da regra ÷ patrimônio do DCA, mês a mês, desde 2015
    curva = []
    for d in MESES:
        if d < pd.Timestamp(CFG["inicio"]) or d == MESES[0]: continue
        if d.month in (1, 4, 7, 10): curva.append([str(d.date()), round(razao(rg, CFG["inicio"], d), 3)])
    return dict(id=E["id"], nome=E["nome"], origem=E["origem"], ficha=E["ficha"], ajustes=len(E["grade"]), escolhido=E["rot"](esc[0]),
                mediano=E["rot"](med[0]), montagem=round(esc[1], 3), validacao=round(esc[2], 3), teste=round(T, 3), custo_dobrado=round(v2, 3),
                mediano_validacao=round(med[2], 3), janelas=dict(n=len(J), vitorias=round(float((rz > 1).mean() * 100), 0), mediana=round(float(np.median(rz)), 3), pior=round(float(rz.min()), 3), melhor=round(float(rz.max()), 3)),
                veredito="aprovada" if not motivos else "reprovada", motivos=motivos, curva=curva)

# ---------- testes do motor ----------
def testes():
    s = st_ema(20, 100); r0, p0 = rodar(s); r1, p1 = rodar(s, atraso=1)
    assert not np.allclose(r0.values, r1.values), "atrasar o sinal precisa mudar o resultado"
    ra, _ = rodar(s, custo=0); rb, _ = rodar(s, custo=0.002)
    trocas = s.reindex(df.index).diff().abs().sum()
    assert ra.sum() - rb.sum() > 0 and abs((ra.sum() - rb.sum()) / 0.002 - (trocas + s.iloc[0])) < 2, "o custo precisa ser cobrado em toda troca"
    fut = (o.shift(-2) > o.shift(-1)).astype(float)   # sinal que espia o futuro
    rf, pf = rodar(fut); assert metricas(rf, pf, *JAN["montagem"])["sharpe"] > 5, "um sinal que espia o futuro tem de dar resultado absurdo"
    return ["atrasar o sinal muda o resultado", "o custo é cobrado em toda troca", "sinal que espia o futuro dá resultado absurdo (o motor não espia)"]

# ---------- acerto histórico da Escala de Richter ----------
def acerto_escala():
    sem = df[["c", "mvrv"]].resample("W-SUN").last().dropna(); sem = sem[sem.index >= "2012-01-01"]
    fut = c.reindex(sem.index + pd.Timedelta(days=365))
    sem["r1a"] = (fut.values / sem["c"].values - 1) * 100
    sem = sem.dropna()
    out = []
    for nome, cond in [("Acumulação (MVRV abaixo de 1)", sem["mvrv"] < 1), ("Faixa do meio (MVRV de 1 a 3)", (sem["mvrv"] >= 1) & (sem["mvrv"] < 3)), ("Euforia (MVRV 3 ou mais)", sem["mvrv"] >= 3)]:
        x = sem.loc[cond, "r1a"]
        out.append(dict(zona=nome, semanas=int(len(x)), mediana=round(float(x.median()), 0), positivo=round(float((x > 0).mean() * 100), 0), pior=round(float(x.min()), 0), melhor=round(float(x.max()), 0)))
    return dict(desde="2012-01-01", ate=str(sem.index[-1].date()), zonas=out)

if __name__ == "__main__":
    T = testes()
    oper = [avaliar_oper(E) for E in OPER]
    acum = [avaliar_acum(E) for E in ACUM]
    base_curva = semanal_curva((1 + rodar(pd.Series(1.0, index=c.index))[0][lambda r: r.index >= CFG["inicio"]]).cumprod() * 100)
    out = dict(feito_em="2026-12-19", fonte="Bitview (bitview.space), CC BY 4.0: abertura, fechamento e MVRV diários",
               regras=dict(custo_pct=CFG["custo"] * 100, custo_dobrado_pct=CFG["custo_dobrado"] * 100, execucao="sinal no fechamento do dia, operação na abertura do dia seguinte",
                           janelas={k: [str(a.date()), str(b.date())] for k, (a, b) in JAN.items()}, min_operacoes=CFG["min_operacoes"],
                           hmm=f"modelo de regime ajustado só com dados até {HMM_ATE}; no walk-forward, reajustado a cada ano só com o passado"),
               testes_do_motor=T, base_curva=base_curva, operacao=oper, acumulacao=acum, acerto_escala=acerto_escala())
    json.dump(out, open("/home/claude/lab/resultados.json", "w"), ensure_ascii=False)
    print("janelas:", {k: [str(a.date()), str(b.date())] for k, (a, b) in JAN.items()})
    for x in oper:
        print(f"{x['veredito'].upper():10} {x['nome']} [{x['escolhido']}] val Sharpe {x['validacao']['sharpe']} × segurar {x['base']['validacao']['sharpe']} | teste {x['teste']['sharpe']} × {x['base']['teste']['sharpe']} | WF {x['walk_forward']['regra']['sharpe']} × {x['walk_forward']['segurar']['sharpe']}")
        for m in x["motivos"]: print("     -", m)
    for x in acum:
        print(f"{x['veredito'].upper():10} {x['nome']} [{x['escolhido']}] mont {x['montagem']} val {x['validacao']} teste {x['teste']} janelas {x['janelas']}")
        for m in x["motivos"]: print("     -", m)
    print(out["acerto_escala"])
