#!/usr/bin/env python3
"""
Painel Brasil · Estratégia Bitcoin
Grava ferramentas/painel_brasil.json, que a página /brasil/ lê.

  premio   Prêmio Brasil diário: preço de fechamento do BTC no Mercado Bitcoin (R$)
           dividido pelo preço global (Bitview, US$) × dólar PTAX de venda do dia, menos 1, em %.
  reais    preço diário do BTC em reais (Bitview × PTAX) e a máxima histórica em reais até cada dia.
  mensal   para o comparador "Bitcoin × investimentos": fechamento do BTC em US$ e em R$ no
           fim de cada mês e o rendimento mensal de CDI, Selic, poupança e IPCA.
  hoje     Selic meta, IPCA de 12 meses, juro real e a última PTAX.

Uso:
  python scripts/painel_brasil.py --saida ferramentas/painel_brasil.json
  python scripts/painel_brasil.py --saida x.json --teste pasta_com_fixtures   (sem internet)

Fontes (gratuitas, sem chave):
  Bitview             /api/series/price_close    fechamento diário em US$ (00:00 UTC), CC BY 4.0
  Mercado Bitcoin     /api/v4/candles BTC-BRL    fechamento diário em R$ (00:00 UTC)
  Banco Central, SGS  1 (PTAX venda, diária), 3696 (dólar venda, fim de mês), 4391 (CDI no mês),
                      4390 (Selic no mês), 7828 (poupança no mês), 433 (IPCA no mês), 432 (Selic meta)
Se uma parte falhar, o script mantém aquela parte do arquivo anterior e registra um aviso.
"""
import argparse, json, sys, time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta

INICIO_MENSAL = "2015-08"      # mesmo início de antes (série original começava em 20/07/2015)
INICIO_PREMIO = "2020-01-01"
AVISOS = []
TESTE = None                   # pasta de fixtures (modo teste)


def fixture(nome):
    return json.load(open(Path(TESTE) / nome))


def iso(ts):
    return datetime.fromtimestamp(int(ts), tz=timezone.utc).strftime("%Y-%m-%d")


def fechados(d):
    """Só dias já encerrados: a vela de hoje (UTC) ainda está aberta."""
    hoje = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return {k: v for k, v in d.items() if k < hoje}


# ---------------------------------------------------------------- preços
def global_diario(desde="2015-07-20"):
    """{data: fechamento em US$}. Preço do Bitview (bitview.space), CC BY 4.0, uso comercial com crédito:
    desde 2015 estimado pela própria blockchain, sem ler corretora. Índice day1: 0 = 2009-01-01."""
    if TESTE:
        arr = fixture("bitview_preco.json")
    else:
        ini = (date.fromisoformat(desde) - date(2009, 1, 1)).days
        arr = coleta.get(coleta.BV + f"price_close/day1?start={ini}")
    base = date(2009, 1, 1) + timedelta(days=int(arr["start"]))
    out = {(base + timedelta(days=k)).isoformat(): float(v) for k, v in enumerate(arr["data"]) if v}
    out = fechados(out)
    if len(out) < (50 if TESTE else 1000):
        raise ValueError(f"poucos dias do Bitview ({len(out)})")
    return out


def mercado_bitcoin_diario():
    """{data: fechamento em R$}."""
    if TESTE:
        j = fixture("mercadobitcoin.json")
    else:
        agora = int(datetime.now(timezone.utc).timestamp())
        j = coleta.get("https://api.mercadobitcoin.net/api/v4/candles?symbol=BTC-BRL"
                       f"&resolution=1d&countback=5000&to={agora}")
    out = fechados({iso(t): float(c) for t, c in zip(j["t"], j["c"])})
    if len(out) < (50 if TESTE else 500):
        raise ValueError(f"poucos dias do Mercado Bitcoin ({len(out)})")
    return out


# ---------------------------------------------------------------- Banco Central
def sgs(serie, inicio=None, fim=None):
    """[(data ISO, valor)] de uma série do SGS. Séries diárias aceitam no máximo 10 anos por pedido,
    então o período vai em blocos de 5 anos."""
    if TESTE:
        arr = fixture(f"sgs_{serie}.json")
    else:
        if inicio is None:
            arr = coleta.get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{serie}/dados/ultimos/1?formato=json")
        else:
            arr, a = [], datetime.strptime(inicio, "%Y-%m-%d").date()
            f = fim or date.today()
            while a <= f:
                b = min(date(a.year + 5, a.month, 1) - timedelta(days=1), f)
                arr += coleta.get(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{serie}/dados?formato=json"
                                  f"&dataInicial={a:%d/%m/%Y}&dataFinal={b:%d/%m/%Y}")
                a = b + timedelta(days=1)
    out = []
    for x in arr:
        try:
            out.append((datetime.strptime(x["data"], "%d/%m/%Y").strftime("%Y-%m-%d"), float(x["valor"])))
        except (KeyError, ValueError):
            continue
    out.sort()
    return out


def mensal_sgs(serie, inicio):
    """{AAAA-MM: valor} de uma série mensal."""
    return {d[:7]: v for d, v in sgs(serie, inicio + "-01")}


# ---------------------------------------------------------------- partes do arquivo
def parte_premio(cb, mb, ptax):
    """Prêmio diário em %. Fim de semana e feriado usam a última PTAX publicada."""
    pt = dict(ptax)
    datas_pt = sorted(pt)
    linhas, j, ult = [], 0, None
    for d in sorted(mb):
        if d < INICIO_PREMIO or d not in cb:
            continue
        while j < len(datas_pt) and datas_pt[j] <= d:
            ult = pt[datas_pt[j]]; j += 1
        if ult is None:
            continue
        glob = cb[d] * ult
        linhas.append([d, round(mb[d]), round(cb[d], 2), round(ult, 4), round((mb[d] / glob - 1) * 100, 3)])
    if len(linhas) < (20 if TESTE else 300):
        raise ValueError(f"série do prêmio curta ({len(linhas)})")
    return {"cols": ["d", "mb_brl", "global_usd", "ptax", "premio_pct"], "linhas": linhas,
            "nota": "Fechamento diário às 21h de Brasília (00:00 UTC). A PTAX é do mesmo dia, das 13h, e o dólar anda entre os dois horários: por isso o gráfico mostra também a mediana de 30 dias."}


def mediana(v):
    v = sorted(v); n = len(v)
    return None if not n else (v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2)


def quantil(v, q):
    b = sorted(x for x in v if x is not None)
    if not b: return None
    i = (len(b) - 1) * q; lo, hi = int(i), min(int(i) + 1, len(b) - 1)
    return b[lo] + (b[hi] - b[lo]) * (i - lo)


DIAS_PUBLICOS = 45


def premio_publico(p):
    """Histórico do Prêmio Brasil é do EB Pro (14/12/2026): o arquivo público leva só os últimos 45 dias
    e um resumo (mediana de 30 dias de hoje e a faixa normal, p10 a p90, calculada sobre todo o histórico).
    O Supabase guarda o histórico (coletar_premio lê estes 45 dias duas vezes por dia)."""
    if not p or not p.get("linhas"):
        return p
    L = p["linhas"]
    if "resumo" in p and len(L) <= DIAS_PUBLICOS:   # já é a versão pública (veio da versão anterior)
        return p
    ps = [r[4] for r in L]
    m30 = [mediana(ps[max(0, i - 29):i + 1]) if i >= 9 else None for i in range(len(ps))]
    ms = [x for x in m30 if x is not None]
    resumo = {"d": L[-1][0], "desde": L[0][0], "m30": round(m30[-1], 3) if m30[-1] is not None else None,
              "p10": round(quantil(ms, .1), 3), "p90": round(quantil(ms, .9), 3), "dias": len(L)}
    return {"cols": p["cols"], "linhas": L[-DIAS_PUBLICOS:], "resumo": resumo,
            "nota": "Prévia grátis: os últimos 45 dias. O histórico diário desde 2020 é do EB Pro."}


def parte_mensal(cb, ptax):
    ini = INICIO_MENSAL
    cdi, selic, poup, ipca, usd = (mensal_sgs(s, ini) for s in (4391, 4390, 7828, 433, 3696))
    fech = {}
    for d in sorted(cb):                       # último fechamento de cada mês
        fech[d[:7]] = (d, cb[d])
    pt_ult = ptax[-1] if ptax else None
    linhas = []
    for m in sorted(fech):
        if m < ini:
            continue
        d, p = fech[m]
        dol = usd.get(m)
        if dol is None and pt_ult and (pt_ult[0][:7] >= m or m == max(fech)):
            dol = pt_ult[1]                    # mês corrente: a série de fim de mês ainda não saiu (nem a PTAX, se o mês começa em feriado)
        linhas.append([m, round(p, 2), dol and round(dol, 4), dol and round(p * dol),
                       cdi.get(m), selic.get(m), poup.get(m), ipca.get(m)])
    if len(linhas) < (3 if TESTE else 100):
        raise ValueError(f"série mensal curta ({len(linhas)})")
    if linhas[-1][3] is None:                  # sem PTAX (Banco Central fora do ar): a calculadora não pode receber o mês sem preço em reais
        raise ValueError("mês corrente sem preço em reais")
    ult = fech[max(fech)][0]
    return {"cols": ["m", "btc_usd", "dolar", "btc_brl", "cdi", "selic", "poupanca", "ipca"],
            "linhas": linhas, "ultimo_preco": ult,
            "nota": "BTC: último fechamento diário do mês (Bitview, estimado pela blockchain) × dólar de venda do fim do mês (no mês corrente, a última PTAX). CDI, Selic e poupança: rendimento no mês; no mês corrente, parcial. IPCA: variação no mês, publicada pelo IBGE no mês seguinte."}


def parte_reais(cb, ptax):
    """Bitcoin em reais todo dia (fechamento do Bitview × última PTAX até o dia) e a máxima em reais até ali."""
    pt = dict(ptax); datas_pt = sorted(pt)
    linhas, j, ult, topo = [], 0, None, 0.0
    for d in sorted(cb):
        while j < len(datas_pt) and datas_pt[j] <= d:
            ult = pt[datas_pt[j]]; j += 1
        if ult is None:
            continue
        v = cb[d] * ult
        topo = max(topo, v)
        linhas.append([d, round(v), round(topo)])
    if len(linhas) < (20 if TESTE else 1000):
        raise ValueError(f"série em reais curta ({len(linhas)})")
    return {"cols": ["d", "btc_brl", "max_brl"], "linhas": linhas,
            "nota": "Fechamento diário do Bitview (00:00 UTC) × PTAX de venda do dia (ou a última publicada). Máxima contada desde dez/2016."}


def parte_hoje(ptax):
    meta = sgs(432)
    ip = sgs(433, (date.today().replace(day=1) - timedelta(days=430)).strftime("%Y-%m-01"))
    ip12 = ip[-12:]
    acum = 1.0
    for _, v in ip12:
        acum *= 1 + v / 100
    ipca12 = (acum - 1) * 100
    s = meta[-1][1]
    real = ((1 + s / 100) / acum - 1) * 100
    return {"selic_meta": s, "ipca_12m": round(ipca12, 2), "ipca_ate": ip12[-1][0][:7],
            "juro_real": round(real, 2), "ptax": ptax[-1][1] if ptax else None,
            "ptax_data": ptax[-1][0] if ptax else None}


def anterior(p):
    try:
        return json.load(open(p))
    except Exception:
        return {}


def main():
    global TESTE
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", default="ferramentas/painel_brasil.json")
    ap.add_argument("--teste")
    a = ap.parse_args()
    TESTE = a.teste
    saida = Path(a.saida); saida.parent.mkdir(parents=True, exist_ok=True)
    velho = anterior(saida)
    agora = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00")
    out = {"gerado_em": agora}

    def tentar(nome, f):
        try:
            return f()
        except Exception as e:
            AVISOS.append(f"{nome}: {e}; mantida a versão anterior")
            return velho.get(nome)

    cb = tentar("_global", global_diario) or {}
    mb = tentar("_mb", mercado_bitcoin_diario) or {}
    ptax = tentar("_ptax", lambda: sgs(1, "2016-12-01")) or []
    out["hoje"] = tentar("hoje", lambda: parte_hoje(ptax))
    out["premio"] = premio_publico(tentar("premio", lambda: parte_premio(cb, mb, ptax)))
    out["mensal"] = tentar("mensal", lambda: parte_mensal(cb, ptax))
    out["reais"] = tentar("reais", lambda: parte_reais(cb, ptax))
    out["fontes"] = ("Bitview (bitview.space, CC BY 4.0: BTC-USD diário estimado pela blockchain), Mercado Bitcoin (BTC-BRL diário) e Banco Central do "
                     "Brasil, SGS: PTAX (1), dólar fim de mês (3696), CDI (4391), Selic (4390), poupança (7828), "
                     "IPCA (433) e Selic meta (432).")
    out["avisos"] = [f"{agora[:10]}: {x}" for x in AVISOS]
    json.dump(out, open(saida, "w"), ensure_ascii=False, separators=(",", ":"))
    p, m = out.get("premio") or {}, out.get("mensal") or {}
    print(f"painel_brasil.json: prêmio {len(p.get('linhas', []))} dias, mensal {len(m.get('linhas', []))} meses")
    for x in AVISOS:
        print("AVISO", x)


if __name__ == "__main__":
    main()
