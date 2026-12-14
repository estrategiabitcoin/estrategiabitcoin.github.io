"""Põe a versão de cada arquivo do site (?v=<8 letras do hash do conteúdo>) nos links de assets/*.js e assets/*.css das páginas.
Por quê: a Cloudflare manda o navegador guardar JS e CSS por 4 horas. Sem a versão, quem já visitou o site pode
ver a página nova com um script velho (foi o que sumiu com as compras e vendas da Calculadora DCA em 14/12/2026).
Uso: python3 scripts/versao.py (na raiz do repositório), sempre que mudar algum arquivo de assets/. Pode rodar de novo à vontade."""
import hashlib, pathlib, re

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PADRAO = re.compile(r'((?:src|href)=")([^"#?]*assets/[^"#?]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(")')
cache = {}

def versao(arq):
    if arq not in cache:
        cache[arq] = hashlib.md5(arq.read_bytes()).hexdigest()[:8] if arq.is_file() else None
    return cache[arq]

mudou = 0
for pagina in RAIZ.rglob("*.html"):
    if any(p in pagina.parts for p in (".git", "node_modules", "modelo")):
        continue
    h = pagina.read_text(encoding="utf-8")
    def troca(m):
        url = m.group(2)
        if url.startswith(("http:", "https:", "//")):
            return m.group(0)
        arq = (RAIZ / url.lstrip("/")) if url.startswith("/") else (pagina.parent / url)
        v = versao(arq.resolve())
        return m.group(0) if not v else f"{m.group(1)}{url}?v={v}{m.group(3)}"
    novo = PADRAO.sub(troca, h)
    if novo != h:
        pagina.write_text(novo, encoding="utf-8"); mudou += 1
print(f"{mudou} páginas com a versão dos arquivos atualizada")
