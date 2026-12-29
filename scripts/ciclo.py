#!/usr/bin/env python3
"""Ciclo do bitcoin: sinais de fundo, de topo e de recuperação (página /ciclo/).

Três listas de oito sinais feitos com indicadores públicos do ciclo. Cada sinal acende quando o indicador passa do
limite; a página mostra quantos estão acesos hoje (aberto) e o histórico desde 2011 (EB Pro). Nenhum sinal sozinho
marca topo ou fundo: a leitura é quantos acendem juntos. Conteúdo educacional, sem recomendação.

Dado: Bitview (bitview.space), CC BY 4.0, diário desde 2010. As contas e os limites são do EB: limites clássicos
quando existem (MVRV 1 e 3 da Escala de Richter, Mayer 0,8 e 2,4, Puell 0,5, RSI 80, Pi Cycle, Hash Ribbons) e,
nos outros, escolhidos olhando os ciclos de 2011 a 2025. Cada sinal diz em quantos % dos dias acendeu desde 2012.
Médias semanais (RSI e médias exponenciais de 21 e 55 semanas): semana de segunda a domingo, só semanas fechadas,
mesma conta de supabase/migrations/20261219020000_tecnicos.sql.

Grava painel/ciclo.json:
  listas: [{id, nome, pergunta, acesas, com_dado, total, condicoes:[...], episodios:[...]}]
    condição: {id, nome, indicador, limite, metrica, valor, valor_txt, acesa, desde, data, freq, explica}
    episódios (para o EB Pro): períodos desde 2011 com tantos sinais acesos quanto hoje (só quando há 4 ou mais);
    episodios_perto: o mesmo com um sinal a menos
  cols, serie: [dia, preço, fundo, topo, recuperação, bits do fundo, bits do topo, bits da recuperação]
    dia a dia desde HIST_DE; bit i = sinal i da lista aceso.

Uso: python3 scripts/ciclo.py --saida painel/ciclo.json
     python3 scripts/ciclo.py --saida /tmp/ciclo.json --teste pasta   (lê <série>.json da pasta, sem internet)
Se o Bitview falhar, o script para com erro e o arquivo anterior fica no ar.
Testes: python3 scripts/teste_ciclo.py
"""
import argparse, json, math, sys, time, urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

BV = "https://bitview.space/api/series/"
UA = {"User-Agent": "Mozilla/5.0 (ciclo-estrategia-bitcoin)", "Accept": "application/json"}
BASE = date(2009, 1, 1)          # índice day1 do Bitview: 0 = 2009-01-01
INICIO = "2010-07-18"            # mesmo começo do preço no resto do site
HIST_DE = "2011-09-04"           # primeiro domingo com o Puell (365 dias de emissão)
FREQ_DE = "2012-01-01"           # base do "acende em X% dos dias"
SERIES = {"preco": "price_close", "mvrv": "mvrv", "puell": "puell_multiple", "hashrate": "hashrate",
          "sth_nupl": "sth_nupl", "lth_nupl": "lth_nupl", "asopr": "adjusted_sopr_24h",
          "lth_cdd": "lth_coindays_destroyed_sum_24h"}

# ------------------------------------------------------------------ sinais
# (id, indicador do dia, operador, limite, formato, métrica em /graficos/, nome, indicador por extenso, explicação)
LISTAS = [
    {"id": "fundo", "nome": "Sinais de fundo", "pergunta": "O mercado está barato e machucado?", "sinais": [
        ("mvrv", "mvrv", "<", 1, "dois", "mvrv", "Preço abaixo do custo médio de toda a oferta", "MVRV (preço ÷ preço realizado)",
         "O preço realizado é o custo médio de todas as moedas, pelo preço do dia em que cada uma se mexeu pela última vez. Abaixo dele, o detentor médio está no prejuízo: é a zona de acumulação da Escala de Richter."),
        ("mm200s", "r200s", "<", 1, "vezes", "mm200s", "Preço abaixo da média de 200 semanas", "Preço ÷ média de 200 semanas",
         "A média de 200 semanas cobre cerca de um ciclo inteiro. Nos fundos de 2015, 2018 e 2022, o preço encostou nela ou passou para baixo."),
        ("mayer", "mayer", "<", 0.8, "dois", "mayer", "Preço muito abaixo da média de 200 dias", "Múltiplo de Mayer (preço ÷ média de 200 dias)",
         "Abaixo de 0,8, o preço está pelo menos 20% abaixo da tendência dos últimos 200 dias, o que só acontece em quedas longas."),
        ("puell", "puell", "<", 0.5, "dois", "puell", "Receita dos mineradores espremida", "Puell Multiple (emissão do dia em dólar ÷ média de 1 ano)",
         "Abaixo de 0,5, os mineradores recebem pela emissão menos da metade do normal do último ano. Os menos eficientes desligam ou vendem reservas."),
        ("sth", "sth_nupl", "<=", -0.20, "pct", "nupl-coortes", "Novatos no prejuízo forte", "NUPL de curto prazo (moedas com menos de 155 dias)",
         "Lucro ou prejuízo não realizado de quem comprou nos últimos 155 dias, como parte do valor dessas moedas. Em −20% ou menos, os novatos estão bem no vermelho e costumam vender com medo."),
        ("lth", "lth_nupl", "<", 0, "pct", "nupl-coortes", "Até os antigos no prejuízo", "NUPL de longo prazo (moedas com 155 dias ou mais)",
         "Quando até quem segura há mais de 155 dias está no prejuízo, a queda já pegou compras de meses atrás. Aconteceu perto dos fundos mais fundos."),
        ("asopr", "asopr28", "<", 0.98, "tres", "asopr", "Vendas com prejuízo por semanas", "aSOPR, média de 4 semanas",
         "O aSOPR compara o preço de venda com o de compra das moedas que se mexeram. Abaixo de 1, quem vende está no prejuízo; na média de 4 semanas abaixo de 0,98, isso dura semanas: é a capitulação."),
        ("ribbon", "ribbon", "<", 1, "tres", "hashrate", "Mineradores sob pressão (Hash Ribbons)", "Hashrate: média de 30 dias ÷ média de 60 dias",
         "Quando a média de 30 dias do hashrate cai abaixo da de 60, máquinas estão sendo desligadas: os mineradores estão capitulando."),
    ]},
    {"id": "topo", "nome": "Sinais de topo", "pergunta": "O mercado está caro e eufórico?", "sinais": [
        ("mvrv", "mvrv", ">=", 3, "dois", "mvrv", "Preço 3 vezes o custo médio de toda a oferta", "MVRV (preço ÷ preço realizado)",
         "Com o MVRV em 3 ou mais, o detentor médio tem o triplo do que pagou: é a zona de euforia da Escala de Richter, onde os ciclos passados fizeram topo."),
        ("sth", "sth_nupl", ">=", 0.25, "pct", "nupl-coortes", "Novatos com lucro alto", "NUPL de curto prazo (moedas com menos de 155 dias)",
         "Quem comprou nos últimos 155 dias com lucro não realizado de 25% ou mais tende a realizar. Nos topos, os novatos estavam muito no verde."),
        ("asopr", "asopr28", ">=", 1.05, "tres", "asopr", "Vendas com lucro alto por semanas", "aSOPR, média de 4 semanas",
         "Na média de 4 semanas, as moedas vendidas saem com 5% ou mais de lucro sobre o preço de compra: o mercado está realizando lucro sem parar."),
        ("cdd", "lthcdd", ">=", 2, "vezes", "cdd", "Moedas antigas voltando a circular", "Dias-moeda destruídos do longo prazo: média de 4 semanas ÷ média de 1 ano",
         "Quando moedas paradas há muito tempo se mexem, quem segura há anos está vendendo. O dobro do normal do último ano apareceu perto de todos os topos, mas também aparece em quedas fortes, quando antigos desistem: por isso vale junto com os outros sinais."),
        ("mayer", "mayer", ">=", 2.4, "dois", "mayer", "Preço muito acima da média de 200 dias", "Múltiplo de Mayer (preço ÷ média de 200 dias)",
         "Com o preço 2,4 vezes a média de 200 dias ou mais, a alta ficou esticada demais para a tendência. Limite do próprio Trace Mayer."),
        ("puell", "puell", ">=", 2.5, "dois", "puell", "Receita dos mineradores muito acima do normal", "Puell Multiple (emissão do dia em dólar ÷ média de 1 ano)",
         "Com a receita da emissão 2,5 vezes a média do ano, os mineradores têm folga para vender o que mineram: mais oferta chega ao mercado."),
        ("rsi", "rsi", ">=", 80, "zero", "rsi", "Alta rápida demais", "RSI semanal (14 semanas)",
         "O RSI compara o tamanho das altas com o das quedas recentes. Em 80 ou mais no semanal, o preço subiu rápido demais para o próprio ritmo."),
        ("pi", "pi", ">=", 1, "dois", "pi", "Pi Cycle Top cruzado", "Média de 111 dias ÷ dobro da média de 350 dias",
         "Quando a média de 111 dias cruza acima do dobro da média de 350 dias, o indicador marcou os topos de 2013, 2017 e abril de 2021 com poucos dias de diferença."),
    ]},
    {"id": "rec", "nome": "Sinais de recuperação", "pergunta": "A saída do mercado de baixa está se confirmando?", "sinais": [
        ("mvrv", "mvrv", ">", 1, "dois", "mvrv", "Preço de volta acima do custo médio de toda a oferta", "MVRV (preço ÷ preço realizado)",
         "Com o MVRV acima de 1, o detentor médio voltou ao lucro."),
        ("sth", "sth_nupl", ">", 0, "pct", "nupl-coortes", "Novatos de volta ao lucro", "NUPL de curto prazo (moedas com menos de 155 dias)",
         "O preço passou do custo médio de quem comprou nos últimos 155 dias. Nas quedas, esse custo vira resistência; quando o preço fica acima dele, vira suporte."),
        ("mayer", "mayer", ">", 1, "dois", "mayer", "Preço acima da média de 200 dias", "Múltiplo de Mayer (preço ÷ média de 200 dias)",
         "O preço voltou para cima da tendência dos últimos 200 dias."),
        ("mm200d", "mm200d_var", ">", 0, "pct1", "medias-moveis", "Média de 200 dias subindo", "Variação da média de 200 dias em 4 semanas",
         "Não basta o preço passar da média: a própria média de 200 dias precisa virar para cima, sinal de que a tendência mudou."),
        ("mm200s", "r200s", ">", 1, "vezes", "mm200s", "Preço acima da média de 200 semanas", "Preço ÷ média de 200 semanas",
         "O preço voltou para cima da média de cerca de um ciclo inteiro."),
        ("ribbon", "ribbon", ">", 1, "tres", "hashrate", "Hashrate se recuperando", "Hashrate: média de 30 dias ÷ média de 60 dias",
         "A média de 30 dias do hashrate voltou para cima da de 60: os mineradores religaram as máquinas. É a saída da capitulação nas Hash Ribbons."),
        ("asopr", "asopr28", ">", 1, "tres", "asopr", "Vendas de volta ao lucro", "aSOPR, média de 4 semanas",
         "Na média de 4 semanas, as moedas voltaram a mudar de mãos com lucro."),
        ("ema", "ema", ">", 1, "tres", "medias-21-55", "Médias semanais em alta", "Média exponencial de 21 semanas ÷ de 55 semanas",
         "A média de 21 semanas cruzou para cima da de 55. Chega atrasado de propósito: confirma a alta, não antecipa."),
    ]},
]

# ------------------------------------------------------------------ dado
def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))

def baixar(serie, pasta=None):
    if pasta:
        return json.loads((Path(pasta) / f"{serie}.json").read_text(encoding="utf-8"))
    for t in range(3):
        try:
            return get(BV + serie + "/day1?start=0")
        except Exception:
            if t == 2:
                raise
            time.sleep(5 * (t + 1))

def calendario(brutos, hoje):
    """{chave: {"start": i, "data": [...]}} -> (dias ISO, {chave: lista alinhada com os dias}); só do INICIO até hoje."""
    ini = (date.fromisoformat(INICIO) - BASE).days
    fim = min(max(int(j["start"]) + len(j["data"]) for j in brutos.values()) - 1, (hoje - BASE).days)
    n = fim - ini + 1
    if n < 400:
        raise RuntimeError("Bitview: série curta demais")
    dias = [(BASE + timedelta(days=ini + i)).isoformat() for i in range(n)]
    cols = {}
    for k, j in brutos.items():
        v = [None] * n
        s = int(j["start"])
        for i, x in enumerate(j["data"]):
            p = s + i - ini
            if 0 <= p < n and isinstance(x, (int, float)) and math.isfinite(x):
                v[p] = float(x)
        cols[k] = v
    cols["preco"] = [x if x is not None and x > 0 else None for x in cols["preco"]]
    while dias and cols["preco"][-1] is None:          # o último dia é o último com preço
        dias.pop()
        for k in cols:
            cols[k].pop()
    if dias and dias[-1] >= hoje.isoformat() and "puell" in cols:
        cols["puell"][-1] = None                       # emissão parcial: o Puell só vale com o dia (UTC) fechado
    return dias, cols

# ------------------------------------------------------------------ contas
def media(v, n, minimo=None):
    """Média das últimas n posições (dias); aceita até 10% sem dado."""
    minimo = minimo or math.ceil(n * 0.9)
    out, s, q = [None] * len(v), 0.0, 0
    for i, x in enumerate(v):
        if x is not None:
            s += x; q += 1
        if i >= n and v[i - n] is not None:
            s -= v[i - n]; q -= 1
        if i >= n - 1 and q >= minimo:
            out[i] = s / q
    return out

def razao(a, b):
    return [x / y if x is not None and y else None for x, y in zip(a, b)]

def semanais(dias, preco):
    """RSI de 14 semanas (Wilder) e médias exponenciais de 21 e 55 semanas, como em calcular_tecnicos() no Supabase:
    semana de segunda a domingo, fechamento = preço do domingo, só semanas fechadas. O valor vale do domingo até o
    sábado seguinte (e no domingo seguinte, se a semana ainda não fechou). Devolve (rsi, ema21, ema55) por dia."""
    n = len(dias)
    rsi, e21s, e55s = [None] * n, [None] * n, [None] * n
    dom = [i for i in range(n) if date.fromisoformat(dias[i]).weekday() == 6 and preco[i] is not None]
    a21, a55 = 2.0 / 22, 2.0 / 56
    e21 = e55 = mg = mp = cprev = None
    marcas = []
    for k, i in enumerate(dom):
        c = preco[i]
        if k == 0:
            e21 = e55 = c
        else:
            e21 = (1 - a21) * e21 + a21 * c
            e55 = (1 - a55) * e55 + a55 * c
            g, p = max(c - cprev, 0), max(cprev - c, 0)
            if k == 1:
                mg, mp = g, p
            else:
                mg, mp = (13 * mg + g) / 14, (13 * mp + p) / 14
        r = (100.0 if mp == 0 else 100 - 100 / (1 + mg / mp)) if k >= 14 else None
        marcas.append((i, r, e21 if k >= 21 else None, e55 if k >= 55 else None))
        cprev = c
    for j, (i, r, a, b) in enumerate(marcas):
        ate = min(n, i + 14) if j + 1 >= len(marcas) else marcas[j + 1][0]
        for t in range(i, ate):
            rsi[t], e21s[t], e55s[t] = r, a, b
    return rsi, e21s, e55s

def indicadores(dias, c):
    """Os indicadores do dia usados pelos sinais, todos alinhados com dias."""
    p = c["preco"]
    mm200 = media(p, 200, 200)
    mm1400 = media(p, 1400)
    mm111, mm350 = media(p, 111), media(p, 350)
    rsi, e21, e55 = semanais(dias, p)
    h30, h60 = media(c["hashrate"], 30, 27), media(c["hashrate"], 60, 54)
    cdd28, cdd365 = media(c["lth_cdd"], 28, 25), media(c["lth_cdd"], 365, 330)
    var200 = [None] * len(p)
    for i in range(28, len(p)):
        if mm200[i] and mm200[i - 28]:
            var200[i] = mm200[i] / mm200[i - 28] - 1
    return {
        "preco": p, "mvrv": c["mvrv"], "puell": c["puell"], "sth_nupl": c["sth_nupl"], "lth_nupl": c["lth_nupl"],
        "mayer": razao(p, mm200), "r200s": razao(p, mm1400), "mm200d_var": var200,
        "pi": [a / (2 * b) if a is not None and b else None for a, b in zip(mm111, mm350)],
        "asopr28": media(c["asopr"], 28, 25), "lthcdd": razao(cdd28, cdd365), "ribbon": razao(h30, h60),
        "rsi": rsi, "ema": razao(e21, e55),
    }

OPS = {"<": lambda v, l: v < l, "<=": lambda v, l: v <= l, ">": lambda v, l: v > l, ">=": lambda v, l: v >= l}

def acesos(ind, sinal):
    """Lista por dia: True (aceso), False (apagado) ou None (sem dado)."""
    _, chave, op, lim = sinal[:4]
    f = OPS[op]
    return [None if v is None else f(v, lim) for v in ind[chave]]

def ultimo(v, ate, folga=3):
    """Último valor até a posição ate, com no máximo folga dias de atraso: (posição, valor) ou (None, None)."""
    for i in range(ate, max(-1, ate - folga - 1), -1):
        if v[i] is not None:
            return i, v[i]
    return None, None

def desde(estado, i):
    """Primeiro dia da sequência atual (mesmo estado, sem buraco) que termina na posição i."""
    j = i
    while j > 0 and estado[j - 1] is not None and estado[j - 1] == estado[i]:
        j -= 1
    return j

# ------------------------------------------------------------------ textos
def num(v, casas):
    s = f"{abs(v):,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("−" if v < 0 and round(abs(v), casas) > 0 else "") + s

def fmt(v, tipo):
    if v is None:
        return "sem dado"
    if tipo == "pct":
        return num(v * 100, 0) + "%"
    if tipo == "pct1":
        return ("+" if v > 0 else "") + num(v * 100, 1) + "%"
    if tipo == "vezes":
        return num(v, 2) + "×"
    if tipo == "tres":
        return num(v, 3)
    if tipo == "zero":
        return num(v, 0)
    return num(v, 2)

def limite_txt(op, lim, tipo):
    if tipo in ("pct", "pct1"):
        t = num(lim * 100, 0) + "%"
    else:
        casas = 0 if lim == int(lim) else 1 if round(lim, 1) == lim else 2
        t = num(lim, casas) + ("×" if tipo == "vezes" else "")
    return {"<": "abaixo de ", "<=": "", ">": "acima de ", ">=": ""}[op] + t + {"<=": " ou menos", ">=": " ou mais"}.get(op, "")

# ------------------------------------------------------------------ montagem
def episodios(dias, n, k, ate_dia, folga=60):
    """Períodos (desde HIST_DE) com k ou mais sinais acesos, juntando os que ficam a até folga dias um do outro.
    Não conta o período que chega aos últimos folga dias (é o de agora)."""
    eps = []
    for i, d in enumerate(dias):
        if d < HIST_DE or n[i] is None or n[i] < k:
            continue
        if eps and (date.fromisoformat(d) - date.fromisoformat(eps[-1]["ate"])).days <= folga:
            e = eps[-1]; e["ate"] = d
            if n[i] > e["pico"]:
                e["pico"], e["dia_pico"] = n[i], d
        else:
            eps.append({"de": d, "ate": d, "pico": n[i], "dia_pico": d})
    limite = (date.fromisoformat(ate_dia) - timedelta(days=folga)).isoformat()
    return [e for e in eps if e["ate"] < limite]

def montar(dias, cols, agora=None):
    ind = indicadores(dias, cols)
    hoje_i = len(dias) - 1
    listas, contagem, bits = [], {}, {}
    for L in LISTAS:
        estados = [acesos(ind, s) for s in L["sinais"]]
        for s, e in zip(L["sinais"], estados):         # indicador sem valor hoje: vale o último, como na lista de sinais
            if e[hoje_i] is None:
                pos, _ = ultimo(ind[s[1]], hoje_i)
                if pos is not None:
                    e[hoje_i] = e[pos]
        n = [None] * len(dias)
        b = [0] * len(dias)
        for i in range(len(dias)):
            vals = [e[i] for e in estados]
            if all(v is None for v in vals):
                continue
            n[i] = sum(1 for v in vals if v)
            b[i] = sum(1 << k for k, v in enumerate(vals) if v)
        contagem[L["id"]], bits[L["id"]] = n, b
        conds, acesas, com_dado = [], 0, 0
        for s, est in zip(L["sinais"], estados):
            sid, chave, op, lim, tipo, metrica, nome, indicador, explica = s
            pos, v = ultimo(ind[chave], hoje_i)
            aceso = None if v is None else OPS[op](v, lim)
            base = [x for d, x in zip(dias, est) if d >= FREQ_DE and x is not None]
            if aceso is not None:
                com_dado += 1; acesas += int(aceso)
            conds.append({"id": sid, "nome": nome, "indicador": indicador, "limite": limite_txt(op, lim, tipo),
                          "metrica": metrica, "valor": None if v is None else round(v, 4), "valor_txt": fmt(v, tipo),
                          "acesa": aceso, "desde": dias[desde(est, pos)] if pos is not None else None,
                          "data": dias[pos] if pos is not None else None,
                          "freq": round(100 * sum(base) / len(base), 1) if base else None, "explica": explica})
        k = acesas if acesas >= 4 else None
        listas.append({"id": L["id"], "nome": L["nome"], "pergunta": L["pergunta"], "acesas": acesas, "com_dado": com_dado,
                       "total": len(L["sinais"]), "condicoes": conds, "k": k,
                       "episodios": episodios(dias, n, k, dias[hoje_i]) if k else [],
                       "episodios_perto": episodios(dias, n, k - 1, dias[hoje_i]) if k and k > 4 else []})
    serie = []
    for i, d in enumerate(dias):
        if d < HIST_DE or ind["preco"][i] is None:
            continue
        serie.append([d, round(ind["preco"][i], 2), contagem["fundo"][i], contagem["topo"][i], contagem["rec"][i],
                      bits["fundo"][i], bits["topo"][i], bits["rec"][i]])
    agora = agora or datetime.now(timezone.utc)
    return {
        "feito_em": agora.strftime("%Y-%m-%dT%H:%MZ"),
        "data_ref": dias[hoje_i],
        "fonte": "Bitview (bitview.space), CC BY 4.0. Contas e limites do Estratégia Bitcoin.",
        "metodo": "Cada sinal acende quando o indicador do dia passa do limite. freq = % dos dias desde 2012 com o sinal aceso.",
        "listas": listas,
        "cols": ["d", "preco", "fundo", "topo", "rec", "b_fundo", "b_topo", "b_rec"],
        "serie": serie,
    }

def principal():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--saida", default="painel/ciclo.json")
    ap.add_argument("--teste", help="pasta com <série>.json no formato da API do Bitview (sem internet)")
    a = ap.parse_args()
    brutos = {k: baixar(s, a.teste) for k, s in SERIES.items()}
    dias, cols = calendario(brutos, date.today())
    out = montar(dias, cols)
    if not out["serie"] or out["listas"][0]["com_dado"] < 6:
        raise RuntimeError("ciclo: dado insuficiente, arquivo anterior mantido")
    Path(a.saida).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for L in out["listas"]:
        print(f"{L['nome']}: {L['acesas']} de {L['com_dado']} ({out['data_ref']})")

if __name__ == "__main__":
    try:
        principal()
    except Exception as e:
        print(f"ciclo: {e}", file=sys.stderr)
        sys.exit(1)
