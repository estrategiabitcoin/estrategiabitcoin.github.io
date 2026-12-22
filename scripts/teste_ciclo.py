#!/usr/bin/env python3
"""Testes de scripts/ciclo.py, sem internet: python3 scripts/teste_ciclo.py (saída esperada: TESTES_OK)."""
import json, math, sys, tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ciclo  # noqa: E402

def igual(a, b, msg):
    if a != b:
        raise AssertionError(f"{msg}: {a!r} != {b!r}")

def perto(a, b, msg, tol=1e-9):
    if a is None or abs(a - b) > tol:
        raise AssertionError(f"{msg}: {a!r} != {b!r}")

def t_media():
    v = [1, 2, 3, None, 5, 6]
    igual(ciclo.media(v, 3, 3)[:3], [None, None, 2.0], "média de 3")
    igual(ciclo.media(v, 3, 3)[3], None, "buraco derruba a média exigente")
    perto(ciclo.media(v, 3, 2)[4], 4.0, "média aceita buraco")

def t_semanais():
    ini = date(2020, 1, 6)  # segunda
    dias = [(ini + timedelta(days=i)).isoformat() for i in range(7 * 30)]
    preco = [100 + i for i in range(len(dias))]                    # só sobe: RSI = 100
    rsi, e21, e55 = ciclo.semanais(dias, preco)
    dom = [i for i, d in enumerate(dias) if date.fromisoformat(d).weekday() == 6]
    igual(rsi[dom[13]], None, "RSI só depois de 14 semanas")
    perto(rsi[dom[14]], 100.0, "RSI de alta contínua")
    igual(rsi[dom[14] + 3], rsi[dom[14]], "valor vale até o domingo seguinte")
    igual(rsi[dom[0] - 1], None, "antes do primeiro domingo não há valor")
    e = None; a = 2.0 / 22
    for k, i in enumerate(dom):
        e = preco[i] if k == 0 else (1 - a) * e + a * preco[i]
    perto(e21[dom[-1]], e, "média exponencial de 21 semanas")
    igual(e55[dom[-1]], None, "55 semanas ainda não existem")
    sobe_desce = [100 + (10 if (i // 7) % 2 else 0) for i in range(len(dias))]
    r2, _, _ = ciclo.semanais(dias, sobe_desce)
    if not 30 < r2[dom[20]] < 70:
        raise AssertionError(f"RSI de vai e vem deveria ficar no meio: {r2[dom[20]]}")

def t_textos():
    igual(ciclo.fmt(-0.2615, "pct"), "−26%", "pct")
    igual(ciclo.fmt(0.049, "pct1"), "+4,9%", "pct1")
    igual(ciclo.fmt(-0.0004, "pct"), "0%", "zero sem sinal")
    igual(ciclo.fmt(0.6612, "vezes"), "0,66×", "vezes")
    igual(ciclo.fmt(27.4, "zero"), "27", "inteiro")
    igual(ciclo.fmt(1234.5, "dois"), "1.234,50", "milhar")
    igual(ciclo.fmt(None, "dois"), "sem dado", "sem dado")
    igual(ciclo.limite_txt("<=", -0.2, "pct"), "−20% ou menos", "limite pct")
    igual(ciclo.limite_txt("<", 0.8, "dois"), "abaixo de 0,8", "limite decimal")
    igual(ciclo.limite_txt(">=", 1.05, "tres"), "1,05 ou mais", "limite 2 casas")
    igual(ciclo.limite_txt(">=", 2, "vezes"), "2× ou mais", "limite vezes")
    igual(ciclo.limite_txt(">", 0, "pct1"), "acima de 0%", "limite zero")

def t_desde_e_episodios():
    est = [None, False, True, True, False, True, True, True]
    igual(ciclo.desde(est, 7), 5, "sequência acesa")
    igual(ciclo.desde(est, 4), 4, "um dia só")
    igual(ciclo.desde(est, 3), 2, "para no buraco ou na troca")
    ini = date(2012, 1, 1)
    dias = [(ini + timedelta(days=i)).isoformat() for i in range(400)]
    n = [0] * 400
    for i in (10, 11, 40, 200, 395):                               # 10-40 juntam (folga 60); 395 é o de agora
        n[i] = 7
    n[41] = 8
    eps = ciclo.episodios(dias, n, 7, dias[-1])
    igual(len(eps), 2, "dois episódios antigos")
    igual((eps[0]["de"], eps[0]["ate"], eps[0]["pico"], eps[0]["dia_pico"]), (dias[10], dias[41], 8, dias[41]), "primeiro episódio")
    igual(eps[1]["de"], dias[200], "segundo episódio")

def api(ini, valores):
    return {"start": (ini - ciclo.BASE).days, "data": valores}

def t_ponta_a_ponta():
    ini = date(2010, 7, 18)
    n = (date(2026, 12, 20) - ini).days + 1
    t = [i / 1461 * 2 * math.pi for i in range(n)]                  # um ciclo a cada 4 anos
    preco = [math.exp(1 + i / 600 + 1.2 * math.sin(x)) for i, x in enumerate(t)]
    real = ciclo.media(preco, 400, 1)
    mvrv = [p / r if r else 1.0 for p, r in zip(preco, real)]
    brutos = {
        "preco": api(ini, preco + [None, None]),                    # dois dias sem preço no fim: saem
        "mvrv": api(ini, mvrv), "puell": api(ini, [0.4 + 2.5 * (1 + math.sin(x)) / 2 for x in t]),
        "hashrate": api(ini, [1e18 * (1 + i / 500) * (1 + 0.05 * math.sin(x * 6)) for i, x in enumerate(t)]),
        "sth_nupl": api(ini, [0.4 * math.sin(x) for x in t]), "lth_nupl": api(ini, [0.3 + 0.6 * math.sin(x) for x in t]),
        "asopr": api(ini, [1 + 0.06 * math.cos(x) for x in t]), "lth_cdd": api(ini, [1 + (5 if (i // 30) % 40 == 0 else 0) for i in range(n)]),
    }
    with tempfile.TemporaryDirectory() as pasta:
        for k, s in ciclo.SERIES.items():
            Path(pasta, s + ".json").write_text(json.dumps(brutos[k]))
        lidos = {k: ciclo.baixar(s, pasta) for k, s in ciclo.SERIES.items()}
    dias, cols = ciclo.calendario(lidos, date(2027, 1, 1))
    igual(dias[-1], "2026-12-20", "último dia é o último com preço")
    out = ciclo.montar(dias, cols, datetime(2026, 12, 20, tzinfo=timezone.utc))
    igual([L["id"] for L in out["listas"]], ["fundo", "topo", "rec"], "três listas")
    for L in out["listas"]:
        igual(L["total"], 8, "oito sinais")
        igual(L["acesas"], sum(1 for c in L["condicoes"] if c["acesa"]), "contagem confere com os sinais")
        for c in L["condicoes"]:
            for k in ("nome", "indicador", "limite", "metrica", "valor_txt", "explica", "desde", "data"):
                if not c.get(k):
                    raise AssertionError(f"{L['id']}/{c['id']} sem {k}")
            if not 0 <= c["freq"] <= 100:
                raise AssertionError("freq fora de 0 a 100")
    s = out["serie"]
    igual(s[0][0], ciclo.HIST_DE, "histórico começa no primeiro domingo com Puell")
    igual(len(s), (date(2026, 12, 20) - date.fromisoformat(ciclo.HIST_DE)).days + 1, "dia a dia desde o começo")
    for r in s:
        for j in range(3):
            if r[2 + j] is not None and bin(r[5 + j]).count("1") != r[2 + j]:
                raise AssertionError(f"bits não batem com a contagem em {r[0]}")
    ult = s[-1]
    igual([ult[2], ult[3], ult[4]], [L["acesas"] for L in out["listas"]], "último dia da série = leitura do dia")
    if not any(r[3] >= 4 for r in s) or not any(r[2] >= 5 for r in s):
        raise AssertionError("o ciclo sintético deveria acender topo e fundo")

def t_sinais_bem_formados():
    vistos = set()
    for L in ciclo.LISTAS:
        igual(len(L["sinais"]), 8, f"{L['id']} com oito sinais")
        for s in L["sinais"]:
            igual(len(s), 9, f"{L['id']}/{s[0]} com nove campos")
            if s[2] not in ciclo.OPS:
                raise AssertionError(f"operador {s[2]}")
            if (L["id"], s[0]) in vistos:
                raise AssertionError(f"id repetido {s[0]}")
            vistos.add((L["id"], s[0]))

for t in (t_media, t_semanais, t_textos, t_desde_e_episodios, t_sinais_bem_formados, t_ponta_a_ponta):
    t()
print("TESTES_OK")
