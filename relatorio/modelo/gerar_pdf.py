"""Gera o PDF do relatório anual do Estratégia Bitcoin a partir de capa.html e corpo.html.

Uso (na pasta do repositório):
    pip install playwright pypdf && python -m playwright install chromium
    python relatorio/modelo/gerar_pdf.py

Saída: relatorio/pdf/estrategia-bitcoin-outlook-2027.pdf (mesmo nome de sempre, para não quebrar
links já enviados). Para uma edição nova, copie capa.html e corpo.html, troque o texto e o
SAIDA/TITULO abaixo.
"""
from pathlib import Path
from io import BytesIO
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI.parent / "pdf" / "estrategia-bitcoin-outlook-2027.pdf"
TITULO = "Bitcoin em 2027 · Relatório anual do Estratégia Bitcoin"

RODAPE = """
<div style="width:100%;font-family:'IBM Plex Mono',monospace;font-size:7px;color:#8a8a8a;
            padding:0 19mm;display:flex;justify-content:space-between;letter-spacing:.06em">
  <span>ESTRATÉGIA BITCOIN · BITCOIN EM 2027</span>
  <span><span class="pageNumber"></span></span>
</div>"""
TOPO = """<div style="width:100%;height:4px;display:flex;margin-top:-1px;-webkit-print-color-adjust:exact">
  <i style="flex:1;background:#27934b"></i><i style="flex:1;background:#fddd10"></i><i style="flex:1;background:#21428b"></i></div>"""


def imprimir(pagina, arquivo, **opcoes):
    pagina.goto(arquivo.as_uri(), wait_until="networkidle")
    pagina.evaluate("document.fonts.ready")
    return pagina.pdf(format="A4", print_background=True, **opcoes)


def main():
    with sync_playwright() as p:
        nav = p.chromium.launch()
        pg = nav.new_page()
        capa = imprimir(pg, AQUI / "capa.html", margin={"top": "0", "right": "0", "bottom": "0", "left": "0"})
        corpo = imprimir(pg, AQUI / "corpo.html", prefer_css_page_size=True, display_header_footer=True,
                         header_template=TOPO, footer_template=RODAPE)
        nav.close()

    out = PdfWriter()
    for parte in (capa, corpo):
        for folha in PdfReader(BytesIO(parte)).pages:
            out.add_page(folha)
    out.add_metadata({"/Title": TITULO, "/Author": "Estratégia Bitcoin",
                      "/Subject": "Relatório anual: bancos, dados on-chain e cenários para 2027"})
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    with open(SAIDA, "wb") as f:
        out.write(f)
    print(f"{SAIDA} · {len(out.pages)} páginas · {SAIDA.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
