"""Gera /membros/laboratorio/ (Laboratório do EB Pro) a partir da calculadora grátis /dca/.

A calculadora é uma só: dca/index.html. O que é só do Pro fica dentro de comentários
<!--SO-PRO ... SO-PRO--> e o que é só do grátis entre <!--SO-GRATIS--> e <!--/SO-GRATIS-->.
Este script tira o bloco grátis, descomenta o bloco Pro, acerta os caminhos (a página
fica um nível mais fundo), põe noindex e a trava de acesso do EB Pro.

Rodar depois de qualquer mudança em dca/index.html:
    python scripts/gerar_laboratorio.py
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = RAIZ / "dca" / "index.html"
DESTINO = RAIZ / "membros" / "laboratorio" / "index.html"

TRAVA_CSS = """<style>
html.pro-trava main,html.pro-trava .ferr{visibility:hidden}
#trava{max-width:720px;margin:40px auto;padding:0 20px;font-family:Inter,system-ui,sans-serif;color:#fff}
#trava a{color:#fddd10}
</style>"""

TRAVA_JS = """<script>window.EB_PRO_LAB=true;document.documentElement.classList.add("pro-trava");</script>"""

TRAVA_FIM = """<script src="../../assets/pro/config.js"></script>
<script src="../../assets/pro/cliente.js" data-raiz="../../"></script>
<script>
/* Trava do EB Pro: a página só aparece para quem tem acesso ativo. */
(function(){
  var box=document.getElementById("trava"), EB=window.EB;
  function msg(h){box.innerHTML=h;box.hidden=false;}
  if(!EB||!EB.configurado()){msg("<p>O EB Pro ainda não está configurado neste endereço.</p>");return;}
  EB.rpc("meu_perfil").then(function(p){
    if(p&&p.pro){document.documentElement.classList.remove("pro-trava");box.hidden=true;window.dispatchEvent(new Event("resize"));return;}
    if(!p){msg("<p><b>O Laboratório é do EB Pro.</b> Entre com o seu e-mail para continuar.</p><p><a href='../../entrar/?volta=%2Fmembros%2Flaboratorio%2F'>Entrar</a> · <a href='../../pro/'>Conhecer o EB Pro</a></p>");return;}
    msg("<p><b>O Laboratório é do EB Pro.</b> A sua conta ainda não tem acesso.</p><p><a href='../../pro/'>Conhecer o EB Pro</a></p>");
  }).catch(function(){msg("<p>Não foi possível conferir o seu acesso agora. Tente recarregar a página.</p>");});
})();
</script>"""


def gerar():
    s = ORIGEM.read_text(encoding="utf-8")
    s, n_gr = re.subn(r"<!--SO-GRATIS-->.*?<!--/SO-GRATIS-->\n?", "", s, flags=re.S)
    s, n_pro = re.subn(r"<!--SO-PRO\s?(.*?)\s?SO-PRO-->", r"\1", s, flags=re.S)
    if not n_gr or not n_pro:
        raise SystemExit("Marcadores SO-PRO / SO-GRATIS não encontrados em dca/index.html")
    s = s.replace('"../', '"../../').replace("'../", "'../../")
    s = re.sub(r"<title>.*?</title>", "<title>Laboratório de estratégias · EB Pro</title>", s, count=1, flags=re.S)
    s = s.replace("<head>", "<head>\n" + TRAVA_JS + '\n<meta name="robots" content="noindex">', 1)
    s = s.replace("</head>", TRAVA_CSS + "\n</head>", 1)
    s = re.sub(r'(<body[^>]*>)', r'\1\n<div id="trava"><p>Conferindo o seu acesso ao EB Pro…</p></div>', s, count=1)
    s = s.replace("Calculadora DCA · Escala de Richter</p>", "EB Pro · Laboratório de estratégias</p>", 1)
    s = s.replace("</body>", TRAVA_FIM + "\n</body>", 1)
    s = s.replace("<html", "<!-- Gerado por scripts/gerar_laboratorio.py a partir de dca/index.html. Não edite aqui. -->\n<html", 1)
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(s, encoding="utf-8")
    print(f"{DESTINO.relative_to(RAIZ)}: gerado ({n_pro} blocos Pro, {n_gr} bloco grátis removido)")


if __name__ == "__main__":
    gerar()
