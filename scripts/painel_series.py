#!/usr/bin/env python3
"""
Painel on-chain · Estratégia Bitcoin
Monta as séries dos gráficos da página painel/ e grava painel/series.json.

Escala de Richter (spot × realizado): a oscilação entre o preço spot e o preço
realizado, com as zonas do MVRV, o custo dos holders de curto prazo (STH) e de
longo prazo (LTH) e a variação semanal da capitalização realizada.
Método publicado em "Preço realizado: o erro que 90% das pessoas cometem ao
analisar o Bitcoin" (Ricardo Richter, Estratégia Bitcoin, 14/04/2026).

Uso:
  python scripts/painel_series.py --saida painel/series.json
  python scripts/painel_series.py --csv btc.csv --sth sth.json --lth lth.json --saida x.json   (teste)

Fonte: Bitview (bitview.space), CC BY 4.0, uso comercial com crédito: preço, MVRV, valor de mercado, oferta,
emissão, endereços ativos e transações. O custo dos holders de curto e de longo prazo é do EB Pro e vem do
Supabase (Bitview), fora deste arquivo público. Se o Bitview falhar, o series.json anterior fica no ar.
"""
import argparse, json, math, sys
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta  # reaproveita a leitura do Bitview do Termômetro

ZONAS = [  # cortes do MVRV usados no artigo
    (1.0, "acumulacao", "Acumulação", "Preço spot abaixo do preço realizado: o detentor médio está no prejuízo. Historicamente, zona de capitulação e de acumulação de longo prazo."),
    (3.0, "intermediaria", "Intermediária", "Preço spot acima do custo médio da rede, sem excesso. O mercado está em lucro, mas longe da euforia."),
    (99.0, "euforia", "Euforia e distribuição", "Preço spot muito acima do preço realizado (MVRV de 3 a 4 ou mais). Historicamente, zona de realização de lucros."),
]
AVISOS = []

def zona(mvrv):
    for corte, z, _, _ in ZONAS:
        if mvrv < corte:
            return z
    return ZONAS[-1][1]

def bgeo(endpoint, path=None):
    if path:
        arr = json.load(open(path))
    else:
        arr = coleta.get(f"https://bitcoin-data.com/v1/{endpoint}")
    arr = arr if isinstance(arr, list) else arr.get("data", [])
    out = {}
    for x in arr:
        k = next((c for c in x if c not in ("d", "unixTs", "delayed", "message")), None)
        if k and x.get(k) not in (None, ""):
            out[x["d"][:10]] = round(float(x[k]))
    if not out:
        raise ValueError("série vazia")
    return out

def r2(v, n=2):
    return None if v is None else round(v, n)

def montar(cm, sth, lth, anterior):
    cm = [r for r in cm if r.get("PriceUSD") and r.get("CapMVRVCur") and r.get("CapMrktCurUSD") and r.get("SplyCur")]
    cm.sort(key=lambda r: r["d"])
    datas = [r["d"] for r in cm]
    preco = [float(r["PriceUSD"]) for r in cm]
    mvrv = [float(r["CapMVRVCur"]) for r in cm]
    rc = [float(r["CapMrktCurUSD"]) / v for r, v in zip(cm, mvrv)]
    real = [c / float(r["SplyCur"]) for c, r in zip(rc, cm)]
    mm200s = coleta.sma(preco, 1400)

    def num(r, k):
        v = r.get(k)
        return float(v) if v not in (None, "") else None
    def media_movel(vals, n):  # média dos últimos n dias; aceita até 10% de dias sem dado
        out = []
        for i in range(len(vals)):
            jan = [v for v in vals[max(0, i - n + 1):i + 1] if v is not None] if i >= n - 1 else []
            out.append(sum(jan) / len(jan) if len(jan) >= 0.9 * n else None)
        return out
    iss = [num(r, "IssTotUSD") for r in cm]
    iss365 = media_movel(iss, 365)
    puell = [iss[i] / iss365[i] if iss[i] is not None and iss365[i] else None for i in range(len(cm))]
    if datas and datas[-1] >= datetime.now(timezone.utc).date().isoformat():
        puell[-1] = None   # a emissão do dia em andamento é parcial: o Puell só vale com o dia (UTC) fechado
    adr = [num(r, "AdrActCnt") for r in cm]
    adr7 = media_movel(adr, 7)
    tx7 = media_movel([num(r, "TxCnt") for r in cm], 7)
    # Sinais de ciclo (dez/2026): Pi Cycle, máxima histórica, volatilidade, momentum da adoção e oscilador do MVRV
    pi111 = media_movel(preco, 111)
    pi350 = media_movel(preco, 350)
    ath, m = [], 0.0
    for v in preco:
        m = max(m, v); ath.append(m)
    ret = [None] + [math.log(preco[i] / preco[i - 1]) for i in range(1, len(preco))]
    def vol(n):  # desvio padrão dos retornos diários na janela, anualizado, em %
        out = []
        for i in range(len(ret)):
            jan = [v for v in ret[max(1, i - n + 1):i + 1] if v is not None] if i >= n else []
            if len(jan) < n * 0.9:
                out.append(None); continue
            mu = sum(jan) / len(jan)
            out.append(math.sqrt(sum((v - mu) ** 2 for v in jan) / (len(jan) - 1)) * math.sqrt(365) * 100)
        return out
    vol30, vol365 = vol(30), vol(365)
    adr30, adr365 = media_movel(adr, 30), media_movel(adr, 365)
    mvrv365 = media_movel(mvrv, 365)
    # Contas do EB (dez/2026): média de 2 anos, Delta price, Sharpe de 1 ano e percentil histórico do MVRV
    mm2a = media_movel(preco, 730)
    delta, soma_cap = [], 0.0
    for k in range(len(preco)):
        cap = preco[k] * float(cm[k]["SplyCur"])
        soma_cap += cap
        media_cap = soma_cap / (k + 1)                       # média de todo o valor de mercado até o dia
        delta.append((rc[k] - media_cap) / float(cm[k]["SplyCur"]) if k >= 365 else None)
    sharpe = []
    for k in range(len(ret)):
        jan = [v for v in ret[max(1, k - 364):k + 1] if v is not None] if k >= 365 else []
        if len(jan) < 330:
            sharpe.append(None); continue
        mu = sum(jan) / len(jan)
        dp = math.sqrt(sum((v - mu) ** 2 for v in jan) / (len(jan) - 1))
        sharpe.append(mu * 365 / (dp * math.sqrt(365)) if dp else None)
    import bisect
    vistos, mvrv_pct = [], []
    for k, v in enumerate(mvrv):
        bisect.insort(vistos, v)
        mvrv_pct.append(bisect.bisect_left(vistos, v) / (len(vistos) - 1) * 100 if k >= 365 else None)

    # STH e LTH: usa o último valor conhecido até cada data (a fonte tem atraso)
    def preencher(serie):
        out, ult, ult_d = [], None, None
        for d in datas:
            if d in serie:
                ult, ult_d = serie[d], d
            out.append(ult if ult_d and (date.fromisoformat(d) - date.fromisoformat(ult_d)).days <= 21 else None)
        return out
    sth_d, lth_d = preencher(sth), preencher(lth)

    def linha(i):
        rcv = (rc[i] / rc[i - 7] - 1) * 100 if i >= 7 else None
        return [datas[i], r2(preco[i]), r2(real[i]), r2(mvrv[i], 3),
                round(mm200s[i]) if mm200s[i] else None, r2(rcv, 2), sth_d[i], lth_d[i],
                r2(puell[i], 3), round(adr7[i]) if adr7[i] else None, round(tx7[i]) if tx7[i] else None,
                r2(pi111[i]), r2(pi350[i] * 2) if pi350[i] else None, r2(ath[i]),
                r2(vol30[i], 1), r2(vol365[i], 1),
                round(adr30[i]) if adr30[i] else None, round(adr365[i]) if adr365[i] else None,
                r2(mvrv[i] / mvrv365[i] - 1, 3) if mvrv365[i] else None,
                r2(mm2a[i]), r2(delta[i]), r2(sharpe[i], 2), r2(mvrv_pct[i], 1)]

    n = len(datas)
    semanal = [linha(i) for i in range(n) if date.fromisoformat(datas[i]).weekday() == 6 or i == n - 1]
    diario = [linha(i) for i in range(max(0, n - 400), n)]

    i = n - 1
    sth_ult = max(sth) if sth else None
    lth_ult = max(lth) if lth else None
    ultimo = {
        "data": datas[i], "preco": r2(preco[i]), "realizado": r2(real[i]), "mvrv": r2(mvrv[i], 3),
        "desvio_pct": r2((preco[i] / real[i] - 1) * 100, 1), "zona": zona(mvrv[i]),
        "mm200s": round(mm200s[i]) if mm200s[i] else None,
        "rc_var_sem": linha(i)[5],
        "puell": r2(next((v for v in reversed(puell) if v is not None), None), 3),
        "adr7": next((round(v) for v in reversed(adr7) if v), None), "tx7": next((round(v) for v in reversed(tx7) if v), None),
        "sth": sth.get(sth_ult) if sth_ult else None, "sth_data": sth_ult,
        "lth": lth.get(lth_ult) if lth_ult else None, "lth_data": lth_ult,
    }
    return {
        "gerado_em": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00"),
        "data_ref": datas[i],
        "ultimo": ultimo,
        "zonas": [{"id": z, "nome": nome, "ate": corte, "texto": txt} for corte, z, nome, txt in ZONAS],
        "cols": ["d", "preco", "realizado", "mvrv", "mm200s", "rc_var_sem", "sth", "lth", "puell", "adr", "tx",
                 "pi111", "pi350x2", "ath", "vol30", "vol365", "adr30", "adr365", "mvrv_osc",
                 "mm2a", "delta", "sharpe", "mvrv_pct"],
        "semanal": semanal,
        "diario": diario,
        "fontes": "Bitview (bitview.space), CC BY 4.0: preço, MVRV, capitalização realizada, emissão (Puell), endereços ativos e transações. ",
        "avisos": AVISOS + coleta.AVISOS,
    }

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv"); ap.add_argument("--sth"); ap.add_argument("--lth")
    ap.add_argument("--saida", default="painel/series.json")
    a = ap.parse_args()
    anterior = {}
    if Path(a.saida).exists():
        try: anterior = json.load(open(a.saida))
        except Exception: anterior = {}
    def antigos(col):
        cols = anterior.get("cols", [])
        if col not in cols: return {}
        j = cols.index(col)
        return {r[0]: r[j] for r in anterior.get("semanal", []) + anterior.get("diario", []) if r[j] is not None}
    try:
        cm = coleta.coinmetrics_csv(a.csv) if a.csv else coleta.onchain_api()
    except Exception as e:
        print(f"erro: Bitview falhou ({e}); series.json não foi alterado", file=sys.stderr)
        sys.exit(0)
    # Custo de curto e longo prazo saiu deste arquivo (é do EB Pro, no Supabase); a BGeometrics não é mais lida aqui.
    series = {"sth": json.load(open(a.sth)) if a.sth else {}, "lth": json.load(open(a.lth)) if a.lth else {}}
    dados = montar(cm, series["sth"], series["lth"], anterior)
    # Custo de curto e longo prazo (STH/LTH) é do EB Pro desde 14/12/2026: fica fora do arquivo público.
    # O EB Pro lê do Supabase (coletar_gratis / serie_indicadores). Aqui o dado só serve à conta interna.
    for _c in ("sth", "lth"):
        if _c in dados["cols"]:
            _j = dados["cols"].index(_c)
            dados["cols"].pop(_j)
            for _r in dados["semanal"] + dados["diario"]:
                _r.pop(_j)
    for _k in ("sth", "sth_data", "lth", "lth_data"):
        dados["ultimo"].pop(_k, None)
    dados["fontes"] = dados["fontes"].split(" BGeometrics")[0]
    Path(a.saida).parent.mkdir(parents=True, exist_ok=True)
    with open(a.saida, "w") as f:
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
    u = dados["ultimo"]
    # Leitura congelada: a zona de cada dia é gravada uma vez e nunca recalculada (dez/2026).
    p_z = Path(a.saida).parent / "zonas_dia.json"
    try:
        Z = json.load(open(p_z))
    except Exception:
        Z = {"desde": u["data"], "cols": ["d", "zona", "mvrv", "preco", "realizado", "gravado_em"], "linhas": []}
    # Grava todo dia já fechado (UTC) que ainda não tem linha, com o valor do fechamento. Assim um dia em que o robô
    # não rodou entra na execução seguinte. Linha que já existe nunca é tocada.
    tem = {r[0] for r in Z["linhas"]}
    hoje_utc = datetime.now(timezone.utc).date().isoformat()
    novas = [[r[0], zona(r[1] / r[2]), r[3], r[1], r[2], dados["gerado_em"]] for r in dados["diario"]
             if Z["desde"] <= r[0] < min(u["data"], hoje_utc) and r[0] not in tem and r[1] and r[2]]
    if novas:
        Z["linhas"] = sorted(Z["linhas"] + novas, key=lambda r: r[0])
        Z["nota"] = ("Cada linha é gravada uma vez e não muda depois, mesmo que a fonte revise o dado. Até 29/12/2026 a "
                     "leitura era feita durante o dia; desde 30/12/2026 é a do fechamento do dia (UTC). Os dias 24, 25 e "
                     "26/12/2026, em que a atualização falhou, entraram em 29/12/2026 com o valor do fechamento. "
                     "gravado_em diz quando cada linha foi escrita.")
        with open(p_z, "w") as f:
            json.dump(Z, f, ensure_ascii=False, separators=(",", ":"))
    print(f"ok: {u['data']} · preço {u['preco']} · realizado {u['realizado']} · MVRV {u['mvrv']} · zona {u['zona']} · {len(dados['semanal'])} semanas")
