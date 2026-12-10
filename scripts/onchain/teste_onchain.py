"""Testes do leitor do UTXO e dos indicadores, com retratos sintéticos (v1 e v2). Uso: python3 teste_onchain.py"""
import os
import random
import struct
import sys
import tempfile
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import metricas  # noqa: E402
import utxo  # noqa: E402

ok = 0


def confere(cond, msg):
    global ok
    if not cond:
        raise SystemExit("FALHOU: " + msg)
    ok += 1


def varint(n):  # VARINT do Bitcoin Core (inverso de Leitor.varint)
    out = bytearray()
    out.append(n & 0x7F)
    while n > 0x7F:
        n = (n >> 7) - 1
        out.append((n & 0x7F) | 0x80)
    return bytes(reversed(out))


def compactsize(n):
    if n < 253:
        return bytes([n])
    if n <= 0xFFFF:
        return b"\xfd" + struct.pack("<H", n)
    if n <= 0xFFFFFFFF:
        return b"\xfe" + struct.pack("<I", n)
    return b"\xff" + struct.pack("<Q", n)


def comprimir(n):  # CompressAmount do Core
    if n == 0:
        return 0
    e = 0
    while n % 10 == 0 and e < 9:
        n //= 10
        e += 1
    if e < 9:
        d = n % 10
        n //= 10
        return 1 + (n * 9 + d - 1) * 10 + e
    return 1 + (n - 1) * 10 + 9


def moeda(altura, coinbase, sats, rnd):
    t = rnd.choice([0, 1, 2, 4, 6 + 25, 6 + 34, 6 + 300])
    tam = 20 if t in (0, 1) else 32 if t < 6 else t - 6
    return varint(altura * 2 + coinbase) + varint(comprimir(sats)) + varint(t) + rnd.randbytes(tam)


def gerar(rnd, n_tx):
    txs = []
    for _ in range(n_tx):
        k = rnd.choice([1, 1, 2, 3, 300])  # 300 força CompactSize de 3 bytes no vout
        vouts = sorted(rnd.sample(range(70000), k))
        txs.append((rnd.randbytes(32), [(v, rnd.randrange(0, 900000), rnd.random() < 0.1,
                                          rnd.choice([0, 546, 10**8, 50 * 10**8, rnd.randrange(1, 21 * 10**14)]))
                                         for v in vouts]))
    return txs


def esperado(txs):
    pa, tot, n = {}, 0, 0
    for _, ms in txs:
        for _, h, _, s in ms:
            pa[h] = pa.get(h, 0) + s
            tot += s
            n += 1
    return pa, tot, n


def v2(txs, base, n):
    b = bytearray(b"utxo\xff" + struct.pack("<H", 2) + b"\xf9\xbe\xb4\xd9" + base + struct.pack("<Q", n))
    rnd = random.Random(1)
    for txid, ms in txs:
        b += txid + compactsize(len(ms))
        for v, h, cb, s in ms:
            b += compactsize(v) + moeda(h, cb, s, rnd)
    return bytes(b)


def v1(txs, base, n):
    b = bytearray(base + struct.pack("<Q", n))
    rnd = random.Random(1)
    for txid, ms in txs:
        for v, h, cb, s in ms:
            b += txid + struct.pack("<I", v) + moeda(h, cb, s, rnd)
    return bytes(b)


def ler(dados, **kw):
    with tempfile.NamedTemporaryFile(delete=False) as f:
        f.write(dados)
    try:
        return utxo.ler_retrato(f.name, **kw)
    finally:
        os.unlink(f.name)


# 1. compressão de valores: ida e volta
rnd = random.Random(42)
for s in [0, 1, 9, 10, 546, 10**8, 50 * 10**8, 21 * 10**14, 1234567890123] + [rnd.randrange(1, 21 * 10**14) for _ in range(3000)]:
    if utxo.valor_descomprimido(comprimir(s)) != s:
        confere(False, f"valor {s}")
confere(True, "valores comprimidos")

# 2. varint: ida e volta (inclui fronteiras)
from io import BytesIO  # noqa: E402
for n in [0, 1, 127, 128, 255, 16383, 16384, 16511, 2**32, 2**62]:
    confere(utxo.Leitor(BytesIO(varint(n))).varint() == n, f"varint {n}")

# 3. retratos v2 e v1, com buffer pequeno para forçar leitura em pedaços
txs = gerar(random.Random(7), 400)
pa, tot, n = esperado(txs)
base = bytes(range(32))
for nome, dados in (("v2", v2(txs, base, n)), ("v1", v1(txs, base, n))):
    orig = utxo.Leitor.__init__.__defaults__
    utxo.Leitor.__init__.__defaults__ = (257,)
    try:
        r = ler(dados)
    finally:
        utxo.Leitor.__init__.__defaults__ = orig
    confere(r["moedas"] == n, f"{nome} moedas")
    confere(r["total_sats"] == tot, f"{nome} total")
    confere(r["por_altura"] == pa, f"{nome} por altura")
    confere(r["bloco_base"] == base[::-1].hex(), f"{nome} bloco base")

# 4. arquivo cortado e arquivo com sobra são recusados
d2 = v2(txs, base, n)
for nome, ruim in (("cortado", d2[:-5]), ("sobra", d2 + b"\x00")):
    try:
        ler(ruim)
        confere(False, f"aceitou arquivo {nome}")
    except utxo.ErroFormato:
        confere(True, nome)

# 5. indicadores com contas feitas à mão
DIA = 86400
agora = int(datetime(2026, 12, 10, tzinfo=timezone.utc).timestamp())
tempos = {0: agora - 400 * DIA, 1: agora - 10 * DIA, 2: agora - 2 * 3650 * DIA}
dia = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")  # noqa: E731
precos = {dia(tempos[0]): 20000.0, dia(tempos[1]): 100000.0}  # bloco 2 é anterior a qualquer preço → 0
m = metricas.calcular({0: 3 * 10**8, 1: 1 * 10**8, 2: 1 * 10**8}, tempos, precos, 90000.0, agora)
# cap realizada = 3*20000 + 1*100000 + 0 = 160000; oferta 5 → PR 32000; MVRV 2,8125
confere(m["preco_realizado"] == 32000.0, "preço realizado")
confere(m["mvrv"] == 2.8125 and m["zona"] == "intermediaria", "mvrv e zona")
confere(m["custo_curto"] == 100000.0, "custo curto")
confere(m["custo_longo"] == 15000.0, "custo longo (60000/4)")
confere(m["oferta_lucro"] == 80.0, "oferta em lucro (4 de 5)")
confere(m["ondas"]["1s-1m"] == 20.0 and m["ondas"]["1a-2a"] == 60.0 and m["ondas"][">10a"] == 20.0, "ondas")
confere(abs(sum(m["ondas"].values()) - 100) < 0.01, "ondas somam 100")
confere(m["dia"] == "2026-12-10" and m["oferta_btc"] == 5.0, "dia e oferta")
confere(metricas.zona(0.9) == "acumulacao" and metricas.zona(3.1) == "euforia", "zonas extremas")

# 6. rede: hashrate, emissão e halvings
confere(metricas.subsidio_sats(0) == 50 * 10**8 and metricas.subsidio_sats(210000) == 25 * 10**8
        and metricas.subsidio_sats(840000) == 3.125 * 10**8 and metricas.subsidio_sats(64 * 210000) == 0, "subsídio")
base = int(datetime(2024, 4, 19, tzinfo=timezone.utc).timestamp())
alturas = range(839856, 839856 + 288)   # 2 dias de 144 blocos, cruzando o halving 840000
tempos_r = [0] * 839856 + [base + (i // 144) * DIA + (i % 144) * 600 for i in range(288)]
difs = [1.0] * 839856 + [86e12] * 288
linhas = metricas.rede_diaria(tempos_r[839856:] and tempos_r, difs, {"2024-04-19": 63000.0}, ate_dia="2024-04-21")
d19 = [l for l in linhas if l["dia"] == "2024-04-19"][0]
d20 = [l for l in linhas if l["dia"] == "2024-04-20"][0]
confere(d19["blocos"] == 144 and abs(d19["hashrate_ehs"] - 144 * 86e12 * 2**32 / 86400 / 1e18) < 1e-3, "hashrate")
confere(d19["emissao_btc"] == 144 * 6.25 and d20["emissao_btc"] == 144 * 3.125, "emissão e halving")
confere(d19["preco"] == 63000.0 and d20["preco"] is None and d19["altura"] == 839999, "preço e altura")
confere(not any(l["dia"] >= "2024-04-21" for l in linhas), "corta dia incompleto")

print("TESTES_OK", ok)
