#!/usr/bin/env python3
"""
Arquivo do dia com as séries abertas do Bitview e das stablecoins · Estratégia Bitcoin

Lê a função serie_bitview do Supabase com a chave pública (anon, a mesma de assets/pro/config.js), que devolve
só os níveis abertos e da conta grátis, e grava painel/bitview.json. Assim o visitante carrega os painéis direto
da Cloudflare, sem esperar o banco. O EB Pro continua lendo do banco (tem as séries do nível 3).

Dado on-chain: Bitview (bitview.space), CC BY 4.0. Stablecoins: DefiLlama. Prêmio do USDT: Binance e PTAX.
Uso: python scripts/bitview_json.py --saida painel/bitview.json
"""
import argparse, json, re, sys, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

def config():
    txt = (RAIZ / "assets/pro/config.js").read_text(encoding="utf-8")
    url = re.search(r'SUPABASE_URL:\s*"([^"]+)"', txt).group(1)
    chave = re.search(r'SUPABASE_ANON_KEY:\s*"([^"]+)"', txt).group(1)
    return url, chave

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", default="painel/bitview.json")
    a = ap.parse_args()
    url, chave = config()
    req = urllib.request.Request(url + "/rest/v1/rpc/serie_bitview", data=b"{}", method="POST",
                                 headers={"apikey": chave, "Authorization": "Bearer " + chave,
                                          "Content-Type": "application/json", "User-Agent": "estrategia-bitcoin/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            j = json.loads(r.read().decode("utf-8"))
    except Exception as e:
        print(f"AVISO: serie_bitview falhou ({e}); {a.saida} não foi alterado", file=sys.stderr)
        return 0
    if not j or j.get("pro") or len(j.get("serie") or []) < 500 or not j.get("chaves"):
        print("AVISO: resposta inesperada do serie_bitview; arquivo mantido", file=sys.stderr)
        return 0
    saida = RAIZ / a.saida
    saida.write_text(json.dumps(j, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{a.saida}: {len(j['serie'])} linhas, {len(j['chaves'])} séries, último dia {j['serie'][-1][0]}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
