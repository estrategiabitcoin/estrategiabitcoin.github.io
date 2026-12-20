"""Gera os modelos dos e-mails de login do EB (Supabase Auth) em supabase/templates/.
Uso: python3 scripts/emails_auth.py. Depois, colar cada arquivo em Supabase > Authentication > Emails > Templates
(assunto em supabase/templates/assuntos.json). Só funciona com SMTP próprio ligado (Resend, remetente
Estratégia Bitcoin <acesso@estrategiabitcoin.com.br>). HTML de e-mail: tabelas e estilo inline, sem CSS externo."""
import json, os

FONTE = "Arial,Helvetica,sans-serif"
LOGO = "https://estrategiabitcoin.com.br/assets/marca/logo.png"

def botao(url, texto):
    return f'''<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#fddd10" style="border-radius:9px;background:#fddd10;">
          <a href="{url}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:{FONTE};font-size:15px;font-weight:bold;line-height:1;color:#111111;text-decoration:none;border-radius:9px;">{texto}</a>
        </td></tr></table>'''

def reserva(url):
    return f'''<p style="margin:22px 0 0;font-family:{FONTE};font-size:13px;line-height:1.6;color:#6d727e;">Se o botão não abrir, copie e cole este endereço no navegador:<br>
          <a href="{url}" target="_blank" style="color:#21428b;word-break:break-all;">{url}</a></p>'''

def pagina(assunto, previa, titulo, texto, acao, aviso):
    return f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{assunto}</title>
</head>
<body style="margin:0;padding:0;background:#f2f3f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">{previa}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f2f3f5" style="background:#f2f3f5;">
  <tr><td align="center" style="padding:32px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #e3e5e9;border-radius:14px;overflow:hidden;">
      <tr><td bgcolor="#0d0e10" style="background:#0d0e10;padding:18px 28px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="vertical-align:middle;"><img src="{LOGO}" width="40" height="29" alt="" style="display:block;border:0;border-radius:2px;"></td>
          <td style="vertical-align:middle;padding-left:11px;font-family:{FONTE};font-size:17px;font-weight:bold;color:#ffffff;">Estratégia Bitcoin</td>
        </tr></table>
      </td></tr>
      <tr><td bgcolor="#fddd10" style="background:#fddd10;height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
      <tr><td style="padding:32px 28px 26px;">
        <h1 style="margin:0 0 12px;font-family:{FONTE};font-size:22px;line-height:1.3;color:#131416;">{titulo}</h1>
        <p style="margin:0 0 26px;font-family:{FONTE};font-size:15px;line-height:1.6;color:#3f424a;">{texto}</p>
        {acao}
      </td></tr>
      <tr><td style="padding:0 28px 28px;">
        <p style="margin:0;padding-top:16px;border-top:1px solid #e3e5e9;font-family:{FONTE};font-size:13px;line-height:1.6;color:#6d727e;">{aviso}</p>
      </td></tr>
    </table>
    <p style="margin:20px 0 0;max-width:520px;font-family:{FONTE};font-size:12px;line-height:1.6;color:#8a8e98;text-align:center;">
      Estratégia Bitcoin · Inteligência de mercado do bitcoin, com o olhar do Brasil<br>
      <a href="https://estrategiabitcoin.com.br" target="_blank" style="color:#6d727e;">estrategiabitcoin.com.br</a> · <a href="mailto:contato.estrategiabitcoin@gmail.com" style="color:#6d727e;">contato.estrategiabitcoin@gmail.com</a><br>
      Conteúdo educativo e informativo; não é recomendação de investimento.
    </p>
  </td></tr>
</table>
</body>
</html>
'''

URL = "{{ .ConfirmationURL }}"
VALE = f'<p style="margin:18px 0 0;font-family:{FONTE};font-size:13px;line-height:1.6;color:#6d727e;">O link vale por 1 hora e só funciona uma vez.</p>'
NAO_PEDIU = "Não pediu este acesso? Pode ignorar este e-mail: ninguém entra na sua conta sem clicar no link."

MODELOS = {
  # chave: (assunto, prévia, título, texto, botão ou None, aviso)
  "magic_link": ("Seu link de acesso ao Estratégia Bitcoin",
                 "Clique para entrar na plataforma do Estratégia Bitcoin.",
                 "Seu link de acesso",
                 "Clique no botão para entrar na sua conta do Estratégia Bitcoin, sem senha.",
                 "Entrar no Estratégia Bitcoin", NAO_PEDIU),
  "confirmation": ("Confirme seu e-mail no Estratégia Bitcoin",
                   "Confirme o e-mail para entrar na plataforma do Estratégia Bitcoin.",
                   "Confirme seu e-mail",
                   "Falta um clique para entrar no Estratégia Bitcoin: confirme que este e-mail é seu.",
                   "Confirmar e entrar", "Não pediu este acesso? Pode ignorar este e-mail: nenhuma conta é criada sem a confirmação."),
  "invite": ("Seu acesso ao Estratégia Bitcoin foi liberado",
             "Seu acesso foi liberado. Clique para entrar.",
             "Seu acesso foi liberado",
             "O Estratégia Bitcoin liberou o acesso para este e-mail. Clique no botão para entrar na plataforma.",
             "Entrar no Estratégia Bitcoin", "Não esperava este convite? Pode ignorar este e-mail ou responder para contato.estrategiabitcoin@gmail.com."),
  "email_change": ("Confirme o novo e-mail no Estratégia Bitcoin",
                   "Confirme a troca de e-mail da sua conta.",
                   "Confirme o novo e-mail",
                   "Você pediu para trocar o e-mail da sua conta de <b>{{ .Email }}</b> para <b>{{ .NewEmail }}</b>. Clique no botão para confirmar.",
                   "Confirmar o novo e-mail", "Não pediu essa troca? Ignore este e-mail e escreva para contato.estrategiabitcoin@gmail.com."),
  "recovery": ("Redefinir o acesso ao Estratégia Bitcoin",
               "Clique para redefinir o acesso à sua conta.",
               "Redefinir o acesso",
               "Recebemos um pedido para redefinir o acesso à sua conta do Estratégia Bitcoin. Clique no botão para continuar.",
               "Redefinir o acesso", "Não pediu isso? Pode ignorar este e-mail: nada muda na sua conta."),
  "reauthentication": ("Seu código de confirmação do Estratégia Bitcoin",
                       "Use o código para confirmar a ação na sua conta.",
                       "Seu código de confirmação",
                       "Digite este código no site para confirmar a ação na sua conta do Estratégia Bitcoin:",
                       None, "Não pediu este código? Pode ignorar este e-mail: nada muda na sua conta."),
}

def main():
    pasta = "supabase/templates"
    os.makedirs(pasta, exist_ok=True)
    assuntos = {}
    for chave, (assunto, previa, titulo, texto, rotulo, aviso) in MODELOS.items():
        if rotulo:
            acao = botao(URL, rotulo) + VALE + reserva(URL)
        else:
            acao = f'<p style="margin:0;font-family:{FONTE};font-size:32px;font-weight:bold;letter-spacing:6px;color:#131416;background:#f2f3f5;border-radius:10px;padding:16px 20px;display:inline-block;">{{{{ .Token }}}}</p>'
        open(f"{pasta}/{chave}.html", "w", encoding="utf-8").write(pagina(assunto, previa, titulo, texto, acao, aviso))
        assuntos[chave] = assunto
    json.dump(assuntos, open(f"{pasta}/assuntos.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("ok", len(assuntos), "modelos")

if __name__ == "__main__":
    main()
