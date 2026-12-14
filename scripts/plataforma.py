"""Põe as páginas de dados do site dentro da Plataforma (casca comum de assets/plataforma.css e assets/plataforma.js).
Uso: python3 scripts/plataforma.py (na raiz do repositório). Pode rodar de novo: só mexe no que ainda não foi trocado.
Tira de cada página o cabeçalho antigo, a faixa de ferramentas, o convite da newsletter e o rodapé (a casca põe os seus)
e troca o título de propaganda por um título de painel. Não rodar scripts/cabecalho.py nestas páginas."""
import re

PAGINAS = {
    # pasta: (data-pagina, trilha, título, subtítulo ou None para manter)
    "indicadores": ("indicadores", 'Visão geral · <span class="vivo">ao vivo</span>', "O ciclo do bitcoin hoje",
                    "A Zona Richter, o Termômetro e os números do dia, com preço e rede ao vivo. Todas as métricas, com o histórico inteiro, estão em <a href=\"../graficos/\">Gráficos</a>."),
    "etfs": ("etfs", "Painéis · ETFs de bitcoin", "ETFs de bitcoin",
             "Quanto bitcoin os ETFs à vista dos EUA compram ou vendem por dia, quanto guardam no total e o que fazem os fundos de bitcoin brasileiros. Atualizado todo dia."),
    "brasil": ("brasil", 'Painéis · Brasil · <span class="vivo">ao vivo</span>', "Bitcoin no Brasil",
               "Bitcoin em reais, Prêmio Brasil ao vivo, bitcoin contra CDI e poupança, imposto na venda, fundos brasileiros e o que diz a lei. Dado público, atualizado sozinho."),
    "dca": ("dca", "Ferramentas · Calculadora DCA", "Calculadora DCA guiada pela Escala de Richter", None),
    "aprenda": ("aprenda", "Academia · Aprenda on-chain", "Aprenda on-chain", None),
    "metricas": ("metricas", "Academia · Catálogo de métricas", "Catálogo de métricas", None),
}

def tira(h, padrao):
    return re.sub(padrao, "", h, flags=re.S)

for pasta, (pag, trilha, titulo, sub) in PAGINAS.items():
    f = f"{pasta}/index.html"
    h = open(f, encoding="utf-8").read()
    h = tira(h, r'<style id="cab-eb">.*?</style>\s*')
    h = tira(h, r'<header class="top">.*?</header>\s*')
    h = tira(h, r'<nav class="ferr".*?</nav>\s*')
    h = tira(h, r'<script id="cab-eb-js">.*?</script>\s*')
    h = tira(h, r'<section class="cta".*?</section>\s*')
    h = tira(h, r'<footer class="foot">.*?</footer>\s*')
    if 'href="../assets/plataforma.css"' not in h:
        h = h.replace("</head>", '<link rel="stylesheet" href="../assets/plataforma.css">\n</head>', 1)
    h = re.sub(r"<body(\s[^>]*)?>", '<body class="pl">', h, count=1)
    if "assets/plataforma.js" not in h:
        h = h.replace("</body>", f'<script src="../assets/plataforma.js" defer data-pagina="{pag}"></script>\n</body>', 1)
    # título de painel no lugar do título de propaganda
    m = re.search(r'(<section class="hero"[^>]*>\s*<div class="wrap">\s*)<p class="rotulo">.*?</p>\s*<h1 class="disp" id="t-hero">.*?</h1>(\s*<p class="hero-sub">.*?</p>)?', h, re.S)
    if m:
        novo_sub = f'\n  <p class="hero-sub">{sub}</p>' if sub else (m.group(2) or "")
        h = h[:m.start()] + m.group(1) + f'<p class="pl-trilha">{trilha}</p>\n  <h1 class="disp" id="t-hero">{titulo}</h1>' + novo_sub + h[m.end():]
    open(f, "w", encoding="utf-8").write(h)
    print("ok", f, "pl-trilha" in h)
