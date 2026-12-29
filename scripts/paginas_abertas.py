"""Atualiza as páginas abertas (/bitcoin-x-cdi/ e /premio-brasil/) e o sitemap.xml a partir de ferramentas/painel_brasil.json.
Por quê: as páginas abrem sem conta e precisam chegar prontas ao Google e a quem está sem JavaScript, com o número do dia no HTML.
Troca só o que está entre <!--AUTO:nome--> e <!--/AUTO:nome-->. Uso: python3 scripts/paginas_abertas.py (na raiz)."""
import json, pathlib, re

R = pathlib.Path(__file__).resolve().parent.parent
D = json.loads((R / "ferramentas/painel_brasil.json").read_text(encoding="utf-8"))
M = [dict(zip(D["mensal"]["cols"], l)) for l in D["mensal"]["linhas"]]
MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()
def reais(v): return "R$ " + f"{v:,.0f}".replace(",", ".")
def pct(v, c=2): return ("+" if v >= 0 else "−") + f"{abs(v):.{c}f}".replace(".", ",") + "%"
def dia(s): a, m, d = s.split("-"); return f"{int(d)} de {MESES[int(m) - 1]} de {a}"

def trocar(pagina, valores):
    f = R / pagina; h = f.read_text(encoding="utf-8")
    for k, v in valores.items():
        h, n = re.subn(rf"(<!--AUTO:{k}-->).*?(<!--/AUTO:{k}-->)", lambda m: m.group(1) + v + m.group(2), h, flags=re.S)
        assert n == 1, f"{pagina}: marcador {k} apareceu {n} vezes"
    f.write_text(h, encoding="utf-8")

def rende(i):
    """R$ 100 aplicados no fim do mês i, até o último mês da série."""
    cdi = 100.0
    for l in M[i + 1:]: cdi *= 1 + (l["cdi"] or 0) / 100
    return M[-1]["btc_brl"] / M[i]["btc_brl"] * 100, cdi

def bitcoin_x_cdi():
    n = len(M) - 1; prazos = [(a, *rende(n - 12 * a)) for a in (1, 3, 5, 10) if n - 12 * a >= 0]
    v = {a: (b, c) for a, b, c in prazos}
    def frase(a): b, c = v[a]; return f"Em {a} anos, R$ 100 viraram {reais(b)} em bitcoin e {reais(c)} no CDI."
    ganhou5, ganhou10 = v[5][0] > v[5][1], v[10][0] > v[10][1]
    meio = " A conta muda com o prazo. " if ganhou5 != ganhou10 else " "
    vence = lambda b, c: '<span class="c-btc g">Bitcoin</span>' if b > c else '<span class="c-cdi g">CDI</span>'
    t1 = "".join(f'<tr><td>{a} ano{"s" if a > 1 else ""}</td><td>{reais(b)}</td><td>{reais(c)}</td><td>{vence(b, c)}</td></tr>' for a, b, c in prazos)
    dez = [(l["m"][:4], *rende(i)) for i, l in enumerate(M) if l["m"].endswith("-12") and i < n]
    t2 = "".join(f'<tr><td>{a}</td><td>{reais(b)}</td><td>{reais(c)}</td><td>{vence(b, c)}</td></tr>' for a, b, c in reversed(dez))
    cab = lambda p: f'<table><thead><tr><th scope="col">{p}</th><th scope="col">Em bitcoin</th><th scope="col">No CDI</th><th scope="col">Rendeu mais</th></tr></thead><tbody>'
    trocar("bitcoin-x-cdi/index.html", {
        "lide": frase(5) + meio + frase(10),
        "data": f'Conta de {dia(D["mensal"]["ultimo_preco"])}, sem imposto nem taxas. O mês atual ainda está em aberto. Dados: Banco Central e Bitview.',
        "prazos": cab("Há") + t1 + "</tbody></table>", "anos": cab("Fim de") + t2 + "</tbody></table>"})

def premio():
    """A leitura é a mediana de 30 dias: o dia solto tem ruído, porque o dólar (PTAX, 13h) e o fechamento das corretoras (21h) têm horários diferentes."""
    r = D["premio"]["resumo"]; v, a, b = r["m30"], r["p10"], r["p90"]
    onde = "dentro do normal" if a <= v <= b else ("acima do normal" if v > b else "abaixo do normal")
    lado = "mais caro" if v >= 0 else "mais barato"; semsinal = pct(abs(v)).lstrip("+")
    W, H, X = 860, 150, 24; lo, hi = min(-1.0, v - .4), max(3.0, v + .4)
    x = lambda z: X + (W - 2 * X) * (z - lo) / (hi - lo)
    marcas = "".join(f'<line x1="{x(g):.1f}" x2="{x(g):.1f}" y1="92" y2="100" stroke="var(--texto-suave)"/><text x="{x(g):.1f}" y="122" text-anchor="middle" font-size="15" fill="var(--texto-suave)">{pct(g, 0) if g else "0%"}</text>'
                     for g in range(-20, 21) if lo <= g <= hi)
    svg = (f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Régua do Prêmio Brasil: {pct(v)}, com a faixa normal de {pct(a, 1)} a {pct(b, 1)}">'
           f'<rect x="{X}" y="64" width="{W - 2 * X}" height="28" rx="6" fill="var(--linha)"/><rect x="{x(a):.1f}" y="64" width="{x(b) - x(a):.1f}" height="28" fill="var(--cdi)" opacity=".55"/>'
           f'<rect x="{x(v) - 3:.1f}" y="52" width="6" height="52" rx="3" fill="var(--btc)"/><text x="{x(v):.1f}" y="38" text-anchor="middle" font-size="24" font-weight="700" fill="var(--btc)">{pct(v)}</text>{marcas}</svg>')
    fora = reais(1000 * abs(v) / 100)
    trocar("premio-brasil/index.html", {
        "lide": f'Nos últimos 30 dias, o bitcoin custou em geral {semsinal} {lado} no Brasil do que lá fora. Está {onde}.',
        "data": f'Leitura de {dia(r["d"])}, atualizada todo dia. Histórico desde 2020.',
        "cartoes": f'<div class="hoje"><div class="cartao numero"><b>{pct(v)}</b><span>mediana dos últimos 30 dias</span></div><div class="cartao numero"><b>{pct(a, 1)} a {pct(b, 1)}</b><span>faixa normal desde 2020</span></div></div>',
        "grafico": svg,
        "exemplo": f'<p>Numa compra de R$ 1.000 feita aqui, isso dá cerca de {fora} {"a mais" if v >= 0 else "a menos"} do que o preço de fora. A taxa da corretora e o spread entram por cima. Compare o preço final entre corretoras antes de comprar.</p>'})

def sitemap():
    hoje = D["gerado_em"][:10]; fixas = ["", "bitcoin-x-cdi/", "premio-brasil/", "relatorio/", "biblioteca/", "planos/", "pro/", "cadastro/", "metricas/", "aprenda/", "textos/"]
    diarias = {"", "bitcoin-x-cdi/", "premio-brasil/"}
    itens = "".join(f'  <url><loc>https://estrategiabitcoin.com.br/{p}</loc>{f"<lastmod>{hoje}</lastmod>" if p in diarias else ""}</url>\n' for p in fixas)
    (R / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + itens + "</urlset>\n", encoding="utf-8")

bitcoin_x_cdi(); premio(); sitemap(); print("páginas abertas e sitemap atualizados")
