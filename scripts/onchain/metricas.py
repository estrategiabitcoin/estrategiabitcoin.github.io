"""Indicadores on-chain do EB a partir do conjunto de UTXO (dado próprio, sem licença de terceiros).

Entrada: satoshis por altura de bloco (utxo.ler_retrato), data/hora de cada bloco e preço diário em dólar.
Cada moeda é avaliada pelo preço do dia em que se moveu pela última vez (o dia do bloco em que nasceu o UTXO).

Saída (um dia):
- preco_realizado: valor realizado / oferta (custo médio de toda a rede)
- custo_curto / custo_longo: o mesmo, só para moedas com menos / 155 dias ou mais (holders de curto e longo prazo)
- mvrv: preço / preço realizado; zona: acumulação (< 1), intermediária, euforia (> 3)
- oferta_lucro: % da oferta comprada abaixo do preço atual
- ondas: % da oferta por idade (ondas HODL)
Moedas de antes do primeiro preço conhecido entram com preço zero (são quase só as de 2009 e 2010).
"""
from datetime import datetime, timezone

DIA = 86400
LIMITE_CURTO_DIAS = 155
FAIXAS = [  # (rótulo, idade máxima em dias)
    ("<1d", 1), ("1d-1s", 7), ("1s-1m", 30), ("1m-3m", 90), ("3m-6m", 180), ("6m-1a", 365),
    ("1a-2a", 730), ("2a-3a", 1095), ("3a-5a", 1825), ("5a-7a", 2555), ("7a-10a", 3650), (">10a", None),
]


def zona(mvrv):
    if mvrv is None:
        return None
    return "acumulacao" if mvrv < 1 else "euforia" if mvrv > 3 else "intermediaria"


def calcular(por_altura, tempo_bloco, precos, preco_atual, momento):
    """por_altura: {altura: sats}; tempo_bloco: list/dict altura -> unix; precos: {"AAAA-MM-DD": usd};
    preco_atual: usd; momento: unix do retrato."""
    oferta = 0
    cap_realizada = 0.0
    curto_sats = curto_cap = 0
    longo_sats = longo_cap = 0
    em_lucro = 0
    ondas = {r: 0 for r, _ in FAIXAS}
    for h, sats in por_altura.items():
        if sats <= 0:
            continue
        t = tempo_bloco[h]
        dia = datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")
        p = precos.get(dia, 0.0)
        btc = sats / 1e8
        oferta += sats
        cap_realizada += btc * p
        idade = (momento - t) / DIA
        if idade < LIMITE_CURTO_DIAS:
            curto_sats += sats
            curto_cap += btc * p
        else:
            longo_sats += sats
            longo_cap += btc * p
        if p < preco_atual:
            em_lucro += sats
        for rotulo, maximo in FAIXAS:
            if maximo is None or idade < maximo:
                ondas[rotulo] += sats
                break
    if oferta == 0:
        raise ValueError("conjunto de UTXO vazio")
    pr = cap_realizada / (oferta / 1e8)
    mvrv = preco_atual / pr if pr > 0 else None
    return {
        "dia": datetime.fromtimestamp(momento, timezone.utc).strftime("%Y-%m-%d"),
        "preco": round(preco_atual, 2),
        "preco_realizado": round(pr, 2),
        "custo_curto": round(curto_cap / (curto_sats / 1e8), 2) if curto_sats else None,
        "custo_longo": round(longo_cap / (longo_sats / 1e8), 2) if longo_sats else None,
        "mvrv": round(mvrv, 4) if mvrv else None,
        "zona": zona(mvrv),
        "oferta_btc": round(oferta / 1e8, 8),
        "cap_realizada": round(cap_realizada, 2),
        "oferta_lucro": round(100 * em_lucro / oferta, 2),
        "ondas": {k: round(100 * v / oferta, 3) for k, v in ondas.items()},
    }


# ---------------------------------------------------------------------------
# Rede e mineração (só cabeçalhos dos blocos: o nó podado guarda todos).
# Hashrate estimado = soma das dificuldades dos blocos do dia × 2^32 / 86400 s.
# Emissão = subsídio de cada bloco (50 BTC, metade a cada 210.000 blocos).
# Preço do dia (fechamento) vai junto para os indicadores de preço e o Puell.
# ---------------------------------------------------------------------------
def subsidio_sats(altura):
    eras = altura // 210000
    return (50 * 10**8) >> eras if eras < 64 else 0


def rede_diaria(tempos, dificuldades, precos, ate_dia=None):
    """tempos/dificuldades: listas por altura. Devolve linhas por dia UTC (dias completos, antes de ate_dia)."""
    dias = {}
    for h, (t, d) in enumerate(zip(tempos, dificuldades)):
        dia = datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")
        x = dias.get(dia)
        if x is None:
            x = dias[dia] = [0, 0.0, 0, 0.0, 0]
        x[0] += 1
        x[1] += d
        x[2] += subsidio_sats(h)
        x[3] = d
        x[4] = h
    out = []
    for dia in sorted(dias):
        if ate_dia and dia >= ate_dia:
            continue
        blocos, soma_dif, emissao, dif, altura = dias[dia]
        p = precos.get(dia)
        out.append({
            "dia": dia, "altura": altura, "blocos": blocos,
            "hashrate_ehs": round(soma_dif * 2**32 / DIA / 1e18, 6),
            "dificuldade": round(dif, 2),
            "emissao_btc": round(emissao / 1e8, 8),
            "preco": round(p, 2) if p else None,
        })
    return out
