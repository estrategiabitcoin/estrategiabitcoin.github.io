#!/usr/bin/env python3
"""Macro do mundo para os gráficos (pastas Macro e Mercado tradicional): grava painel/macro.json.

Fonte: FRED (Federal Reserve Bank of St. Louis), só séries de órgãos públicos dos EUA e do BCE:
  CPIAUCSL e CPILFESL  inflação ao consumidor cheia e núcleo (BLS), mensal; o EB calcula a variação em 12 meses
  A191RL1Q225SBEA      PIB real dos EUA, variação anualizada do trimestre (BEA)
  GFDEGDQ188S          dívida federal dos EUA sobre o PIB (Tesouro e Fed de St. Louis), trimestral
  ECBASSETSW           ativos do Banco Central Europeu (BCE), semanal, em milhões de euros
  ECBDFR               juro de depósito do BCE, diário
  DFF                  juro do Fed, diário
  DGS2, DGS10, T10Y2Y  títulos de 2 e 10 anos do Tesouro dos EUA e a diferença (Fed, H.15), diário
  DCOILWTICO           petróleo WTI (EIA), diário
  DEXUSEU              dólares por euro (Fed, H.10), diário
Séries diárias viram semanais (o último valor de cada semana) para o arquivo ficar leve. 10 anos de histórico.

Uso: python scripts/macro_mais.py --saida painel/macro.json
"""
import argparse, json, sys, time
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta

INICIO = date(date.today().year - 10, 1, 1).isoformat()


def semanal(pontos):
    """Último valor de cada semana (segunda a domingo), com a data desse último dia útil."""
    por = {}
    for p in pontos:
        d = date.fromisoformat(p["d"])
        chave = d.isocalendar()[:2]
        por[chave] = p
    return [[p["d"], round(p["v"], 4)] for _, p in sorted(por.items())]


def em_12_meses(pontos):
    """Variação em 12 meses (%) de uma série mensal de índice."""
    por = {p["d"][:7]: p["v"] for p in pontos}
    out = []
    for p in pontos:
        a, m = int(p["d"][:4]), p["d"][5:7]
        antes = por.get(f"{a - 1}-{m}")
        if antes:
            out.append([p["d"], round((p["v"] / antes - 1) * 100, 2)])
    return out


def serie(cod, n=6000):
    """Série do FRED. O FRED recusa (403) pedidos em sequência rápida: pausa antes e tenta de novo com espera maior."""
    time.sleep(4)
    for espera in (20, 60, 120, None):
        try:
            return [p for p in coleta.fred(cod, n) if p["d"] >= INICIO or cod in ("CPIAUCSL", "CPILFESL")]
        except Exception as e:
            if espera is None:
                raise
            print(f"aviso: {cod} recusado ({e}); nova tentativa em {espera}s", file=sys.stderr)
            time.sleep(espera)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", required=True)
    a = ap.parse_args()
    s, avisos = {}, []
    tarefas = {
        "cpi": lambda: [x for x in em_12_meses(serie("CPIAUCSL")) if x[0] >= INICIO],
        "nucleo_cpi": lambda: [x for x in em_12_meses(serie("CPILFESL")) if x[0] >= INICIO],
        "pib_eua": lambda: [[p["d"], p["v"]] for p in serie("A191RL1Q225SBEA")],
        "divida_pib": lambda: [[p["d"], round(p["v"], 2)] for p in serie("GFDEGDQ188S")],
        "bce_balanco": lambda: [[p["d"], p["v"]] for p in serie("ECBASSETSW")],
        "bce_juro": lambda: semanal(serie("ECBDFR")),
        "fed_s": lambda: semanal(serie("DFF")),
        "us2y": lambda: semanal(serie("DGS2")),
        "us10y_s": lambda: semanal(serie("DGS10")),
        "curva": lambda: semanal(serie("T10Y2Y")),
        "petroleo": lambda: semanal(serie("DCOILWTICO")),
        "euro": lambda: semanal(serie("DEXUSEU")),
    }
    try:
        antes = json.load(open(a.saida)).get("series", {})
    except Exception:
        antes = {}
    for chave, fn in tarefas.items():
        try:
            s[chave] = fn()
        except Exception as e:  # uma série fora do ar não derruba o arquivo: fica a da véspera
            print(f"aviso: {chave} falhou: {e}", file=sys.stderr)
            avisos.append(f"{chave}: {e}")
            if antes.get(chave):
                s[chave] = antes[chave]
    # se tudo falhou, mantém o arquivo anterior
    if not any(s.values()):
        print("aviso: nenhuma série veio; arquivo mantido", file=sys.stderr)
        return
    dados = {"feito_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
             "fonte": "FRED (Federal Reserve Bank of St. Louis): séries do Fed, Tesouro, BLS, BEA e EIA dos EUA e do Banco Central Europeu",
             "avisos": avisos, "series": s}
    Path(a.saida).parent.mkdir(parents=True, exist_ok=True)
    with open(a.saida, "w") as f:
        json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
    print(f"ok: {a.saida} ({sum(len(v) for v in s.values())} pontos)")


if __name__ == "__main__":
    main()
