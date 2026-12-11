#!/usr/bin/env python3
"""
Sondagem da Coin Metrics Community · Estratégia Bitcoin
Pergunta, uma por uma, se cada métrica candidata a indicador novo está no plano
gratuito, e grava o resultado em painel/sondagem_coinmetrics.json.
Serve para decidir quais indicadores entram no site (Puell, endereços ativos etc.).
Nunca falha: qualquer erro vira uma linha no arquivo.

Uso:
  python scripts/sondar_coinmetrics.py --saida painel/sondagem_coinmetrics.json
"""
import argparse, json, time, urllib.error, urllib.request
from datetime import datetime, timezone

CANDIDATAS = {
    "IssTotUSD": "emissão diária em US$ (base do Puell)",
    "IssTotNtv": "emissão diária em BTC",
    "FeeTotUSD": "taxas pagas no dia em US$",
    "RevUSD": "receita dos mineradores em US$",
    "AdrActCnt": "endereços ativos",
    "TxCnt": "transações por dia",
    "TxTfrValAdjUSD": "valor transferido ajustado em US$ (base do NVT)",
    "NVTAdj": "NVT ajustado",
    "SplyAct1yr": "oferta que se moveu em 1 ano",
    "CapRealUSD": "capitalização realizada",
    "BlkCnt": "blocos por dia",
    "SplyAdrBal1in100K": "endereços com mais de 1/100 mil da oferta",
}
UA = {"User-Agent": "Mozilla/5.0 (sondagem-estrategia-bitcoin)", "Accept": "application/json"}

def sondar(metrica):
    url = ("https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
           f"?assets=btc&metrics={metrica}&frequency=1d&page_size=2&paging_from=end")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            dados = json.loads(r.read().decode("utf-8")).get("data", [])
        if not dados:
            return {"ok": False, "erro": "sem dados"}
        ult = dados[-1]
        return {"ok": True, "data": ult["time"][:10], "valor": ult.get(metrica)}
    except urllib.error.HTTPError as e:
        corpo = e.read().decode("utf-8", "replace")[:200]
        return {"ok": False, "erro": f"HTTP {e.code}: {corpo}"}
    except Exception as e:
        return {"ok": False, "erro": str(e)[:200]}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", default="painel/sondagem_coinmetrics.json")
    a = ap.parse_args()
    res = {}
    for m, desc in CANDIDATAS.items():
        res[m] = {"descricao": desc, **sondar(m)}
        time.sleep(0.8)  # limite da API gratuita: 10 pedidos a cada 6 segundos
    saida = {"gerado_em": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00"),
             "fonte": "Coin Metrics Community API (CC BY-NC 4.0)", "metricas": res}
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)
    print(", ".join(f"{m}: {'ok' if r['ok'] else 'não'}" for m, r in res.items()))
