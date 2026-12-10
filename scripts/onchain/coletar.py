#!/usr/bin/env python3
"""Coleta diária do EB no servidor do nó (roda pelo cron, 1 vez por dia).

1. Confere se o nó está sincronizado.
2. Atualiza o cache de horários dos blocos e o histórico de preços diários (Bitstamp, API pública).
3. Gera o retrato do UTXO (dumptxoutset), lê, confere o total com gettxoutsetinfo e calcula os indicadores.
4. Envia o dia para o Supabase do EB pela função "ingerir" (token próprio; a chave mestra nunca fica aqui).

Variáveis (arquivo /etc/eb-coleta.env): EB_INGERIR_URL, EB_INGERIR_TOKEN, BITCOIN_DATADIR (padrão /var/lib/bitcoind),
EB_PASTA (padrão /var/lib/eb-coleta). Uso: coletar.py [--sem-enviar]
"""
import base64
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import metricas  # noqa: E402
import utxo  # noqa: E402

DATADIR = Path(os.environ.get("BITCOIN_DATADIR", "/var/lib/bitcoind"))
PASTA = Path(os.environ.get("EB_PASTA", "/var/lib/eb-coleta"))
UA = {"User-Agent": "EstrategiaBitcoin-coleta/1.0"}


def log(*a):
    print(datetime.now().strftime("%Y-%m-%d %H:%M:%S"), *a, flush=True)


class RPC:
    def __init__(self, datadir, porta=8332):
        usuario, senha = (datadir / ".cookie").read_text().strip().split(":", 1)
        self.auth = "Basic " + base64.b64encode(f"{usuario}:{senha}".encode()).decode()
        self.url = f"http://127.0.0.1:{porta}/"

    def _post(self, corpo, timeout):
        req = urllib.request.Request(self.url, json.dumps(corpo).encode(),
                                     {"Authorization": self.auth, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:  # o nó responde erros de RPC com HTTP 500 e o JSON no corpo
            corpo = e.read()
            try:
                return json.loads(corpo)
            except ValueError:
                raise RuntimeError(f"HTTP {e.code}: {corpo[:200]!r}") from None

    def __call__(self, metodo, *params, timeout=600):
        r = self._post({"jsonrpc": "1.0", "id": 1, "method": metodo, "params": list(params)}, timeout)
        if r.get("error"):
            raise RuntimeError(f"{metodo}: {r['error']}")
        return r["result"]

    def lote(self, chamadas, timeout=600):
        r = self._post([{"jsonrpc": "1.0", "id": i, "method": m, "params": p} for i, (m, p) in enumerate(chamadas)], timeout)
        r.sort(key=lambda x: x["id"])
        for x in r:
            if x.get("error"):
                raise RuntimeError(str(x["error"]))
        return [x["result"] for x in r]


def cabecalhos(rpc, topo):
    """Horário (mediantime) e dificuldade de cada bloco, em cache. O nó podado guarda todos os cabeçalhos."""
    arq = PASTA / "cabecalhos.json"
    cab = json.loads(arq.read_text()) if arq.exists() else {"tempos": [], "difs": []}
    tempos, difs = cab["tempos"], cab["difs"]
    while len(tempos) <= topo:
        ini, fim = len(tempos), min(topo, len(tempos) + 1999)
        hashes = rpc.lote([("getblockhash", [h]) for h in range(ini, fim + 1)])
        cabs = rpc.lote([("getblockheader", [hs]) for hs in hashes])
        tempos.extend(c["mediantime"] for c in cabs)
        difs.extend(c["difficulty"] for c in cabs)
        if ini % 100000 < 2000:
            log("cabeçalhos", fim)
    arq.write_text(json.dumps({"tempos": tempos, "difs": difs}))
    return tempos, difs


def precos_diarios():
    """Fechamento diário BTC/USD da Bitstamp desde 2011, em cache (precos.csv)."""
    arq = PASTA / "precos.csv"
    precos = {}
    if arq.exists():
        with arq.open() as f:
            precos = {d: float(p) for d, p in csv.reader(f)}
    inicio = int(datetime.strptime(max(precos), "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()) if precos else 1313020800
    while True:
        url = f"https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start={inicio}"
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
            velas = json.loads(r.read())["data"]["ohlc"]
        for v in velas:
            precos[datetime.fromtimestamp(int(v["timestamp"]), timezone.utc).strftime("%Y-%m-%d")] = float(v["close"])
        ultimo = int(velas[-1]["timestamp"]) if velas else inicio
        if len(velas) < 1000 or ultimo <= inicio:
            break
        inicio = ultimo
        time.sleep(1)
    with arq.open("w", newline="") as f:
        csv.writer(f).writerows(sorted(precos.items()))
    return precos


def preco_agora():
    with urllib.request.urlopen(urllib.request.Request("https://www.bitstamp.net/api/v2/ticker/btcusd/", headers=UA), timeout=30) as r:
        return float(json.loads(r.read())["last"])


def total_do_no(rpc, altura):
    """Total em sats do UTXO no bloco `altura`, segundo o próprio nó.
    Com coinstatsindex=1 pergunta direto pela altura; sem ele, só confere se a ponta ainda é aquele bloco."""
    try:
        return round(float(rpc("gettxoutsetinfo", "none", altura, timeout=3600)["total_amount"]) * 1e8)
    except RuntimeError:
        pass
    i = rpc("gettxoutsetinfo", "none", timeout=3600)
    return round(float(i["total_amount"]) * 1e8) if i["height"] == altura else None


def enviar(dia):
    url, tok = os.environ["EB_INGERIR_URL"], os.environ["EB_INGERIR_TOKEN"]
    req = urllib.request.Request(url, json.dumps(dia).encode(), {"Content-Type": "application/json", "x-ingerir-token": tok})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def enviar_rede(linhas):
    """Manda as linhas de rede/mineração ainda não enviadas (a 1ª vez, o histórico inteiro, em lotes)."""
    marca = PASTA / "rede_enviada_ate.txt"
    ate = marca.read_text().strip() if marca.exists() else ""
    # reenvia os 3 últimos dias já enviados (o preço do dia pode ter mudado)
    novas = [l for l in linhas if not ate or l["dia"] > (datetime.strptime(ate, "%Y-%m-%d") - timedelta(days=3)).strftime("%Y-%m-%d")]
    for i in range(0, len(novas), 1000):
        lote = novas[i:i + 1000]
        enviar({"tipo": "rede", "linhas": lote})
        marca.write_text(lote[-1]["dia"])
    return len(novas)


def main():
    PASTA.mkdir(parents=True, exist_ok=True)
    rpc = RPC(DATADIR)
    info = rpc("getblockchaininfo")
    if info["initialblockdownload"] or info["blocks"] < info["headers"] - 2:
        log("nó ainda sincronizando:", info["blocks"], "/", info["headers"]); return 2
    precos = precos_diarios()
    retrato = PASTA / "retrato" / "utxo.dat"  # pasta gravável pelo bitcoind (veja servidor/instalar.sh)
    retrato.unlink(missing_ok=True)
    log("gerando o retrato do UTXO")
    try:
        d = rpc("dumptxoutset", str(retrato), "latest", timeout=7200)
    except RuntimeError:
        d = rpc("dumptxoutset", str(retrato), timeout=7200)  # versões antigas não têm o 2º parâmetro
    altura, momento = d["base_height"], rpc("getblockheader", d["base_hash"])["time"]
    tempos, difs = cabecalhos(rpc, altura)
    log("lendo", d["coins_written"], "moedas do bloco", altura)
    r = utxo.ler_retrato(retrato)
    retrato.unlink(missing_ok=True)
    if r["moedas"] != d["coins_written"]:
        raise SystemExit(f"conferência falhou: li {r['moedas']} moedas, o nó gravou {d['coins_written']}")
    esperado = total_do_no(rpc, altura)
    if esperado is None:
        log("aviso: a rede andou durante a leitura; total não conferido (só a contagem de moedas)")
    elif r["total_sats"] != esperado:
        raise SystemExit(f"conferência falhou: li {r['total_sats']} sats, o nó diz {esperado} no bloco {altura}")
    dia = metricas.calcular(r["por_altura"], tempos, precos, preco_agora(), momento)
    dia["altura"] = altura
    (PASTA / f"dia-{dia['dia']}.json").write_text(json.dumps(dia, indent=1))
    log("calculado:", json.dumps({k: dia[k] for k in ("dia", "preco", "preco_realizado", "custo_curto", "custo_longo", "mvrv", "zona")}))
    hoje_utc = datetime.fromtimestamp(momento, timezone.utc).strftime("%Y-%m-%d")
    rede = metricas.rede_diaria(tempos, difs, precos, ate_dia=hoje_utc)
    (PASTA / "rede.json").write_text(json.dumps(rede[-30:], indent=1))
    if "--sem-enviar" not in sys.argv:
        log("enviado:", enviar(dia))
        log("rede: enviadas", enviar_rede(rede), "linhas")
    return 0


if __name__ == "__main__":
    sys.exit(main())
