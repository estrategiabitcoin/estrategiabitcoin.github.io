#!/usr/bin/env python3
"""
Termômetro do Bitcoin · Estratégia Bitcoin
Coleta os dados públicos, calcula as notas de cada indicador e grava dados.json.

Uso:
  python coleta.py                      # busca tudo nas APIs (modo do GitHub Actions)
  python coleta.py --csv btc.csv        # usa um CSV da Coin Metrics já baixado
  python coleta.py --fng fng.json --macro macro.json   # arquivos extras já baixados

Fontes (todas gratuitas, com uso comercial permitido; o FRED usa a chave da API em FRED_API_KEY quando existir):
  Bitview (bitview.space)     preço, MVRV, valor de mercado, oferta, hashrate (CC BY 4.0, com crédito)
  alternative.me              Fear & Greed (uso comercial com crédito junto ao dado)
  Banco Central (SGS, Focus)  Selic meta (432), IPCA 12 meses (13522), dólar PTAX (1), IPCA esperado em 12 meses (Focus)
  FRED                        juro do Fed (DFF), Treasury 10 anos (DGS10), M2, balanço do Fed, dólar amplo (DTWEXBGS),
                              juro real (DFII10), inflação implícita (T10YIE), conta do Tesouro (WTREGEN), reverse repo (RRPONTSYD)
Se o Bitview falhar, o script para e o dados.json anterior fica no ar (sem reserva de fonte não comercial).
"""
import argparse, csv, json, math, os, statistics, sys, urllib.request
from datetime import date, datetime, timedelta, timezone

UA = {"User-Agent": "Mozilla/5.0 (termometro-estrategia-bitcoin)", "Accept": "application/json, text/csv, */*"}

def get(url, as_json=True):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read().decode("utf-8")
    return json.loads(raw) if as_json else raw

# ---------------------------------------------------------------- dados brutos
CM_METRICS = ["PriceUSD", "CapMVRVCur", "CapMrktCurUSD", "SplyCur", "HashRate",
              "IssTotUSD", "AdrActCnt", "TxCnt"]  # as três últimas: Puell e atividade da rede (painel)

BV = "https://bitview.space/api/series/"
BV_MAPA = {"PriceUSD": "price_close", "CapMVRVCur": "mvrv", "SplyCur": "circulating_supply", "HashRate": "hashrate",
           "IssTotUSD": "subsidy_sum_24h_usd", "AdrActCnt": "active_address_count", "TxCnt": "tx_count_sum_24h"}

# Só o painel usa estas três: se uma sair do ar, vira aviso e o resto do site continua atualizando.
BV_OPCIONAIS = {"IssTotUSD", "AdrActCnt", "TxCnt"}
# Contagem do dia do calendário (UTC): o dia de hoje ainda está incompleto e fica de fora.
BV_DIA_FECHADO = {"AdrActCnt"}

def bitview_api():
    """Dado on-chain do Bitview (bitview.space), CC BY 4.0, uso comercial com crédito. Mesmo formato da Coin Metrics.
    Índice day1 do Bitview: 0 = 2009-01-01. HashRate vira TH/s, como na Coin Metrics."""
    base = date(2009, 1, 1)
    hoje = datetime.now(timezone.utc).date().isoformat()
    por = {}
    for chave, serie in BV_MAPA.items():
        try:
            j = get(BV + serie + "/day1?start=0")
        except Exception as e:
            if chave not in BV_OPCIONAIS:
                raise RuntimeError(f"Bitview: série {serie} falhou: {e}") from e
            print(f"aviso: Bitview, série {serie} falhou: {e}", file=sys.stderr)
            AVISOS.append(f"bitview {serie}: {e}")
            continue
        ini = int(j["start"])
        for i, v in enumerate(j["data"]):
            if v is None:
                continue
            d = (base + timedelta(days=ini + i)).isoformat()
            if d < "2010-07-18" or d > hoje or (d == hoje and chave in BV_DIA_FECHADO):
                continue
            por.setdefault(d, {"d": d})[chave] = (v / 1e12) if chave == "HashRate" else v
    rows = [por[d] for d in sorted(por)]
    for r in rows:
        if r.get("PriceUSD") and r.get("SplyCur"):
            r["CapMrktCurUSD"] = r["PriceUSD"] * r["SplyCur"]
        if not r.get("PriceUSD"):
            r["PriceUSD"] = None
    if len(rows) < 3000 or not rows[-1].get("PriceUSD"):
        raise RuntimeError("Bitview: série curta ou sem preço")
    return rows

def onchain_api():
    """Só o Bitview (CC BY 4.0, uso comercial com crédito). Desde 15/12/2026 não há reserva na Coin Metrics
    Community (licença não comercial): se o Bitview falhar, quem chama mantém o arquivo anterior."""
    return bitview_api()

def coinmetrics_api():  # só para testes locais com arquivo baixado; não é chamada pelo robô
    url = ("https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
           f"?assets=btc&metrics={','.join(CM_METRICS)}&frequency=1d"
           "&start_time=2010-07-18&page_size=10000")
    rows = []
    while url:
        j = get(url)
        rows += j.get("data", [])
        url = j.get("next_page_url")
    return [{"d": r["time"][:10], **{m: r.get(m) for m in CM_METRICS}} for r in rows]

def coinmetrics_csv(path):
    with open(path, newline="") as f:
        return [{"d": r["time"][:10], **{m: r.get(m) or None for m in CM_METRICS}}
                for r in csv.DictReader(f)]

def fear_greed(path=None):
    j = json.load(open(path)) if path else get("https://api.alternative.me/fng/?limit=0&format=json")
    out = {}
    for x in j.get("data", []):
        d = datetime.fromtimestamp(int(x["timestamp"]), tz=timezone.utc).date().isoformat()
        out[d] = int(x["value"])
    return out

def sgs(serie, n=24):
    """Janela por data (o BC limita consultas de séries diárias); n = meses para trás."""
    hoje = date.today(); ini = date(hoje.year - (n // 12 + 1), hoje.month, 1)
    j = get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{serie}/dados?formato=json"
            f"&dataInicial={ini:%d/%m/%Y}&dataFinal={hoje:%d/%m/%Y}")
    return [{"d": datetime.strptime(x["data"], "%d/%m/%Y").date().isoformat(),
             "v": float(x["valor"])} for x in j]

def fred(serie, n=400):
    """Série do FRED. Com a chave da API (segredo FRED_API_KEY no GitHub), usa a API oficial, como pedem os termos do
    FRED para programas; sem chave, ou se a API falhar, o CSV do gráfico (que o FRED às vezes recusa com 403)."""
    chave = os.environ.get("FRED_API_KEY", "").strip()
    if chave:
        try:
            j = get("https://api.stlouisfed.org/fred/series/observations"
                    f"?series_id={serie}&api_key={chave}&file_type=json&sort_order=desc&limit={min(int(n * 1.2) + 50, 100000)}")
            obs = [o for o in reversed(j.get("observations", [])) if o.get("value") not in (".", "", None)]
            if obs:
                return [{"d": o["date"], "v": float(o["value"])} for o in obs][-n:]
        except Exception as e:  # a mensagem do urllib não traz o endereço, então a chave não aparece no log
            print(f"aviso: API do FRED falhou em {serie} ({e}); tentando o CSV", file=sys.stderr)
    txt = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={serie}", as_json=False)
    rows = list(csv.reader(txt.splitlines()))[1:]
    out = [{"d": r[0], "v": float(r[1])} for r in rows if r[1] not in (".", "")]
    return out[-n:]

def focus_ipca12(n=2600):
    """IPCA esperado para os próximos 12 meses, mediana suavizada do Focus (Banco Central, ODbL)."""
    j = get("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoInflacao12Meses"
            f"?$format=json&$top={n}&$orderby=Data%20desc"
            "&$filter=Indicador%20eq%20'IPCA'%20and%20Suavizada%20eq%20'S'%20and%20baseCalculo%20eq%200"
            "&$select=Data,Mediana")
    out = [{"d": x["Data"][:10], "v": float(x["Mediana"])} for x in j.get("value", []) if x.get("Mediana") is not None]
    out.sort(key=lambda x: x["d"])
    return out

def ultimo_ate(serie, d):
    """Último valor da série com data até d (as séries vêm ordenadas)."""
    v = None
    for x in serie:
        if x["d"] > d:
            break
        v = x["v"]
    return v

def derivadas(m):
    """Séries calculadas pelo EB a partir das oficiais."""
    if m.get("selic_hist") and m.get("ipca_esp"):
        jr = []
        for x in m["ipca_esp"]:
            s = ultimo_ate(m["selic_hist"], x["d"])
            if s is not None:
                jr.append({"d": x["d"], "v": round(((1 + s / 100) / (1 + x["v"] / 100) - 1) * 100, 2)})
        m["juro_real"] = jr
    if m.get("balanco") and m.get("tga") and m.get("rrp"):
        liq = []
        for x in m["balanco"]:                      # WALCL e WTREGEN em US$ milhões; reverse repo (RRPONTSYD) em US$ bilhões
            t, r = ultimo_ate(m["tga"], x["d"]), ultimo_ate(m["rrp"], x["d"])
            if t is not None and r is not None:
                liq.append({"d": x["d"], "v": round(x["v"] / 1e6 - t / 1e6 - r / 1e3, 3)})   # US$ trilhões
        m["liquidez"] = liq
    m.pop("selic_hist", None); m.pop("tga", None); m.pop("rrp", None)
    return m

def macro_api():
    m = {}
    for chave, fn in {
        "selic": lambda: sgs(432, 12),
        "selic_hist": lambda: sgs(432, 96),       # Selic meta diária, 9 anos (o BC aceita até 10 por consulta)
        "ipca_esp": lambda: focus_ipca12(),       # Focus: IPCA esperado nos próximos 12 meses
        "dxy": lambda: fred("DTWEXBGS", 2600),    # índice amplo do dólar (Fed), diário
        "juro_real_eua": lambda: fred("DFII10", 2600),
        "infl_esp_eua": lambda: fred("T10YIE", 2600),
        "tga": lambda: fred("WTREGEN", 700),      # conta do Tesouro no Fed, semanal, US$ milhões
        "rrp": lambda: fred("RRPONTSYD", 3000),   # reverse repo overnight, diário, US$ bilhões
        "ipca12": lambda: sgs(13522, 24),
        "dolar": lambda: sgs(1, 12),
        "fed": lambda: fred("DFF", 400),
        "us10y": lambda: fred("DGS10", 260),
        "m2": lambda: fred("M2SL", 200),          # M2 dos EUA, mensal, US$ bilhões
        "balanco": lambda: fred("WALCL", 700),    # ativos totais do Fed, semanal, US$ milhões
    }.items():
        try:
            m[chave] = fn()
        except Exception as e:  # uma fonte fora do ar não derruba a página
            print(f"aviso: {chave} falhou: {e}", file=sys.stderr)
            AVISOS.append(f"{chave}: {e}")
    return derivadas(m)

AVISOS = []

# ---------------------------------------------------------------- cálculo
def sma(vals, n):
    out, s, q = [], 0.0, []
    for v in vals:
        q.append(v); s += v
        if len(q) > n: s -= q.pop(0)
        out.append(s / n if len(q) == n else None)
    return out

def rsi(closes, n=14):
    """RSI de Wilder sobre uma lista de fechamentos."""
    out = [None] * len(closes)
    if len(closes) <= n: return out
    ganhos = [max(closes[i] - closes[i-1], 0) for i in range(1, len(closes))]
    perdas = [max(closes[i-1] - closes[i], 0) for i in range(1, len(closes))]
    ag, ap = sum(ganhos[:n]) / n, sum(perdas[:n]) / n
    out[n] = 100 if ap == 0 else 100 - 100 / (1 + ag / ap)
    for i in range(n + 1, len(closes)):
        ag = (ag * (n - 1) + ganhos[i-1]) / n
        ap = (ap * (n - 1) + perdas[i-1]) / n
        out[i] = 100 if ap == 0 else 100 - 100 / (1 + ag / ap)
    return out

def faixa(v, cortes):
    """cortes = 4 limites crescentes -> nota de +2 (abaixo do 1º) a -2 (acima do 4º)."""
    if v is None or (isinstance(v, float) and math.isnan(v)): return None
    for nota, lim in zip((2, 1, 0, -1), cortes):
        if v < lim: return nota
    return -2

# Cada indicador: nome, o que mede, como ler, limites e formato do valor.
INDICADORES = [
    {"id": "mm200s", "nome": "Preço ÷ média de 200 semanas", "curto": "MM 200 semanas",
     "cortes": [1.0, 1.5, 2.5, 3.5], "fmt": "x",
     "explica": "Quanto o preço está acima da média dos últimos ~4 anos. Abaixo de 1,0x só aconteceu nos fundos de ciclo."},
    {"id": "mayer", "nome": "Múltiplo de Mayer", "curto": "Mayer",
     "cortes": [0.8, 1.0, 1.5, 2.4], "fmt": "x",
     "explica": "Preço ÷ média de 200 dias. Acima de 2,4x o mercado costuma estar esticado."},
    {"id": "mvrv", "nome": "MVRV", "curto": "MVRV",
     "cortes": [1.0, 1.5, 2.5, 3.5], "fmt": "x",
     "explica": "Valor de mercado ÷ valor realizado (o preço médio pago por todas as moedas). Abaixo de 1, o holder médio está no prejuízo."},
    {"id": "mvrvz", "nome": "MVRV Z-Score", "curto": "MVRV Z",
     "cortes": [0.0, 1.0, 3.0, 6.0], "fmt": "z",
     "explica": "A distância entre valor de mercado e valor realizado, medida em desvios-padrão da história."},
    {"id": "rsim", "nome": "RSI mensal", "curto": "RSI mensal",
     "cortes": [30, 45, 65, 80], "fmt": "n",
     "explica": "Força relativa de 14 meses nos fechamentos mensais. Acima de 80 é sobrecompra histórica."},
    {"id": "hash", "nome": "Hash Ribbons", "curto": "Hash Ribbons",
     "cortes": None, "fmt": "x",
     "explica": "Média de 30 dias do hashrate ÷ média de 60 dias. Abaixo de 1, mineradores estão desligando máquinas (capitulação)."},
    {"id": "fng", "nome": "Fear & Greed", "curto": "Fear & Greed",
     "cortes": [25, 45, 55, 75], "fmt": "n",
     "explica": "Índice de sentimento de 0 (medo extremo) a 100 (ganância extrema), da alternative.me."},
]

def calcular(cm, fng=None, macro=None):
    cm = [r for r in cm if r.get("PriceUSD") and r.get("CapMVRVCur") and r.get("CapMrktCurUSD")]
    cm.sort(key=lambda r: r["d"])
    datas = [r["d"] for r in cm]
    preco = [float(r["PriceUSD"]) for r in cm]
    mvrv = [float(r["CapMVRVCur"]) for r in cm]
    mc = [float(r["CapMrktCurUSD"]) for r in cm]
    rc = [m / v for m, v in zip(mc, mvrv)]
    sply = [float(r["SplyCur"]) if r.get("SplyCur") else None for r in cm]
    preco_real = [c / s if s else None for c, s in zip(rc, sply)]
    hr = [float(r["HashRate"]) if r.get("HashRate") else 0.0 for r in cm]

    mm1400 = sma(preco, 1400)
    mm200 = sma(preco, 200)
    hr30, hr60 = sma(hr, 30), sma(hr, 60)

    # MVRV Z: desvio-padrão do valor de mercado desde o início até cada dia
    z = []
    n = 0; media = 0.0; m2 = 0.0
    for i in range(len(mc)):
        n += 1; delta = mc[i] - media; media += delta / n; m2 += delta * (mc[i] - media)
        dp = math.sqrt(m2 / n) if n > 1 else None
        z.append((mc[i] - rc[i]) / dp if dp and n > 365 else None)

    # RSI mensal: fechamento de cada mês; o mês corrente usa o último preço
    fech = {}
    for d, p in zip(datas, preco): fech[d[:7]] = p
    meses = sorted(fech)
    r_m = dict(zip(meses, rsi([fech[m] for m in meses], 14)))
    # RSI "ao vivo" do dia: troca o fechamento do mês corrente pelo preço do dia
    rsim = []
    idx_mes = {m: i for i, m in enumerate(meses)}
    closes_m = [fech[m] for m in meses]
    for d, p in zip(datas, preco):
        i = idx_mes[d[:7]]
        if i < 15: rsim.append(None); continue
        janela = closes_m[max(0, i-60):i] + [p]
        rsim.append(rsi(janela, 14)[-1])

    fng = fng or {}
    valores = {
        "mm200s": [p / m if m else None for p, m in zip(preco, mm1400)],
        "mayer": [p / m if m else None for p, m in zip(preco, mm200)],
        "mvrv": mvrv,
        "mvrvz": z,
        "rsim": rsim,
        "hash": [a / b if a and b else None for a, b in zip(hr30, hr60)],
        "fng": [fng.get(d) for d in datas],
    }
    def nota(ind, v):
        if v is None: return None
        if ind["id"] == "hash":   # capitulação de mineradores = zona de valor
            return 1 if v < 1.0 else 0
        return faixa(v, ind["cortes"])

    notas = {ind["id"]: [nota(ind, v) for v in valores[ind["id"]]] for ind in INDICADORES}

    # Série semanal (domingo) para o gráfico, desde que a MM de 200 semanas existe
    inicio = next(i for i, v in enumerate(mm1400) if v)
    hist = []
    for i in range(inicio, len(datas)):
        if datetime.fromisoformat(datas[i]).weekday() == 6 or i == len(datas) - 1:
            hist.append([datas[i], round(preco[i], 2)] +
                        [notas[ind["id"]][i] for ind in INDICADORES])

    ult = len(datas) - 1
    atual = []
    for ind in INDICADORES:
        v = valores[ind["id"]][ult]
        # Fear & Greed pode não ter o dia exato: usa o último disponível
        if v is None and ind["id"] == "fng" and fng:
            d_f = max(fng); v = fng[d_f]
        atual.append({k: ind[k] for k in ("id", "nome", "curto", "explica", "fmt", "cortes")} |
                     {"valor": None if v is None else round(v, 3), "nota": nota(ind, v)})

    return {
        "gerado_em": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "data_ref": datas[ult],
        "preco": round(preco[ult], 2),
        "preco_realizado": round(preco_real[ult], 2) if preco_real[ult] else None,
        "mm200s_valor": round(mm1400[ult], 2),
        "mm200d_valor": round(mm200[ult], 2),
        "var_30d": round(preco[ult] / preco[ult - 30] - 1, 4),
        "var_365d": round(preco[ult] / preco[ult - 365] - 1, 4),
        "indicadores": atual,
        "historico_cols": ["data", "preco"] + [ind["id"] for ind in INDICADORES],
        "historico": hist,
        "macro": macro or {},
    }

def cartoes_macro(m):
    """Transforma as séries macro nos cartões que a página mostra."""
    br = lambda v, d=2: f"{v:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    dt = lambda iso: "/".join(reversed(iso.split("-")))
    cfg = [
        ("selic", "Selic", lambda v: f"{br(v)}%", "ao ano (meta)", "Banco Central (SGS 432)",
         "Juro básico do Brasil. Quanto mais alto, mais caro o dinheiro e maior a concorrência com ativos de risco."),
        ("ipca12", "Inflação 12 meses", lambda v: f"{br(v)}%", "IPCA acumulado", "IBGE via Banco Central (SGS 13522)",
         "A meta é 3% com tolerância até 4,5%. Inflação alta corrói o real e reforça a tese de reserva de valor."),
        ("dolar", "Dólar", lambda v: f"R$ {br(v)}", "PTAX venda", "Banco Central (SGS 1)",
         "Bitcoin em reais sobe quando o real perde valor, mesmo com o preço em dólar parado."),
        ("fed", "Juro dos EUA", lambda v: f"{br(v)}%", "Fed funds efetivo, ao ano", "FRED (DFF)",
         "O custo do dólar no mundo. Juro americano em queda costuma ajudar ativos de risco."),
        ("us10y", "Treasury 10 anos", lambda v: f"{br(v)}%", "rendimento", "FRED (DGS10)",
         "Juro longo dos EUA: a referência de 'retorno sem risco' com que o Bitcoin compete."),
    ]
    def var12(serie, passos):
        if len(serie) <= passos: return None
        return (serie[-1]["v"] / serie[-1 - passos]["v"] - 1) * 100
    tri = lambda v: f"US$ {br(v, 1)} tri"
    if m.get("m2"):
        v = var12(m["m2"], 12)
        cfg.append(("m2", "Dinheiro em circulação nos EUA (M2)", lambda x: tri(x / 1000),
                    "em 12 meses: " + (f"{'+' if v >= 0 else ''}{br(v, 1)}%" if v is not None else "sem dado"), "FRED (M2SL)",
                    "Quando a quantidade de dólares cresce, sobra mais dinheiro procurando ativos escassos como o Bitcoin."))
    if m.get("balanco"):
        v = var12(m["balanco"], 52)
        cfg.append(("balanco", "Balanço do Fed", lambda x: tri(x / 1e6),
                    "em 12 meses: " + (f"{'+' if v >= 0 else ''}{br(v, 1)}%" if v is not None else "sem dado"), "FRED (WALCL)",
                    "O Fed imprimindo (balanço subindo) injeta liquidez; enxugando (caindo), retira. O Bitcoin costuma sentir os dois."))
    out = []
    for chave, nome, fmt, un, fonte, leitura in cfg:
        s = m.get(chave)
        if not s: continue
        u = s[-1]
        out.append({"id": chave, "nome": nome, "valor": fmt(u["v"]), "unidade": un,
                    "data": dt(u["d"]), "fonte": fonte, "leitura": leitura})
    return out

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv"); ap.add_argument("--fng"); ap.add_argument("--macro")
    ap.add_argument("--saida", default="dados.json")
    a = ap.parse_args()
    cm = coinmetrics_csv(a.csv) if a.csv else onchain_api()
    try:
        fng = fear_greed(a.fng) if (a.fng or not a.csv) else {}
    except Exception as e:
        print(f"aviso: Fear & Greed falhou: {e}", file=sys.stderr); AVISOS.append(f"fng: {e}"); fng = {}
    if a.macro: macro = json.load(open(a.macro))
    elif not a.csv: macro = macro_api()
    else: macro = {}
    # Fonte fora do ar (o Banco Central às vezes responde 502): mantém a série da última atualização boa
    if isinstance(macro, dict) and not a.csv:
        try:
            velho = json.load(open(a.saida)).get("macro") or {}
        except Exception:
            velho = {}
        for k, v in velho.items():
            if k not in macro and v:
                macro[k] = v
                AVISOS.append(f"{k}: mantida a série anterior (até {v[-1]['d']})")
    dados = calcular(cm, fng, {} if isinstance(macro, list) else macro)
    dados["macro_cards"] = macro if isinstance(macro, list) else cartoes_macro(macro)
    dados["avisos"] = AVISOS
    with open(a.saida, "w") as f:
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
    print(f"ok: {dados['data_ref']} · preço {dados['preco']} · {len(dados['historico'])} semanas")
