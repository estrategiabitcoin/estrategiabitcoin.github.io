"""Indicadores técnicos do EB · referência em Python (a versão de produção é a função SQL calcular_tecnicos()).
Semana = segunda a domingo; o valor semanal fica no domingo (mesmo padrão das séries do site)."""
import json, math
import numpy as np, pandas as pd

def carregar(caminho="/home/claude/lab/diario.json"):
    rows = json.load(open(caminho))
    df = pd.DataFrame(rows, columns=["dia", "o", "h", "l", "c", "mvrv", "rp", "sth", "lth"])
    df["dia"] = pd.to_datetime(df["dia"])
    df = df.set_index("dia").sort_index()
    df = df[df["c"].notna()]
    return df

def ema(s, n):  # EMA clássica, alfa = 2/(n+1), começa no primeiro valor
    return s.ewm(span=n, adjust=False).mean()

def rsi_wilder(s, n=14):
    d = s.diff()
    g = d.clip(lower=0); p = (-d).clip(lower=0)
    mg = g.ewm(alpha=1 / n, adjust=False).mean(); mp = p.ewm(alpha=1 / n, adjust=False).mean()
    rs = mg / mp
    out = 100 - 100 / (1 + rs)
    out.iloc[:n] = np.nan
    return out

def semanal(df):
    w = df.resample("W-SUN").agg({"o": "first", "h": "max", "l": "min", "c": "last"}).dropna()
    return w

def calcular(df):
    w = semanal(df)
    c = w["c"]
    out_w = pd.DataFrame(index=w.index)
    out_w["vela_o"], out_w["vela_h"], out_w["vela_l"], out_w["vela_c"] = w["o"], w["h"], w["l"], w["c"]
    out_w["ta_rsi"] = rsi_wilder(c, 14)
    m = ema(c, 12) - ema(c, 26)
    out_w["ta_macd"] = m / c * 100            # em % do preço (comparável entre ciclos)
    out_w["ta_macd_sinal"] = ema(m, 9) / c * 100
    mm, dp = c.rolling(20).mean(), c.rolling(20).std(ddof=0)
    out_w["ta_bb_sup"], out_w["ta_bb_inf"] = mm + 2 * dp, mm - 2 * dp
    out_w["ta_bb_larg"] = 4 * dp / mm * 100
    out_w["ta_ema21"], out_w["ta_ema55"] = ema(c, 21), ema(c, 55)
    out_w.iloc[:55, out_w.columns.get_indexer(["ta_ema55"])] = np.nan
    out_w.iloc[:21, out_w.columns.get_indexer(["ta_ema21"])] = np.nan
    # diário
    p = df["c"]
    out_d = pd.DataFrame(index=df.index)
    m200, d200 = p.rolling(200).mean(), p.rolling(200).std(ddof=0)
    out_d["ta_mayer"] = p / m200
    out_d["ta_z200"] = (p - m200) / d200
    out_d["ta_tend"] = tendencia(p)
    return out_w, out_d

ESC = {(16, 64): 3.75, (32, 128): 2.65, (64, 256): 1.87}  # escalas de previsão do EWMAC (Carver)
def tendencia(p):
    r = p.pct_change().fillna(0)
    a = 2 / 37; var = np.zeros(len(r)); rv = r.values
    for i in range(1, len(rv)): var[i] = (1 - a) * var[i - 1] + a * rv[i] ** 2   # variância exponencial (média zero), igual ao SQL
    vol = pd.Series(np.sqrt(var), index=p.index) * p   # desvio diário em dólares
    fs = []
    for (a, b), k in ESC.items():
        f = ((ema(p, a) - ema(p, b)) / vol * k).clip(-20, 20)
        fs.append(f)
    comb = (sum(fs) / len(fs) * 1.1).clip(-20, 20)
    comb.iloc[:256] = np.nan
    return comb

if __name__ == "__main__":
    df = carregar()
    w, d = calcular(df)
    print(w.tail(3).round(2).to_string())
    print(d.tail(3).round(3).to_string())
    print(w.loc["2021-11-07":"2021-11-14"].round(1).to_string())
