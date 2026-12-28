"""Põe o cabeçalho único do site (logo, 4 itens, botão EB Pro, menu do celular) nas páginas internas."""
# Uso: python3 scripts/cabecalho.py (na raiz do repositório).
import re, sys
CSS = """<style id="cab-eb">
/* Cabeçalho único do site: mesmos valores de assets/eb.css (brand kit). Não editar página por página. */
.top{position:sticky;top:0;z-index:30;background:rgba(13,14,16,.9);background:light-dark(rgba(255,255,255,0.9), rgba(13,14,16,.9));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-bottom:1px solid #26272c;border-bottom:1px solid light-dark(#e3e5e9, #26272c)}
.top .wrap{display:flex;align-items:center;gap:28px;height:68px;min-height:0;max-width:1180px;margin:0 auto;padding:0 24px}
.top .logo{display:flex;align-items:center;gap:12px;text-decoration:none;color:#fff;color:light-dark(#131416, #fff)}
.top .logo img{width:40px;height:auto;border-radius:2px}
.top .logo b{font-family:"Inter Tight","SF Pro Display",system-ui,sans-serif;font-weight:800;font-size:1.15rem;letter-spacing:-.01em}
.top .nav{display:flex;gap:26px;margin-left:auto;font-size:.92rem}
.top .nav a{font-weight:600;font-size:.92rem;text-decoration:none;color:#a3a3a3;color:light-dark(#565962, #a3a3a3)}
.top .nav a:hover,.top .nav a[aria-current]{color:#fff;color:light-dark(#131416, #fff)}
.top .btn-pro{display:inline-flex;align-items:center;min-height:40px;padding:0 16px;font-family:Inter,"SF Pro Text",system-ui,sans-serif;font-weight:700;font-size:.78rem;letter-spacing:.04em;text-transform:uppercase;text-decoration:none;border-radius:8px;border:1.5px solid rgba(255,255,255,.45);border:1.5px solid light-dark(rgba(15,23,42,0.405), rgba(255,255,255,.45));color:#fff;color:light-dark(#131416, #fff);white-space:nowrap}
.top .btn-pro:hover{border-color:#fff;border-color:light-dark(#858b93, #fff);background:rgba(255,255,255,.06);background:light-dark(rgba(15,23,42,0.054), rgba(255,255,255,.06))}
.top .menu-eb{display:none;margin-left:auto;width:44px;height:44px;place-items:center;background:transparent;border:1px solid #333;border:1px solid light-dark(#d6d9de, #333);border-radius:8px;color:#fff;color:light-dark(#131416, #fff);cursor:pointer}
.top .menu-mob{display:block;margin:0;border-top:1px solid #26272c;border-top:1px solid light-dark(#e3e5e9, #26272c);padding:8px 24px 16px;background:#0d0e10;background:light-dark(#f5f6f8, #0d0e10)}
.top .menu-mob[hidden]{display:none}
.top .menu-mob a{display:block;padding:12px 0;border-bottom:1px solid #333;border-bottom:1px solid light-dark(#d6d9de, #333);text-decoration:none;font-weight:600;color:#fff;color:light-dark(#131416, #fff)}
.top .menu-mob a:last-child{border-bottom:0}
@media (max-width:860px){.top .nav,.top .btn-pro{display:none}.top .menu-eb{display:grid}}
</style>"""
JS = """<script id="cab-eb-js">(function(){var b=document.querySelector('.menu-eb'),m=document.getElementById('menu-eb');if(!b||!m)return;
b.addEventListener('click',function(){var a=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',a?'false':'true');m.hidden=a;});
m.addEventListener('click',function(e){if(e.target.tagName==='A'){m.hidden=true;b.setAttribute('aria-expanded','false');}});})();</script>"""
def header(p, atual):
    def a(href, txt, chave):
        cur = ' aria-current="page"' if chave == atual else ''
        return f'<a href="{p}{href}"{cur}>{txt}</a>'
    nav = a("indicadores/", "Plataforma", "indicadores") + a("paineis/#brasil", "Brasil", "brasil") + a("#pesquisa", "Pesquisa", "pesquisa") + a("biblioteca/", "Biblioteca", "biblioteca") + a("planos/", "Planos", "planos")
    mob = "".join(f'<a href="{p}{h}">{t}</a>' for h, t in [("indicadores/", "Plataforma: o ciclo hoje"), ("graficos/", "Gráficos: todas as métricas"), ("brasil/", "Bitcoin no Brasil"), ("etfs/", "ETFs de bitcoin"), ("#pesquisa", "Pesquisa e textos"), ("biblioteca/", "Biblioteca gratuita"), ("relatorio/?utm_source=site&amp;utm_medium=eb&amp;utm_campaign=menu", "Relatório 2027 grátis"), ("pro/?utm_source=site&amp;utm_medium=eb&amp;utm_campaign=menu", "EB Pro")])
    return (f'<header class="top">\n  <div class="wrap">\n'
            f'    <a class="logo" href="{p}" aria-label="Estratégia Bitcoin, início"><img src="{p}assets/marca/logo.png" alt="" width="40" height="29"><b>Estratégia Bitcoin</b></a>\n'
            f'    <nav class="nav" aria-label="Principal">{nav}</nav>\n'
            f'    <a class="btn-pro" href="{p}cadastro/?utm_source=site&amp;utm_medium=eb&amp;utm_campaign=topo">Criar conta grátis</a>\n'
            f'    <button class="menu-eb" type="button" aria-expanded="false" aria-controls="menu-eb" aria-label="Abrir menu"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h16M2 10h16M2 15h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>\n'
            f'  </div>\n  <nav class="menu-mob" id="menu-eb" aria-label="Menu" hidden>{mob}</nav>\n</header>')
PAGINAS = {"biblioteca": "biblioteca", "relatorio": "relatorio", "obrigado": "", "bitcoin-x-cdi": "brasil", "premio-brasil": "brasil"}  # as páginas de dados estão na Plataforma (scripts/plataforma.py)
for pasta, atual in PAGINAS.items():
    f = f"{pasta}/index.html"; h = open(f, encoding="utf-8").read()
    h, n = re.subn(r'<header class="top">.*?</header>', lambda _: header("../", atual), h, count=1, flags=re.S); assert n == 1, f
    h = re.sub(r'\n?<style id="cab-eb">.*?</style>', '', h, flags=re.S); h = h.replace('</head>', CSS + '\n</head>', 1)
    h = re.sub(r'\n?<script id="cab-eb-js">.*?</script>', '', h, flags=re.S); h = h.replace('</body>', JS + '\n</body>', 1)
    open(f, "w", encoding="utf-8").write(h); print(f, "ok")
