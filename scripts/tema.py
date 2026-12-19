#!/usr/bin/env python3
"""Modo claro e escuro do site (como no SkyNeo): Claro · Auto · Escuro.

O site nasceu escuro. Este script reescreve as cores do CSS para light-dark(CLARO, ESCURO): o escuro fica exatamente
como era e o claro sai de um mapa por papel da cor (fundo, texto, linha, sombra) e pelo tipo de bloco:
  normal     fundo escuro ou nenhum: branco vira quase preto, cinza claro vira cinza escuro, fundo escuro vira claro;
  vivo       fundo colorido (botão amarelo, verde): nada muda, nem o texto (var(--fundo) vira o hex escuro fixo);
  invertido  fundo branco ou var(--texto) (botão marcado, pino da régua): fica escuro e o texto escuro vira branco.
Cor de destaque clara em texto (amarelo, verde claro) ganha uma versão escura no claro; em fundo ela fica.
Antes de cada declaração reescrita fica a original, para navegador antigo que não entende light-dark().
Não mexe em: seções .light (já são claras), folha da carta, figura do relatório, imagens e @media print.

Faz, em todos os .css de assets/, nos <style> das páginas (menos relatorio/modelo, que vira PDF), no CSS de
scripts/cabecalho.py e no CSS que assets/graficos.js injeta:
  1. cor de cada declaração -> light-dark(claro, escuro);
  2. tira color-scheme:dark e põe no começo: color-scheme light dark e as trocas por data-theme;
  3. no <head> de cada página: a linha que aplica o tema salvo antes de pintar (sem piscar) e o assets/tema.js
     (botões Claro, Auto e Escuro, cores dos gráficos e dos SVG).
Rodar de novo não estraga: o que já tem light-dark() fica como está. Rode depois de scripts/cabecalho.py.

Uso: python3 scripts/tema.py            (reescreve no lugar; depois rode scripts/versao.py)
     python3 scripts/tema.py --conferir (só conta)
"""
import argparse, colorsys, re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
COR = re.compile(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.]+\s*)?\)')
VAR = re.compile(r'var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)')
CHAVE_TEMA = "eb-tema"
CABECA = ':root{color-scheme:light dark}:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n'
ESCURO_FUNDO_INV = "#1b1e24"   # o "branco" dos botões marcados, no claro
# variáveis que ficam como estão (feitas para as seções claras, ou cor de zona)
VAR_FIXA = re.compile(r'^--(claro|tinta|z-)')
# variáveis neutras do tema escuro (as que viram)
VAR_NEUTRA = re.compile(r'^--(fundo|superficie|linha|texto)')

FUNDOS = {"0d0e10": "f5f6f8", "0c0d0f": "f5f6f8", "0f1012": "f2f3f5", "111111": "f5f6f8", "121316": "f2f3f5", "131416": "f2f3f5",
          "131417": "f2f3f5", "15161a": "eff1f4", "0d0d0d": "f5f6f8", "141414": "f2f3f5", "17181b": "ffffff", "17181c": "ffffff",
          "171717": "ffffff", "1e1f23": "eef0f3", "1b1b1b": "eef0f3", "1f1f1f": "eef0f3", "1a1a1a": "eef0f3", "1b1c20": "eef0f3",
          "222222": "e9ebee", "262626": "e6e8ec", "26272c": "e3e5e9", "2c2d33": "dcdfe4", "2b2b2b": "e3e5e9", "14171f": "eef1f6"}
LINHAS = {"26272c": "e3e5e9", "262626": "e3e5e9", "2c2d33": "dcdfe4", "2b2b2b": "e1e3e7", "333333": "d6d9de", "383a41": "cdd0d6",
          "3a3a3a": "cdd0d6", "3a3b41": "cdd0d6", "404040": "c8cbd1", "4a4a4a": "bfc2c8", "4a4b52": "b9bcc3", "555555": "a9acb3",
          "1f1f1f": "e3e5e9", "222222": "e1e3e7", "1e1f23": "e1e3e7", "666666": "9a9da5"}


def hex6(c):
    c = c.lstrip("#")
    if len(c) in (3, 4):
        c = "".join(x * 2 for x in c[:3])
    return c[:6].lower()


def ler(c):
    if c.startswith("#"):
        h = c.lstrip("#")
        a = 1.0
        if len(h) == 8:
            a = int(h[6:8], 16) / 255
        elif len(h) == 4:
            a = int(h[3] * 2, 16) / 255
        h = hex6(c)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a
    n = [float(x) for x in re.findall(r'[\d.]+', c)]
    return int(n[0]), int(n[1]), int(n[2]), (n[3] if len(n) > 3 else 1.0)


def escrever(r, g, b, a=1.0):
    r, g, b = (max(0, min(255, int(round(x)))) for x in (r, g, b))
    if a >= 0.999:
        return "#%02x%02x%02x" % (r, g, b)
    return "rgba(%d,%d,%d,%s)" % (r, g, b, ("%.3f" % a).rstrip("0").rstrip("."))


def hls(r, g, b):
    return colorsys.rgb_to_hls(r / 255, g / 255, b / 255)


def de_hls(h, l, s):
    r, g, b = colorsys.hls_to_rgb(h, max(0, min(1, l)), max(0, min(1, s)))
    return r * 255, g * 255, b * 255


def luminancia(r, g, b):
    def c(x):
        x /= 255
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b)


def neutra(r, g, b):
    return max(r, g, b) - min(r, g, b) < 28


def escurecer(r, g, b, alvo=0.2):
    """Escurece uma cor clara (amarelo, verde claro) até ler bem em fundo branco."""
    h, l, s = hls(r, g, b)
    while l > 0.08 and luminancia(*de_hls(h, l, s)) > alvo:
        l -= 0.02
    return de_hls(h, l, min(1, s * 1.05))


def claro_de(c, papel, tipo="normal"):
    """Cor do modo claro para a cor escura c."""
    r, g, b, a = ler(c)
    h, l, s = hls(r, g, b)
    hx = hex6(escrever(r, g, b))
    if tipo == "vivo":
        return c
    if tipo == "invertido" and neutra(r, g, b) and a >= 0.999:
        if l > 0.85 and papel in ("fundo", "linha"):
            return ESCURO_FUNDO_INV
        if l < 0.3 and papel == "texto":
            return "#ffffff"
    if a < 0.999:
        if neutra(r, g, b):
            if l > 0.85:
                return escrever(15, 23, 42, min(1, a * 0.9))
            if papel == "sombra":
                return escrever(15, 23, 42, round(min(a, 0.5) * 0.35, 3))
            if a >= 0.6:
                return escrever(255, 255, 255, a)
            return escrever(15, 23, 42, round(a * 0.45, 3))
        if papel == "texto" and luminancia(r, g, b) > 0.3:
            return escrever(*escurecer(r, g, b), a)
        return escrever(r, g, b, min(1, a * 1.5)) if a < 0.3 else c
    if neutra(r, g, b):
        if papel == "fundo":
            if hx in FUNDOS:
                return "#" + FUNDOS[hx]
            if l < 0.35:
                return escrever(*de_hls(0.6, 0.97 - l * 0.4, 0.08))
            if l > 0.85:
                return ESCURO_FUNDO_INV
            return c
        if papel == "linha":
            if hx in LINHAS:
                return "#" + LINHAS[hx]
            if l < 0.45:
                return escrever(*de_hls(0.6, 1 - l * 0.55, 0.08))
            return escrever(*de_hls(0.6, max(0.55, 1 - l * 0.6), 0.06))
        if papel == "sombra":
            return c
        if l < 0.25:
            return c
        l2 = 1 - l
        if 0.35 < l < 0.75:
            l2 = min(l2, 0.42) if l > 0.55 else min(1 - l, 0.46)
        return escrever(*de_hls(0.62, max(0.08, min(0.5, l2)), 0.07 if l2 > 0.2 else 0.08))
    # colorida
    if papel == "fundo":
        if l < 0.28:
            return escrever(*de_hls(h, 0.93, min(0.7, s)))
        return c
    if papel == "linha":
        if l < 0.3:
            return escrever(*de_hls(h, 0.82, min(0.6, s)))
        return c
    if papel == "sombra":
        return c
    if luminancia(r, g, b) > 0.3:
        return escrever(*escurecer(r, g, b))
    return c


PAPEL_PROP = [
    (re.compile(r'^(color|fill|stroke|caret-color|text-decoration(-color)?|-webkit-text-fill-color|accent-color|column-rule(-color)?)$'), "texto"),
    (re.compile(r'^(background(-color|-image)?)$'), "fundo"),
    (re.compile(r'^(border|border-(top|right|bottom|left)(-color)?|border-color|outline(-color)?|scrollbar-color)$'), "linha"),
    (re.compile(r'^(box-shadow|text-shadow|filter)$'), "sombra"),
]


def papel_de(prop):
    if prop.startswith("--"):
        n = prop.lower()
        if re.search(r'fundo|superficie|bg|painel|card', n):
            return "fundo"
        if re.search(r'linha|borda|grade|grid', n):
            return "linha"
        return "texto"
    for rx, p in PAPEL_PROP:
        if rx.match(prop):
            return p
    return None


DECL = re.compile(r'([\w-]+)(\s*:\s*)([^;{}]+?)(\s*!important)?(\s*)(?=;|}|$)')


class Conversor:
    def __init__(self, variaveis):
        self.vars = variaveis   # nome -> cor escura literal
        self.n = 0
        self.claro_escuro = False

    def tipo_bloco(self, decls):
        tipo = "normal"
        for prop, val in decls:
            if papel_de(prop) != "fundo" or prop.startswith("--") or "light-dark(" in val:
                continue
            for v in VAR.findall(val):
                if re.match(r'^--texto', v):
                    return "invertido"
                cor = self.vars.get(v)
                if cor and not VAR_NEUTRA.match(v):
                    r, g, b, a = ler(cor)
                    if a > 0.6 and (not neutra(r, g, b) or hls(r, g, b)[1] > 0.8):
                        tipo = "vivo"
            for c in COR.findall(val):
                r, g, b, a = ler(c)
                l = hls(r, g, b)[1]
                if a > 0.6 and neutra(r, g, b) and l > 0.85:
                    return "invertido"
                if a > 0.6 and not neutra(r, g, b) and l > 0.28:
                    tipo = "vivo"
        return tipo

    def bloco(self, sel, corpo):
        s = sel.strip()
        # some com o color-scheme escuro fixo (o tema manda); as seções .light continuam claras
        if (not re.search(r'(^|[\s,>+~(])\.light\b', s) or ".pl .light" in s) and "data-theme" not in s:
            corpo = re.sub(r'\s*color-scheme\s*:\s*dark\s*(;|(?=}|$))', '', corpo)
        if re.search(r'(^|[\s,>+~(])\.light\b', s) and ".pl .light" not in s:
            if not self.claro_escuro:
                return corpo
            corpo = re.sub(r'\s*color-scheme\s*:\s*light\s*(;|(?=}|$))', '', corpo)
        if re.search(r'carta-folha|\.figura|(^|[\s,>])img\b|^@|^from$|^to$|^\d+%$', s):
            return corpo
        decls = [(m.group(1).lower(), m.group(3)) for m in DECL.finditer(corpo)]
        tipo = self.tipo_bloco(decls)
        # rodar de novo: propriedade que já ganhou light-dark() neste bloco fica como está (a primeira é a reserva)
        feitas = {p for p, v in decls if "light-dark(" in v}

        def troca(m):
            prop, sep, val, imp, esp = m.group(1), m.group(2), m.group(3), m.group(4) or "", m.group(5)
            pl = prop.lower()
            p = papel_de(pl)
            if pl in ("--claro", "--claro-sup") and self.claro_escuro:
                p = "fundo"
            if not p or "light-dark(" in val or pl in feitas or (pl.startswith("--") and VAR_FIXA.match(pl) and not (self.claro_escuro and re.match(r'^--(claro|tinta)', pl))):
                return m.group(0)
            novo = val
            if COR.search(val):
                if pl.startswith("--"):
                    cor0 = COR.search(val).group(0)
                    r, g, b, a = ler(cor0)
                    if not neutra(r, g, b) and a > 0.6:
                        return m.group(0)   # variável de destaque fica; quem usa decide
                novo = COR.sub(lambda c: "light-dark(%s, %s)" % (claro_de(c.group(0), p, tipo), c.group(0)), val)
                novo = re.sub(r'light-dark\(([^,()]+), \1\)', r'\1', novo)
            if p in ("texto", "fundo", "linha") and VAR.search(novo) and not pl.startswith("--"):
                def troca_var(v):
                    nome = v.group(1)
                    cor = self.vars.get(nome)
                    if not cor or VAR_FIXA.match(nome):
                        return v.group(0)
                    if tipo == "vivo" and VAR_NEUTRA.match(nome) and p == "texto":
                        return cor                       # texto em botão colorido: o escuro de sempre
                    if p == "texto" and not VAR_NEUTRA.match(nome) and tipo == "normal":
                        cl = claro_de(cor, "texto", tipo)
                        if cl.lower() != cor.lower():
                            return "light-dark(%s, %s)" % (cl, v.group(0))
                    return v.group(0)
                novo = VAR.sub(troca_var, novo)
            if novo == val:
                return m.group(0)
            self.n += 1
            if pl.startswith("--"):
                return "%s%s%s%s%s" % (prop, sep, novo, imp, esp)
            return "%s%s%s%s;%s%s%s%s%s" % (prop, sep, val, imp, prop, sep, novo, imp, esp)

        return DECL.sub(troca, corpo)

    def css(self, css, cabeca=True):
        """Reescreve um CSS inteiro. Pula @media print e @keyframes."""
        # página que pinta as seções .light de escuro (redefine --claro com cor escura): aí elas seguem o tema
        m = re.search(r'--claro\s*:\s*(#[0-9a-fA-F]{3,8})', css)
        self.claro_escuro = bool(m and hls(*ler(m.group(1))[:3])[1] < 0.35)
        protegido = []
        for m in re.finditer(r'@(media\s+print|keyframes|-webkit-keyframes)[^{]*\{', css):
            i, prof = m.end(), 1
            while i < len(css) and prof:
                prof += {"{": 1, "}": -1}.get(css[i], 0)
                i += 1
            protegido.append((m.start(), i))

        def bloco(m):
            if any(a <= m.start() < b for a, b in protegido):
                return m.group(0)
            pre = m.group(1)
            sel = re.sub(r'/\*.*?\*/', '', pre, flags=re.S).split(";")[-1]
            return pre + "{" + self.bloco(sel, m.group(2)) + "}"

        out = re.sub(r'([^{}]*)\{([^{}]*)\}', bloco, css)
        if cabeca and CABECA.strip() not in out:
            m = re.match(r'(\s*/\*.*?\*/\s*)', out, re.S)
            i = m.end() if m else 0
            out = out[:i] + CABECA + out[i:]
        return out


def cabeca_html(prefixo):
    return ('<script>try{var t=localStorage.getItem("%s");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>\n'
            '<script src="%sassets/tema.js"></script>') % (CHAVE_TEMA, prefixo)


def paginas():
    for f in sorted(RAIZ.rglob("*.html")):
        rel = f.relative_to(RAIZ)
        if rel.parts[0] in (".git", "node_modules") or str(rel).startswith("relatorio/modelo"):
            continue
        yield f, rel


def colher_variaveis(textos):
    v = {}
    for t in textos:
        for m in re.finditer(r'(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\))', t):
            v.setdefault(m.group(1), m.group(2))
    return v


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--conferir", action="store_true")
    a = ap.parse_args()
    folhas = sorted(list((RAIZ / "assets").glob("*.css")) + list((RAIZ / "assets" / "pro").glob("*.css")))
    textos = [f.read_text() for f in folhas] + [f.read_text() for f, _ in paginas()]
    conv = Conversor(colher_variaveis(textos))
    feitos = 0

    def grava(f, antes, depois, rotulo):
        nonlocal feitos
        print(f"{rotulo}: {conv.n} declarações")
        conv.n = 0
        if depois != antes and not a.conferir:
            f.write_text(depois)
            feitos += 1

    for f in folhas:
        s = f.read_text()
        grava(f, s, conv.css(s), str(f.relative_to(RAIZ)))
    for f, rel in paginas():
        s = f.read_text()
        novo = re.sub(r'(<style[^>]*>)(.*?)(</style>)', lambda m: m.group(1) + conv.css(m.group(2)) + m.group(3), s, flags=re.S)
        if 'assets/tema.js' not in novo and "<head>" in novo:
            novo = novo.replace("<head>", "<head>\n" + cabeca_html("../" * (len(rel.parts) - 1)), 1)
        if novo != s or conv.n:
            grava(f, s, novo, str(rel))
    # CSS dentro de scripts/cabecalho.py (para rodar de novo sem perder o tema)
    f = RAIZ / "scripts" / "cabecalho.py"
    if f.exists():
        s = f.read_text()
        novo = re.sub(r'(CSS = """<style id="cab-eb">)(.*?)(</style>""")', lambda m: m.group(1) + conv.css(m.group(2), cabeca=False) + m.group(3), s, flags=re.S)
        grava(f, s, novo, "scripts/cabecalho.py")
    # CSS que assets/graficos.js injeta (texto entre aspas, linha a linha)
    f = RAIZ / "assets" / "graficos.js"
    s = f.read_text()
    i = s.find('css.textContent=')
    j = s.find('document.head.appendChild(css);', i)
    if i > 0 and j > 0:
        trecho = s[i:j]
        novo_t = re.sub(r'"([^"]*\{[^"]*\}[^"]*)"', lambda m: '"' + conv.css(m.group(1), cabeca=False) + '"', trecho)
        grava(f, s, s[:i] + novo_t + s[j:], "assets/graficos.js (CSS)")
    print(f"arquivos alterados: {feitos}")


if __name__ == "__main__":
    main()
