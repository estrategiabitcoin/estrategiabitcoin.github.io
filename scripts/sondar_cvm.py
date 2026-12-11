#!/usr/bin/env python3
"""
Sondagem dos dados abertos da CVM para os ETFs de bitcoin da B3 · Estratégia Bitcoin
Procura os fundos de bitcoin no cadastro da CVM e confere se eles aparecem no
Informe Diário (cota, patrimônio, captação, resgate e número de cotistas).
Grava o resultado em painel/sondagem_cvm.json. Nunca falha: erros viram linhas no arquivo.
Licença dos dados da CVM: ODbL (uso comercial permitido, com crédito).

Uso:
  python scripts/sondar_cvm.py --saida painel/sondagem_cvm.json
"""
import argparse, csv, io, json, urllib.request, zipfile
from datetime import date, datetime, timezone

UA = {"User-Agent": "Mozilla/5.0 (sondagem-estrategia-bitcoin)"}
CAD = ["https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe.zip",
       "https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe_.zip"]
DIARIO = "https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_{:%Y%m}.zip"
PALAVRAS = ("BITCOIN", "BTC")
LOG = []

def baixar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
        return r.read()

def linhas_csv(raw):
    for enc in ("utf-8", "latin-1"):
        try:
            texto = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    return list(csv.DictReader(io.StringIO(texto), delimiter=";"))

def so_digitos(s):
    return "".join(c for c in (s or "") if c.isdigit())

def cadastro():
    for url in CAD:
        try:
            z = zipfile.ZipFile(io.BytesIO(baixar(url)))
            LOG.append(f"cadastro: {url} ({', '.join(z.namelist())})")
            achados = []
            for nome in z.namelist():
                if not nome.endswith(".csv"):
                    continue
                for row in linhas_csv(z.read(nome)):
                    txt = " ".join(str(v) for v in row.values()).upper()
                    if any(p in txt for p in PALAVRAS):
                        achados.append({"arquivo": nome, **{k: v for k, v in row.items() if v}})
            return achados
        except Exception as e:
            LOG.append(f"cadastro: {url} falhou ({str(e)[:150]})")
    return []

def diario(cnpjs):
    hoje = date.today()
    meses = [hoje.replace(day=1)]
    meses.append(date(hoje.year - (hoje.month == 1), (hoje.month - 2) % 12 + 1, 1))
    res = {}
    for m in meses:
        url = DIARIO.format(m)
        try:
            z = zipfile.ZipFile(io.BytesIO(baixar(url)))
            rows = []
            for nome in z.namelist():
                rows += linhas_csv(z.read(nome))
            colunas = list(rows[0].keys()) if rows else []
            LOG.append(f"informe diário {m:%Y-%m}: {len(rows)} linhas; colunas {colunas}")
            col_cnpj = [c for c in colunas if c.upper().startswith("CNPJ")]
            col_tipo = [c for c in colunas if c.upper().startswith("TP_")]
            tipos = sorted({r.get(col_tipo[0], "") for r in rows}) if col_tipo else []
            LOG.append(f"tipos de fundo no informe: {tipos[:30]}")
            for r in rows:
                c = next((so_digitos(r[k]) for k in col_cnpj if so_digitos(r[k]) in cnpjs), None)
                if c:
                    ant = res.get(c)
                    dt = next((r[k] for k in r if k.upper().startswith("DT_COMPTC")), "")
                    if not ant or dt > ant.get("_dt", ""):
                        res[c] = {"_dt": dt, **r}
            if res:
                break
        except Exception as e:
            LOG.append(f"informe diário {m:%Y-%m}: falhou ({str(e)[:150]})")
    return res

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", default="painel/sondagem_cvm.json")
    a = ap.parse_args()
    fundos = cadastro()
    cnpjs = set()
    for f in fundos:
        for k, v in f.items():
            if k.upper().startswith("CNPJ") and len(so_digitos(v)) == 14:
                cnpjs.add(so_digitos(v))
    no_diario = diario(cnpjs) if cnpjs else {}
    saida = {
        "gerado_em": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00"),
        "fonte": "Portal Dados Abertos CVM (ODbL)",
        "fundos_no_cadastro": fundos[:60],
        "total_no_cadastro": len(fundos),
        "cnpjs": sorted(cnpjs),
        "achados_no_informe_diario": no_diario,
        "log": LOG,
    }
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)
    print(f"cadastro: {len(fundos)} linhas com bitcoin; informe diário: {len(no_diario)} fundos encontrados")
    for l in LOG:
        print(l)
