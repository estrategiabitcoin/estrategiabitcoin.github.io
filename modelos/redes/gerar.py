"""Gera as peças de redes sociais do Estratégia Bitcoin a partir de um roteiro em JSON.

Regras de design: DESIGN.md, nesta pasta. Este script é a única forma de fazer as peças:
não desenhe slides à mão em Pillow nem crie outro modelo dentro da tarefa.

Uso (na raiz do repositório):
    pip install playwright && python -m playwright install chromium   # se ainda não tiver
    python modelos/redes/gerar.py roteiro.json --saida redes/AAAA-MM-DD [--audio trilha.m4a] [--sem-video]

Saída, com o "nome" do roteiro (ex.: eb-dinheiro-quebrou):
    nome-carrossel-01.png ...   feed, um por slide
    nome-card.png               a capa sozinha (card do feed e do LinkedIn)
    nome-capa-video.png         capa do Reels/TikTok/Shorts
    nome-video.mp4              os mesmos slides em 9:16, texto entrando quando o slide muda

O roteiro (veja exemplos/):
{
  "nome": "eb-dinheiro-quebrou",
  "formato": "q",                       # q = 1080 x 1080 (padrão), r = 1080 x 1350
  "imagem": "capa.jpg ou https://...",  # capa do post; caminho relativo ao JSON ou URL
  "slides": [
    {"tipo": "capa",   "titulo": "..."},           # sem imagem (post de dado), comece pelo numero ou pela regua
    {"tipo": "numero", "numero": "16 horas", "texto": "...", "fonte": "..."},
    {"tipo": "texto",  "titulo": "Frase com *uma parte sublinhada*.", "texto": "...", "fonte": "..."},
    {"tipo": "lista",  "titulo": "...", "itens": [["1913", "..."], ["1933", "..."]]},
    {"tipo": "regua",  "escala": "mvrv" | "termometro", "valor": 0.88, "numero": "0,88", "texto": "...", "fonte": "..."},
    {"tipo": "cta",    "titulo": "...", "texto": "Link na bio."}
  ]
}

O script recusa (e diz o porquê) texto que não cabe, emoji, ponto do meio, seta, travessão,
lista com 01/02/03 e mais de uma frase sublinhada. Corrija o roteiro e rode de novo.
"""
import argparse
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
FONTES = RAIZ / "relatorio" / "modelo" / "fontes"
SIMBOLO = RAIZ / "assets" / "marca" / "simbolo.png"
DOMINIO = "estrategiabitcoin.com.br"
ALTURA = {"q": 1080, "r": 1350, "v": 1920}

# Faixas iguais às do site (assets/eb.css e indicadores/index.html). Cor de zona só aparece em dado.
ESCALAS = {
    "mvrv": {"min": 0, "max": 4, "faixas": [
        (0, 1, "#3d74e0", "Acumulação"), (1, 3, "#7a7a7a", "Intermediária"), (3, 4, "#e5534b", "Euforia")]},
    "termometro": {"min": -2, "max": 2, "faixas": [
        (-2, -1.5, "#e5534b", "Euforia"), (-1.5, -0.5, "#f2c94c", None), (-0.5, 0.5, "#7a7a7a", None),
        (0.5, 1.5, "#8fb0ee", None), (1.5, 2, "#3d74e0", "Valor extremo")]},
}

PROIBIDO = [
    (re.compile(r"[\u00b7\u2022\u2219]"), "ponto do meio (·): use vírgula ou duas frases"),
    (re.compile(r"[\u2190-\u21ff\u27a1\u2b05-\u2b07]"), "seta: escreva a frase inteira"),
    (re.compile(r"[\u2014\u2013]"), "travessão: use vírgula, dois-pontos ou ponto"),
    (re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]"), "emoji: a marca já está no símbolo do rodapé"),
]
LIMITE_PALAVRAS = {"titulo": 14, "texto": 34, "fonte": 12, "numero": 3}


class RoteiroInvalido(Exception):
    pass


def checar(roteiro):
    erros = []
    slides = roteiro.get("slides") or []
    if not slides:
        erros.append("roteiro sem slides")
    elif roteiro.get("imagem") and slides[0].get("tipo") != "capa":
        erros.append("com imagem, o primeiro slide é a capa")
    elif not roteiro.get("imagem") and slides[0].get("tipo") not in ("numero", "regua", "texto"):
        erros.append("sem imagem, o primeiro slide é o próprio dado (numero ou regua) ou um texto")
    if any(s.get("tipo") == "capa" for s in slides[1:]):
        erros.append("a capa só pode ser o primeiro slide")
    if len(slides) > 8:
        erros.append(f"{len(slides)} slides: o máximo é 8")
    sublinhados = 0
    for i, s in enumerate(slides, 1):
        if s.get("tipo") not in ("capa", "numero", "texto", "lista", "regua", "cta"):
            erros.append(f"slide {i}: tipo desconhecido {s.get('tipo')!r}")
        campos = [(k, s[k]) for k in ("titulo", "texto", "fonte", "numero") if s.get(k)]
        campos += [(f"item {j}", " ".join(it)) for j, it in enumerate(s.get("itens") or [], 1)]
        for nome, valor in campos:
            for rx, motivo in PROIBIDO:
                if rx.search(valor):
                    erros.append(f"slide {i}, {nome}: {motivo}")
            lim = LIMITE_PALAVRAS.get(nome)
            n = len(valor.replace("*", "").split())
            if lim and n > lim:
                erros.append(f"slide {i}, {nome}: {n} palavras (máximo {lim}); corte texto")
            sublinhados += valor.count("*") // 2
        for j, (marca, _) in enumerate(s.get("itens") or [], 1):
            if re.fullmatch(r"0?\d[.)]?", marca.strip()):
                erros.append(f"slide {i}, item {j}: a marca da lista tem de ser um dado (ano, valor), não um número de ordem")
        if s.get("tipo") == "lista" and len(s.get("itens") or []) > 4:
            erros.append(f"slide {i}: lista com mais de 4 itens")
        if s.get("tipo") == "regua" and s.get("escala") not in ESCALAS:
            erros.append(f"slide {i}: escala tem de ser uma de {list(ESCALAS)}")
    if sublinhados > 2:
        erros.append(f"{sublinhados} frases sublinhadas: o destaque amarelo é raro, use no máximo 2 no carrossel")
    if erros:
        raise RoteiroInvalido("\n  ".join(["roteiro recusado:"] + erros))


def marcar(texto):
    """Escapa o texto e troca *frase* pelo sublinhado amarelo."""
    t = html.escape(texto)
    return re.sub(r"\*(.+?)\*", r'<span class="u">\1</span>', t)


def regua(s):
    esc = ESCALAS[s["escala"]]
    lo, hi, largura, vao = esc["min"], esc["max"], 888, 4
    util = largura - vao * (len(esc["faixas"]) - 1)
    partes, x, xv = [], 0.0, None
    v = max(lo, min(hi, float(s["valor"])))
    for k, (a, b, cor, rot) in enumerate(esc["faixas"]):
        w = util * (b - a) / (hi - lo)
        fim = " fim" if k == len(esc["faixas"]) - 1 else ""
        partes.append(f'<i class="faixa{fim}" style="left:{x:.1f}px;width:{w:.1f}px;background:{cor}"></i>')
        if rot:
            if k == 0:
                partes.append(f'<span class="rot" style="left:0">{html.escape(rot)}</span>')
            elif fim:
                partes.append(f'<span class="rot" style="right:0">{html.escape(rot)}</span>')
            else:
                partes.append(f'<span class="rot" style="left:{x + w / 2:.1f}px;transform:translateX(-50%)">{html.escape(rot)}</span>')
        if xv is None and (a <= v < b or (fim and v == b)):
            xv = x + w * (v - a) / (b - a)
            cor_valor = cor
        x += w + vao
    partes.append(f'<b class="marcador" style="left:{xv:.1f}px"></b>')
    return '<div class="regua">' + "".join(partes) + "</div>", cor_valor


def miolo(s):
    tipo, h = s["tipo"], []
    if tipo == "numero":
        h.append(f'<p class="num">{marcar(s["numero"])}</p>')
    elif tipo == "regua":
        desenho, cor = regua(s)
        h.append(f'<p class="num" style="color:{cor}">{marcar(s["numero"])}</p>')
    else:
        h.append(f'<h1 class="t1">{marcar(s["titulo"])}</h1>')
    if tipo == "regua":
        h.append(desenho)
    if s.get("texto"):
        h.append(f'<p class="t2">{marcar(s["texto"])}</p>')
    if tipo == "lista":
        h.append('<dl class="lista">' + "".join(
            f"<dt>{marcar(a)}</dt><dd>{marcar(b)}</dd>" for a, b in s["itens"]) + "</dl>")
    if s.get("fonte"):
        h.append(f'<p class="fonte">Fonte: {marcar(s["fonte"])}</p>')
    return "".join(h)


def pagina(s, formato, imagem, camada="", primeiro=False):
    css = (AQUI / "pecas.css").read_text(encoding="utf-8").replace("FONTES/", FONTES.as_uri() + "/")
    tipo = s["tipo"]
    com_dominio = primeiro or tipo == "cta"
    img = f'<img class="imagem" src="{imagem}" alt="">' if tipo == "capa" and imagem else ""
    rodape = (f'<div class="rodape"><img src="{SIMBOLO.as_uri()}" alt="">'
              + (f"<span>{DOMINIO}</span>" if com_dominio else "") + "</div>")
    return (f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>{css}</style></head>'
            f'<body class="{camada}"><div class="peca {formato} tipo-{tipo}">{img}'
            f'<div class="miolo">{miolo(s)}</div>{rodape}</div></body></html>')


def foto(pg, html_doc, formato, destino, transparente=False):
    # A página é aberta de um arquivo: só assim o Chromium carrega as fontes e as imagens locais.
    arquivo = Path(tempfile.gettempdir()) / "eb-peca.html"
    arquivo.write_text(html_doc, encoding="utf-8")
    pg.set_viewport_size({"width": 1080, "height": ALTURA[formato]})
    pg.goto(arquivo.as_uri(), wait_until="load")
    pg.evaluate("document.fonts.ready")
    faltando = pg.evaluate("""() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src)
        .concat([...document.fonts].filter(f => f.status === 'error').map(f => f.family))""")
    if faltando:
        raise RoteiroInvalido(f"{destino.name}: não carregou {faltando}")
    sobra = pg.evaluate("""() => { const m = document.querySelector('.miolo');
        return m.scrollHeight - m.clientHeight; }""")
    if sobra > 1:
        raise RoteiroInvalido(f"{destino.name}: o texto passa {sobra}px da área. Corte palavras; não diminua a letra.")
    pg.screenshot(path=str(destino), omit_background=transparente, type="png")


def duracao(s):
    if s["tipo"] == "capa":
        return 2.5
    if s["tipo"] == "cta":
        return 4.0
    palavras = sum(len(str(s.get(k, "")).split()) for k in ("titulo", "texto", "numero"))
    palavras += sum(len(" ".join(it).split()) for it in s.get("itens") or [])
    return round(max(3.5, min(7.5, 1.6 + palavras / 3.0)), 2)


def video(pg, roteiro, imagem, saida, audio, tmp):
    segmentos = []
    for i, s in enumerate(roteiro["slides"], 1):
        fundo, texto = tmp / f"v{i:02d}-fundo.png", tmp / f"v{i:02d}-texto.png"
        foto(pg, pagina(s, "v", imagem, "so-fundo", i == 1), "v", fundo)
        foto(pg, pagina(s, "v", imagem, "so-texto", i == 1), "v", texto, transparente=True)
        d, seg = duracao(s), tmp / f"seg{i:02d}.mp4"
        if i == 1:  # a capa já abre pronta: é o quadro que aparece no feed
            filtro = "[0:v][1:v]overlay=0:0,format=yuv420p"
        else:       # o texto sobe 32px e aparece em 0,45 s, só quando o slide muda
            filtro = ("[1:v]format=rgba,fade=in:st=0.15:d=0.45:alpha=1[t];"
                      "[0:v][t]overlay=x=0:y='32*pow(1-min(1,max(0,(t-0.15)/0.45)),3)':eval=frame,format=yuv420p")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-framerate", "30", "-t", str(d), "-i", str(fundo),
                        "-loop", "1", "-framerate", "30", "-t", str(d), "-i", str(texto),
                        "-filter_complex", filtro, "-r", "30", "-c:v", "libx264", "-preset", "veryfast",
                        "-crf", "20", "-tune", "stillimage", str(seg)], check=True)
        segmentos.append((seg, d))
    lista = tmp / "lista.txt"
    lista.write_text("".join(f"file '{p}'\n" for p, _ in segmentos))
    total = sum(d for _, d in segmentos)
    so_video = tmp / "so-video.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lista), "-c", "copy", str(so_video)], check=True)
    if audio:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(so_video), "-i", str(audio), "-map", "0:v", "-map", "1:a",
                        "-af", f"afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5", "-t", f"{total:.2f}",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(saida)], check=True)
    else:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(so_video), "-c", "copy", "-movflags", "+faststart", str(saida)], check=True)
    return total


def baixar_imagem(ref, base, tmp):
    if not ref:
        return None
    if re.match(r"https?://", ref):
        destino = tmp / "capa-original"
        with urllib.request.urlopen(ref, timeout=60) as r, open(destino, "wb") as f:
            shutil.copyfileobj(r, f)
        return destino.as_uri()
    p = Path(ref)
    p = p if p.is_absolute() else (base / p)
    if not p.exists():
        raise RoteiroInvalido(f"imagem não encontrada: {p}")
    return p.resolve().as_uri()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("roteiro")
    ap.add_argument("--saida", required=True)
    ap.add_argument("--audio")
    ap.add_argument("--sem-video", action="store_true")
    a = ap.parse_args()

    caminho = Path(a.roteiro).resolve()
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    try:
        checar(roteiro)
    except RoteiroInvalido as e:
        sys.exit(str(e))
    nome, formato = roteiro["nome"], roteiro.get("formato", "q")
    saida = Path(a.saida)
    saida.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
        tmp = Path(t)
        imagem = baixar_imagem(roteiro.get("imagem"), caminho.parent, tmp)
        nav = p.chromium.launch()
        pg = nav.new_page(device_scale_factor=1)
        try:
            feitos = []
            for i, s in enumerate(roteiro["slides"], 1):
                destino = saida / f"{nome}-carrossel-{i:02d}.png"
                foto(pg, pagina(s, formato, imagem, primeiro=(i == 1)), formato, destino)
                feitos.append(destino)
            capa = roteiro["slides"][0]
            foto(pg, pagina(capa, "q", imagem, primeiro=True), "q", saida / f"{nome}-card.png")
            foto(pg, pagina(capa, "v", imagem, primeiro=True), "v", saida / f"{nome}-capa-video.png")
            feitos += [saida / f"{nome}-card.png", saida / f"{nome}-capa-video.png"]
            if not a.sem_video:
                total = video(pg, roteiro, imagem, saida / f"{nome}-video.mp4", a.audio, tmp)
                feitos.append(saida / f"{nome}-video.mp4")
                print(f"vídeo: {total:.1f} s")
        except RoteiroInvalido as e:
            sys.exit(f"roteiro recusado:\n  {e}")
        finally:
            nav.close()
    for f in feitos:
        print(f)


if __name__ == "__main__":
    main()
