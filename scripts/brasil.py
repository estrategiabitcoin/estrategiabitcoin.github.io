#!/usr/bin/env python3
"""
Brasil · Estratégia Bitcoin
Dados brasileiros que o site mostra, todos gratuitos e atualizados todo dia pelo robô:

  1. ETFs de bitcoin registrados na CVM (cadastro de fundos, licença ODbL)
  2. Dinheiro entrando e saindo dos fundos de bitcoin abertos ao público
     (Informe Diário da CVM: captação, resgate, patrimônio e cotistas)
  3. Projetos de lei sobre criptoativos na Câmara e no Senado (dados abertos)

Uso:
  python scripts/brasil.py --cvm ferramentas/brasil.json --leis brasil/projetos.json
Se uma fonte falhar, mantém o que já havia no arquivo e registra um aviso.
"""
import argparse, csv, io, json, re, sys, time, unicodedata, urllib.parse, urllib.request, zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (estrategiabitcoin.com.br; dados publicos)", "Accept": "application/json"}
AVISOS = []

def get(url, accept="application/json", timeout=120):
    h = dict(UA); h["Accept"] = accept
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        return r.read()

def get_json(url):
    return json.loads(get(url).decode("utf-8"))

def sem_acento(s):
    return unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().upper()

def digitos(s):
    return "".join(c for c in (s or "") if c.isdigit())

def ler_csv(raw):
    for enc in ("utf-8", "latin-1"):
        try:
            return list(csv.DictReader(io.StringIO(raw.decode(enc)), delimiter=";"))
        except UnicodeDecodeError:
            continue
    return []

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None

def agora():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M+00:00")

# ------------------------------------------------------------------ 1 e 2: CVM
CAD = ["https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe.zip",
       "https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe_.zip"]
DIARIO = "https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_{:%Y%m}.zip"
# Código de negociação na B3 (a CVM não informa o ticker). Conferido em 11/12/2026.
TICKERS = {"39979022000180": "QBTC11", "41256573000168": "BITH11", "38000706000126": "BITI11",
           "62279087000135": "BITC11", "63756772000178": "GBIT11"}
FORA_DOS_FUNDOS = ("COTAS", " CIC", " FIC", "FIC ", "PREV")  # fundos de cotas e previdência: evitam contar o mesmo dinheiro duas vezes

def cadastro():
    for url in CAD:
        try:
            z = zipfile.ZipFile(io.BytesIO(get(url, "*/*", 300)))
            return {n: ler_csv(z.read(n)) for n in z.namelist() if n.endswith(".csv")}
        except Exception as e:
            AVISOS.append(f"cadastro CVM {url}: {str(e)[:120]}")
    raise RuntimeError("cadastro da CVM indisponível")

def campo(row, *prefixos):
    for k, v in row.items():
        if any(k.lower().startswith(p.lower()) for p in prefixos) and v:
            return v
    return None

def etfs_e_fundos(cad):
    fundos_csv = next((v for k, v in cad.items() if k.endswith("registro_fundo.csv")), [])
    classes_csv = next((v for k, v in cad.items() if k.endswith("registro_classe.csv")), [])
    etfs = {}
    for r in fundos_csv + classes_csv:
        nome = r.get("Denominacao_Social", "")
        tipo = (r.get("Tipo_Fundo") or r.get("Tipo_Classe") or "")
        if "BITCOIN" not in sem_acento(nome) or "FIIM" not in tipo:
            continue
        if (r.get("Situacao") or "").startswith("Cancel"):
            continue
        cnpj = digitos(r.get("CNPJ_Fundo") or r.get("CNPJ_Classe"))
        e = etfs.setdefault(cnpj, {"cnpj": cnpj, "nome": nome.strip(), "ticker": TICKERS.get(cnpj)})
        e["situacao"] = r.get("Situacao")
        for chave, pref in (("gestor", ("Gestor",)), ("administrador", ("Administrador",)),
                            ("inicio", ("Data_Inicio", "Data_Registro", "Data_Constituicao"))):
            v = campo(r, *pref)
            if v and not e.get(chave):
                e[chave] = v.strip()
    fundos = {}
    for r in classes_csv:
        nome = r.get("Denominacao_Social", "")
        N = sem_acento(nome)
        if "BITCOIN" not in N or "FIF" not in (r.get("Tipo_Classe") or ""):
            continue
        if (r.get("Situacao") or "") != "Em Funcionamento Normal" or any(x in N for x in FORA_DOS_FUNDOS):
            continue
        cnpj = digitos(r.get("CNPJ_Classe"))
        fundos[cnpj] = {"cnpj": cnpj, "nome": nome.strip(), "publico": r.get("Publico_Alvo")}
    lista = sorted(etfs.values(), key=lambda e: (e["ticker"] is None, e.get("ticker") or e["nome"]))
    return lista, fundos

def mes_anterior(d):
    return date(d.year - (d.month == 1), (d.month - 2) % 12 + 1, 1)

def informe(mes, cnpjs):
    raw = get(DIARIO.format(mes), "*/*", 300)
    z = zipfile.ZipFile(io.BytesIO(raw))
    out = []
    for n in z.namelist():
        for r in ler_csv(z.read(n)):
            c = digitos(r.get("CNPJ_FUNDO_CLASSE") or r.get("CNPJ_FUNDO"))
            if c in cnpjs and not r.get("ID_SUBCLASSE"):
                out.append((c, r.get("DT_COMPTC"), num(r.get("CAPTC_DIA")), num(r.get("RESG_DIA")),
                            num(r.get("VL_PATRIM_LIQ")), int(num(r.get("NR_COTST")) or 0)))
    return out

def cvm(saida):
    ant = json.load(open(saida)) if Path(saida).exists() else {}
    cad = cadastro()
    etfs, fundos = etfs_e_fundos(cad)
    serie = {c: {r[0]: r[1:] for r in v} for c, v in ant.get("serie_fundos", {}).items()}
    hoje = date.today()
    meses = [hoje.replace(day=1)]
    for _ in range(12 if len(ant.get("diario", [])) < 200 else 1):  # primeira vez: um ano para trás
        meses.append(mes_anterior(meses[-1]))
    for m in meses:
        try:
            for c, d, cap, res, pl, cot in informe(m, set(fundos)):
                serie.setdefault(c, {})[d] = [cap, res, pl, cot]
        except Exception as e:
            AVISOS.append(f"informe diário {m:%Y-%m}: {str(e)[:120]}")
    # fundos-mestre e exclusivos (até 2 cotistas) ficam de fora: o dinheiro deles já está nos fundos que os compram
    ativos = {c for c, s in serie.items() if c in fundos and s and s[max(s)][3] > 2}
    corte = (hoje - timedelta(days=430)).isoformat()
    serie = {c: {d: v for d, v in s.items() if d >= corte} for c, s in serie.items() if c in ativos}
    datas = sorted({d for s in serie.values() for d in s})
    diario, ultimo = [], {}
    for d in datas:
        cap = res = pl = 0.0; cot = 0
        for c, s in serie.items():
            if d in s:
                ultimo[c] = s[d]
                cap += s[d][0] or 0; res += s[d][1] or 0
            if c in ultimo:
                pl += ultimo[c][2] or 0; cot += ultimo[c][3] or 0
        diario.append([d, round(cap), round(res), round(cap - res), round(pl), cot])
    d30 = (date.fromisoformat(datas[-1]) - timedelta(days=30)).isoformat() if datas else ""
    por_fundo = []
    for c, s in serie.items():
        u = s[max(s)]
        liq30 = sum((v[0] or 0) - (v[1] or 0) for d, v in s.items() if d > d30)
        por_fundo.append({"cnpj": c, "nome": fundos[c]["nome"], "data": max(s), "pl": round(u[2] or 0),
                          "cotistas": u[3], "liquido_30d": round(liq30)})
    por_fundo.sort(key=lambda f: -f["pl"])
    dados = {
        "gerado_em": agora(),
        "fonte": "Portal Dados Abertos CVM (licença ODbL): cadastro de fundos e Informe Diário.",
        "etfs": etfs,
        "fundos": por_fundo,
        "diario_cols": ["d", "captacao", "resgate", "liquido", "patrimonio", "cotistas"],
        "diario": diario,
        "serie_fundos": {c: [[d, *v] for d, v in sorted(s.items())] for c, s in serie.items()},
        "avisos": [a for a in AVISOS if "informe" in a or "cadastro" in a],
    }
    Path(saida).parent.mkdir(parents=True, exist_ok=True)
    json.dump(dados, open(saida, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"CVM ok: {len(etfs)} ETFs, {len(por_fundo)} fundos, {len(diario)} dias (até {datas[-1] if datas else '-'})")

# ------------------------------------------------------------------ 3: projetos de lei
TERMOS = ["criptoativo", "criptoativos", "ativos virtuais", "ativo virtual", "criptomoeda",
          "criptomoedas", "bitcoin", "moeda virtual", "moedas virtuais", "stablecoin"]
TIPOS = {"PL", "PLP", "PEC", "MPV", "PLV", "PDL", "PLS", "PLN"}
ENCERRADO = ("ARQUIVAD", "TRANSFORMAD", "VETADO TOTAL", "RETIRAD", "PREJUDICAD", "REJEITAD", "PERDEU A EFICACIA", "DEVOLVID")

def relevante(*textos):
    t = sem_acento(" ".join(x or "" for x in textos))
    return any(sem_acento(k) in t for k in TERMOS)

def camara():
    base = "https://dadosabertos.camara.leg.br/api/v2/proposicoes"
    ids = {}
    for k in TERMOS:
        url = (f"{base}?keywords={urllib.parse.quote(k)}&dataApresentacaoInicio=2015-01-01"
               f"&itens=100&ordem=DESC&ordenarPor=id")
        for _ in range(10):
            j = get_json(url)
            for p in j.get("dados", []):
                if p.get("siglaTipo") in TIPOS:
                    ids[p["id"]] = p
            nxt = next((l["href"] for l in j.get("links", []) if l.get("rel") == "next"), None)
            if not nxt:
                break
            url = nxt
            time.sleep(0.2)
    out = []
    for pid, p in ids.items():
        try:
            d = get_json(f"{base}/{pid}").get("dados", {})
        except Exception as e:
            AVISOS.append(f"câmara {pid}: {str(e)[:80]}")
            continue
        if not relevante(d.get("ementa"), d.get("keywords"), d.get("ementaDetalhada")):
            continue
        st = d.get("statusProposicao") or {}
        sit = st.get("descricaoSituacao") or ""
        out.append({
            "casa": "Câmara", "direto": relevante(d.get("ementa")), "sigla": d.get("siglaTipo"), "numero": d.get("numero"), "ano": d.get("ano"),
            "ementa": (d.get("ementa") or "").strip(), "apresentacao": (d.get("dataApresentacao") or "")[:10],
            "situacao": sit or None, "andamento": (st.get("descricaoTramitacao") or "").strip() or None,
            "despacho": (st.get("despacho") or "").strip()[:300] or None,
            "orgao": st.get("siglaOrgao"), "data": (st.get("dataHora") or "")[:10],
            "tramitando": not any(x in sem_acento(sit) for x in ENCERRADO),
            "url": f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={pid}",
        })
        time.sleep(0.15)
    return out

def frase(t):
    """'AGUARDANDO DESIGNAÇÃO DO RELATOR' -> 'Aguardando designação do relator'"""
    if not t or not isinstance(t, str):
        return t or None
    return t[:1].upper() + t[1:].lower() if t.isupper() else t

def achar_materias(obj, acc):
    """Percorre a resposta do Senado (o formato muda entre versões) e junta tudo que parece uma matéria."""
    if isinstance(obj, dict):
        chaves = {k.lower(): k for k in obj}
        tem_ementa = any("ementa" in k for k in chaves)
        tem_num = any(k in chaves for k in ("numero", "numeromateria", "identificacao", "identificacaomateria", "sigla", "siglasubtipomateria"))
        if tem_ementa and tem_num:
            acc.append(obj)
        for v in obj.values():
            achar_materias(v, acc)
    elif isinstance(obj, list):
        for v in obj:
            achar_materias(v, acc)
    return acc

def plano(d, prefix=""):
    out = {}
    for k, v in d.items():
        if isinstance(v, dict):
            out.update(plano(v, prefix + k + "."))
        elif not isinstance(v, list):
            out[(prefix + k).lower()] = v
    return out

def pega(f, *nomes):
    for n in nomes:  # nome exato primeiro (evita "datasituacaoatual" no lugar de "situacaoatual")
        if f.get(n.lower()) not in (None, ""):
            return f[n.lower()]
    for n in nomes:
        for k, v in f.items():
            if k.endswith(n.lower()) and v not in (None, ""):
                return v
    return None

def senado():
    """Serviço /dadosabertos/processo (o antigo materia/pesquisa foi desativado em 2026).
    Lista os processos em tramitação por tipo e filtra pela ementa."""
    base = "https://legis.senado.leg.br/dadosabertos/processo"
    out, amostras, vistos = [], [], set()
    for sigla in ("PL", "PLP", "PEC", "MPV", "PDL", "PRS"):
        url = f"{base}?sigla={sigla}&tramitando=S"
        try:
            txt = get(url, "application/json", 180).decode("utf-8", "replace")
            j = json.loads(txt)
        except Exception as e:
            amostras.append(f"{url} -> erro {str(e)[:150]}")
            continue
        itens = achar_materias(j, [])
        if len(amostras) < 2:
            amostras.append(f"{url} -> {len(itens)} itens; exemplo: {json.dumps(itens[0], ensure_ascii=False)[:600] if itens else txt[:400]}")
        for m in itens:
            f = plano(m)
            ementa = str(pega(f, "ementa") or "").strip()
            if not relevante(ementa):
                continue
            ident = str(pega(f, "identificacao", "identificacaoprocesso") or "")
            mm = re.search(r"([A-Z]{2,4})\s*(\d+)\s*/\s*(\d{4})", ident)
            sg = pega(f, "sigla", "siglasubtipo") or (mm.group(1) if mm else sigla)
            numero = pega(f, "numero") or (mm.group(2) if mm else None)
            ano = pega(f, "ano") or (mm.group(3) if mm else None)
            chave = f"{sg}{numero}/{ano}"
            if chave in vistos:
                continue
            vistos.add(chave)
            pid = pega(f, "id", "idprocesso")
            cod = pega(f, "codigomateria")
            out.append({
                "casa": "Senado", "direto": True, "sigla": sg, "numero": numero, "ano": ano, "ementa": ementa,
                "apresentacao": str(pega(f, "dataapresentacao") or "")[:10],
                "situacao": frase(pega(f, "situacaoatual", "descricaosituacao")), "andamento": None, "despacho": None,
                "orgao": pega(f, "siglaorgao", "siglacolegiado", "localatual"),
                "data": str(pega(f, "datasituacaoatual", "datasituacao", "dataultimaatualizacao") or "")[:10],
                "tramitando": True, "id": pid,
                "url": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod}" if cod else None,
            })
        time.sleep(0.3)
    # detalhe de cada matéria achada: situação atual e data
    for p in out:
        if not p.get("id"):
            continue
        try:
            d = json.loads(get(f"{base}/{p['id']}", "application/json").decode("utf-8", "replace"))
            f = plano(d) if isinstance(d, dict) else {}
            if len(amostras) < 3:
                amostras.append(f"detalhe {p['id']} -> chaves: {sorted(f)[:80]}")
            p["situacao"] = p["situacao"] or frase(pega(f, "situacaoatual", "situacaoatual.descricao", "descricaosituacao"))
            p["data"] = p["data"] or str(pega(f, "datasituacaoatual", "datasituacao", "dataultimaatualizacao") or "")[:10]
            p["orgao"] = p["orgao"] or pega(f, "siglaorgao", "siglacolegiado", "siglalocal")
            cod = pega(f, "codigomateria")
            if cod and not p.get("url"):
                p["url"] = f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod}"
            sit = sem_acento(str(p["situacao"] or ""))
            p["tramitando"] = not any(x in sit for x in ENCERRADO)
        except Exception as e:
            amostras.append(f"detalhe {p['id']}: erro {str(e)[:100]}")
        time.sleep(0.2)
    return out, amostras

def leis(saida):
    ant = json.load(open(saida)) if Path(saida).exists() else {}
    res = {"gerado_em": agora(), "fontes": "Câmara dos Deputados e Senado Federal, dados abertos.", "avisos": []}
    try:
        res["camara"] = camara()
    except Exception as e:
        res["camara"] = ant.get("camara", []); res["avisos"].append(f"Câmara: {str(e)[:150]}; mantida a lista anterior")
    try:
        res["senado"], amostras = senado()
        res["teste_senado"] = amostras
        if not res["senado"] and ant.get("senado"):
            res["senado"] = ant["senado"]; res["avisos"].append("Senado: nenhuma matéria lida; mantida a lista anterior")
    except Exception as e:
        res["senado"] = ant.get("senado", []); res["avisos"].append(f"Senado: {str(e)[:150]}; mantida a lista anterior")
    for casa in ("camara", "senado"):
        res[casa].sort(key=lambda p: (not p["tramitando"], p.get("data") or "", p.get("ano") or 0), reverse=False)
        res[casa].sort(key=lambda p: p.get("data") or "", reverse=True)
        res[casa].sort(key=lambda p: not p["tramitando"])
    res["avisos"] += [a for a in AVISOS if a.startswith("câmara")][:10]
    Path(saida).parent.mkdir(parents=True, exist_ok=True)
    json.dump(res, open(saida, "w"), ensure_ascii=False, indent=1)
    tr = lambda l: sum(1 for p in l if p["tramitando"])
    print(f"Leis ok: Câmara {len(res['camara'])} ({tr(res['camara'])} tramitando), Senado {len(res['senado'])} ({tr(res['senado'])} tramitando)")

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cvm"); ap.add_argument("--leis")
    a = ap.parse_args()
    falhou = False
    if a.cvm:
        try:
            cvm(a.cvm)
        except Exception as e:
            print(f"aviso: CVM falhou ({e}); arquivo mantido", file=sys.stderr)
    if a.leis:
        try:
            leis(a.leis)
        except Exception as e:
            print(f"aviso: leis falhou ({e}); arquivo mantido", file=sys.stderr)
