"""Leitor do retrato do conjunto de UTXO do Bitcoin Core (`bitcoin-cli dumptxoutset`).

Soma o valor (em satoshis) das moedas não gastas por altura do bloco em que nasceram.
É tudo o que os indicadores precisam: com a altura, sabemos a data e o preço do dia em que
a moeda se moveu pela última vez (base do preço realizado, do custo dos holders e das ondas HODL).

Formatos aceitos:
- v2 (Bitcoin Core 28+): cabeçalho 'utxo\\xff' + versão (uint16) + magia da rede (4 bytes)
  + hash do bloco base (32) + número de moedas (uint64); corpo agrupado por txid:
  txid (32) + CompactSize(nº de moedas) + [CompactSize(vout) + Coin]...
- v1 (até o 27): hash do bloco base (32) + número de moedas (uint64);
  corpo: txid (32) + vout (uint32) + Coin, moeda por moeda.
Coin = VARINT(altura*2 + coinbase) + VARINT(valor comprimido) + script comprimido.

Conferência: a soma dos valores tem de bater com `gettxoutsetinfo` (total_amount) do próprio nó.
"""
import struct
import sys

MAGICA = b"utxo\xff"
TAM_SCRIPT_ESPECIAL = {0: 20, 1: 20, 2: 32, 3: 32, 4: 32, 5: 32}


class ErroFormato(Exception):
    pass


class Leitor:
    """Leitura em blocos grandes, com varints rápidos."""

    def __init__(self, f, tam=1 << 24):
        self.f, self.tam = f, tam
        self.buf, self.pos = b"", 0

    def _encher(self, n):
        resto = self.buf[self.pos:]
        while len(resto) < n:
            novo = self.f.read(max(self.tam, n))
            if not novo:
                raise ErroFormato("fim do arquivo antes da hora")
            resto += novo
        self.buf, self.pos = resto, 0

    def ler(self, n):
        if self.pos + n > len(self.buf):
            self._encher(n)
        b = self.buf[self.pos:self.pos + n]
        self.pos += n
        return b

    def pular(self, n):
        if self.pos + n > len(self.buf):
            self._encher(n)
        self.pos += n

    def byte(self):
        if self.pos >= len(self.buf):
            self._encher(1)
        b = self.buf[self.pos]
        self.pos += 1
        return b

    def varint(self):
        # VARINT do Bitcoin Core (base 128, MSB primeiro, +1 em cada byte de continuação)
        n = 0
        while True:
            b = self.byte()
            n = (n << 7) | (b & 0x7F)
            if b & 0x80:
                n += 1
            else:
                return n

    def compactsize(self):
        b = self.byte()
        if b < 253:
            return b
        if b == 253:
            return struct.unpack("<H", self.ler(2))[0]
        if b == 254:
            return struct.unpack("<I", self.ler(4))[0]
        return struct.unpack("<Q", self.ler(8))[0]

    def no_fim(self):
        if self.pos < len(self.buf):
            return False
        return self.f.read(1) == b""


def valor_descomprimido(x):
    if x == 0:
        return 0
    x -= 1
    e = x % 10
    x //= 10
    if e < 9:
        d = x % 9 + 1
        x //= 9
        n = x * 10 + d
    else:
        n = x + 1
    return n * 10 ** e


def _moeda(r, por_altura):
    code = r.varint()
    altura = code >> 1
    sats = valor_descomprimido(r.varint())
    t = r.varint()
    r.pular(TAM_SCRIPT_ESPECIAL[t] if t < 6 else t - 6)
    por_altura[altura] = por_altura.get(altura, 0) + sats
    return sats


def ler_retrato(caminho, progresso=None):
    """Devolve {"bloco_base": hex, "moedas": n, "total_sats": s, "por_altura": {altura: sats}}."""
    por_altura = {}
    total = 0
    with open(caminho, "rb") as f:
        r = Leitor(f)
        inicio = r.ler(5)
        if inicio == MAGICA:
            versao = struct.unpack("<H", r.ler(2))[0]
            if versao not in (1, 2):
                raise ErroFormato(f"versão do retrato não suportada: {versao}")
            r.ler(4)  # magia da rede
            base = r.ler(32)
            n = struct.unpack("<Q", r.ler(8))[0]
            lidas = 0
            while lidas < n:
                r.pular(32)  # txid
                k = r.compactsize()
                if k == 0 or lidas + k > n:
                    raise ErroFormato("grupo de moedas inválido")
                for _ in range(k):
                    r.compactsize()  # vout
                    total += _moeda(r, por_altura)
                lidas += k
                if progresso and lidas % (1 << 22) < k:
                    progresso(lidas, n)
        else:
            base = inicio + r.ler(27)
            n = struct.unpack("<Q", r.ler(8))[0]
            for i in range(n):
                r.pular(36)  # txid + vout
                total += _moeda(r, por_altura)
                if progresso and i % (1 << 22) == 0:
                    progresso(i, n)
        if not r.no_fim():
            raise ErroFormato("sobrou conteúdo depois da última moeda")
    return {"bloco_base": base[::-1].hex(), "moedas": n, "total_sats": total, "por_altura": por_altura}


if __name__ == "__main__":
    d = ler_retrato(sys.argv[1], lambda i, n: print(f"{i}/{n}", file=sys.stderr))
    print(d["bloco_base"], d["moedas"], d["total_sats"], len(d["por_altura"]))
