#!/usr/bin/env python3
"""
Pontos de virada da tendência do bitcoin · Estratégia Bitcoin

Lê o preço semanal (domingos) de painel/bitview.json e procura as datas em que a tendência mudou, com o algoritmo
de segmentação binária do ruptures (custo "clinear": tendência linear contínua no logaritmo do preço, trechos de
pelo menos 8 semanas, penalidade 2). Grava painel/viradas.json com o preço, a reta de cada trecho (ligando uma virada à outra),
as datas de virada e o ritmo de cada trecho em % ao ano.

É uma leitura retrospectiva: a última virada só se confirma semanas depois e pode mudar quando chegam dados novos.
Dado de preço: Bitview (bitview.space), CC BY 4.0.
Uso: pip install ruptures numpy && python scripts/viradas.py --entrada painel/bitview.json --saida painel/viradas.json
"""
import argparse, datetime as dt, json, math, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--entrada", default="painel/bitview.json")
    ap.add_argument("--saida", default="painel/viradas.json")
    ap.add_argument("--desde", default="2012-01-01")
    ap.add_argument("--pen", type=float, default=2.0)
    a = ap.parse_args()
    try:
        import numpy as np, ruptures as rpt
    except ImportError as e:
        print(f"AVISO: falta biblioteca ({e}); {a.saida} não foi alterado", file=sys.stderr); return 0
    j = json.loads((RAIZ / a.entrada).read_text(encoding="utf-8"))
    ch = j.get("chaves") or []
    if "preco" not in ch:
        print("AVISO: sem a série de preço; arquivo mantido", file=sys.stderr); return 0
    ip = ch.index("preco") + 1
    pts = [(r[0], r[ip]) for r in j["serie"] if r[ip] and r[0] >= a.desde and dt.date.fromisoformat(r[0]).weekday() == 6]
    if len(pts) < 200:
        print("AVISO: poucas semanas; arquivo mantido", file=sys.stderr); return 0
    datas = [d for d, _ in pts]; lp = np.log(np.array([p for _, p in pts], dtype=float))
    bk = rpt.Binseg(model="clinear", min_size=8, jump=1).fit(lp.reshape(-1, 1)).predict(pen=a.pen)
    ini = [0] + bk[:-1]
    tend = np.empty_like(lp); trechos = []
    for s, e in zip(ini, bk):
        # reta contínua, como no custo "clinear": liga o fim do trecho anterior ao último ponto deste trecho
        a0 = max(s - 1, 0); x = np.arange(s, e); b1 = (lp[e - 1] - lp[a0]) / max(e - 1 - a0, 1)
        tend[s:e] = lp[a0] + b1 * (x - a0)
        trechos.append({"de": datas[a0], "ate": datas[e - 1], "ao_ano": round((math.exp(b1 * 52) - 1) * 100, 1)})
    viradas = [datas[b - 1] for b in bk[:-1]]
    out = {"feito_em": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
           "metodo": "ruptures Binseg, custo clinear no log do preço semanal, trechos de 8 semanas ou mais, penalidade " + str(a.pen),
           "fonte": "Bitview (bitview.space), CC BY 4.0", "viradas": viradas, "trechos": trechos,
           "serie": [[d, round(float(math.exp(v)), 2), round(float(math.exp(t)), 2)] for d, v, t in zip(datas, lp, tend)]}
    (RAIZ / a.saida).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{a.saida}: {len(datas)} semanas, {len(viradas)} viradas, trecho atual {trechos[-1]['ao_ano']:+.1f}% ao ano desde {trechos[-1]['de']}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
