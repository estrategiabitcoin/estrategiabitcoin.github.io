// Envio de avisos do EB Pro: Telegram (canal do Pro), WhatsApp (Cloud API da Meta) e e-mail (Resend), e o preço ao vivo do Bitcoin.
// Só fetch, sem dependências. As chaves ficam nos segredos do Supabase, nunca no site.

// modelo: mensagem de modelo aprovado pela Meta (alertas e boletim: começa a conversa);
// texto: resposta livre, só dentro das 24 h depois de a pessoa escrever (ativação, PARAR).
export type EnviarWhatsapp = (waId: string, texto: string, tipo: "modelo" | "texto") => Promise<boolean>;
export interface MensagemEmail { para: string; assunto: string; texto: string; html?: string }
// Envia vários de uma vez (um e-mail por pessoa, ninguém vê os outros). Devolve quantos o Resend aceitou.
// chave: identifica o envio; repetida em 24 h, o Resend não manda de novo.
export type EnviarEmails = (msgs: MensagemEmail[], chave: string) => Promise<number>;
export type BuscarPreco = () => Promise<number>;

export interface ConfigWhatsapp {
  token: string;          // token permanente do usuário de sistema (Meta Business)
  numeroId: string;       // phone_number_id do número do EB na Cloud API
  modelo: string;         // nome do modelo aprovado, com uma variável no corpo: {{1}}
  idioma?: string;        // padrão pt_BR
  versao?: string;        // versão da Graph API, padrão v23.0
}

// Variável de modelo não aceita quebra de linha, tabulação nem mais de 4 espaços seguidos.
export function textoParaModelo(t: string): string {
  return t.replace(/\s*\n+\s*/g, " · ").replace(/\t/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, 1000);
}

export function criarWhatsapp(cfg: ConfigWhatsapp, fetchFn: typeof fetch = fetch): EnviarWhatsapp {
  return async (waId, texto, tipo) => {
    if (!cfg.token || !cfg.numeroId || (tipo === "modelo" && !cfg.modelo)) return false;
    const corpo = tipo === "modelo"
      ? { messaging_product: "whatsapp", to: waId, type: "template",
          template: { name: cfg.modelo, language: { code: cfg.idioma || "pt_BR" },
                      components: [{ type: "body", parameters: [{ type: "text", text: textoParaModelo(texto) }] }] } }
      : { messaging_product: "whatsapp", to: waId, type: "text", text: { body: texto.slice(0, 4000), preview_url: false } };
    const r = await fetchFn(`https://graph.facebook.com/${cfg.versao || "v23.0"}/${cfg.numeroId}/messages`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(corpo),
    });
    if (!r.ok) console.error("[whatsapp] envio recusado", r.status);
    return r.ok;
  };
}

// Resend, envio em lote (até 100 por chamada). Plano grátis: 100 e-mails por dia, somados aos links de login.
export const RESPONDER_PARA = "contato.estrategiabitcoin@gmail.com";
export function criarEmails(apiKey: string, remetente: string, fetchFn: typeof fetch = fetch): EnviarEmails {
  return async (msgs, chave) => {
    if (!apiKey || !remetente) return 0;
    let aceitos = 0;
    for (let i = 0; i < msgs.length; i += 100) {
      const lote = msgs.slice(i, i + 100);
      try {
        const r = await fetchFn("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "Idempotency-Key": `${chave}-${i / 100}`.slice(0, 256) },
          body: JSON.stringify(lote.map((m) => ({ from: remetente, to: [m.para], reply_to: RESPONDER_PARA, subject: m.assunto, text: m.texto, ...(m.html ? { html: m.html } : {}) }))),
        });
        if (r.ok) aceitos += lote.length;
        else console.error("[email] lote recusado", r.status, (await r.text().catch(() => "")).slice(0, 200));
      } catch (e) { console.error("[email] sem resposta", e instanceof Error ? e.message : e); }
    }
    return aceitos;
  };
}

export interface CorpoEmail { titulo: string; linhas: string[]; botao: { texto: string; url: string }; rodape: string; contaUrl: string }

// O mesmo desenho dos e-mails de login (faixa preta, linha amarela, botão amarelo), sem imagem obrigatória.
export function montarEmail(c: CorpoEmail, siteUrl: string): { texto: string; html: string } {
  const f = "font-family:Arial,Helvetica,sans-serif;";
  const aviso = "Conteúdo educativo e informativo; não é recomendação de investimento.";
  const e = escaparHtml;
  const texto = [c.titulo, ...c.linhas, `${c.botao.texto}: ${c.botao.url}`, `${c.rodape} Para mudar ou parar: ${c.contaUrl}`, aviso].join("\n\n");
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${e(c.titulo)}</title></head>
<body style="margin:0;padding:0;background:#f2f3f5;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(c.linhas[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f2f3f5"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #e3e5e9;border-radius:14px;overflow:hidden;">
<tr><td bgcolor="#0d0e10" style="background:#0d0e10;padding:18px 28px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="${siteUrl}assets/marca/logo.png" width="40" height="29" alt="" style="display:block;border:0;border-radius:2px;"></td>
<td style="vertical-align:middle;padding-left:11px;${f}font-size:17px;font-weight:bold;color:#ffffff;">Estratégia Bitcoin</td></tr></table></td></tr>
<tr><td bgcolor="#fddd10" style="background:#fddd10;height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 28px 26px;"><h1 style="margin:0 0 16px;${f}font-size:22px;line-height:1.3;color:#131416;">${e(c.titulo)}</h1>
${c.linhas.map((l) => `<p style="margin:0 0 14px;${f}font-size:15px;line-height:1.6;color:#3f424a;">${e(l).replace(/\n/g, "<br>")}</p>`).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr><td bgcolor="#fddd10" style="border-radius:9px;background:#fddd10;"><a href="${e(c.botao.url)}" target="_blank" style="display:inline-block;padding:14px 28px;${f}font-size:15px;font-weight:bold;line-height:1;color:#111111;text-decoration:none;border-radius:9px;">${e(c.botao.texto)}</a></td></tr></table></td></tr>
<tr><td style="padding:0 28px 28px;"><p style="margin:0;padding-top:16px;border-top:1px solid #e3e5e9;${f}font-size:13px;line-height:1.6;color:#5d626d;">${e(c.rodape)} <a href="${e(c.contaUrl)}" target="_blank" style="color:#21428b;">Mudar ou parar os avisos</a></p></td></tr></table>
<p style="margin:20px 0 0;max-width:520px;${f}font-size:12px;line-height:1.6;color:#6d727e;text-align:center;">Estratégia Bitcoin · <a href="${siteUrl}" target="_blank" style="color:#6d727e;">estrategiabitcoin.com.br</a><br>${aviso}</p>
</td></tr></table></body></html>`;
  return { texto, html };
}

// Preço em dólar: o fechamento do dia no Bitview (dado CC BY 4.0, uso comercial com crédito), que anda a cada bloco.
// Coinbase e Kraken saíram em 19/12/2026: os termos delas não liberam repassar o preço a clientes pagos.
// Se o dado tiver mais de um dia (Bitview parado), não usa: melhor pular uma rodada do que alertar com preço velho.
export function criarBuscarPreco(fetchFn: typeof fetch = fetch, agora: () => Date = () => new Date()): BuscarPreco {
  return async () => {
    const r = await fetchFn("https://bitview.space/api/series/price_close/day1?start=-2", {
      headers: { Accept: "application/json", "User-Agent": "estrategia-bitcoin-alertas/1.0" },
    });
    if (!r.ok) throw new Error("preco_indisponivel");
    const j = await r.json() as { start?: number; data?: unknown[] };
    const dados = Array.isArray(j?.data) ? j.data : [];
    const v = Number(dados[dados.length - 1]);
    if (!(v > 0) || typeof j.start !== "number") throw new Error("preco_indisponivel");
    const dia = Date.UTC(2009, 0, 1) + (j.start + dados.length - 1) * 864e5;
    if (agora().getTime() - dia > 2 * 864e5) throw new Error("preco_velho");
    return v;
  };
}

// Telegram: o bot posta no canal privado "EB Pro · Alertas". O token fica no segredo TELEGRAM_BOT_TOKEN.
export interface ChatTelegram { id: string; tipo: string; titulo: string; situacao: string }
export interface Telegram {
  configurado(): boolean;
  enviar(chatId: string, html: string): Promise<boolean>;
  // Conversa direta: diz também quando a pessoa bloqueou o bot, para o sistema parar de tentar.
  enviarPessoal(chatId: string, html: string): Promise<"ok" | "bloqueado" | "falhou">;
  // conversas: false = só canais e grupos (antes de a página /alertas/ estar no ar); true = também a conversa direta.
  ligarWebhook(url: string, segredo: string, conversas: boolean): Promise<boolean>;
  situacaoWebhook(): Promise<{ url: string; pendentes: number; erro: string | null } | null>;
  situacaoNoChat(chatId: string): Promise<string | null>;   // administrator, member, left… do próprio bot
  criarConvite(chatId: string, validadeSegundos?: number): Promise<string | null>;   // cada convite aceita uma pessoa só
  nomeDoBot(): Promise<string | null>;
}

export function escaparHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function criarTelegram(token: string, fetchFn: typeof fetch = fetch): Telegram {
  const chamar = async (metodo: string, corpo: Record<string, unknown> = {}) => {
    const r = await fetchFn(`https://api.telegram.org/bot${token}/${metodo}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; result?: unknown; description?: string } | null;
    const ok = r.ok && !!j?.ok;
    if (!ok) console.error("[telegram]", metodo, r.status, j?.description ?? "");
    return { ok, status: r.status, result: ok ? j!.result : null };
  };
  const api = async (metodo: string, corpo: Record<string, unknown> = {}) => (await chamar(metodo, corpo)).result;
  const mensagem = (chatId: string, html: string) => ({ chat_id: chatId, text: html.slice(0, 4000), parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  return {
    configurado: () => !!token,
    async enviar(chatId, html) {
      if (!token || !chatId) return false;
      return (await chamar("sendMessage", mensagem(chatId, html))).ok;
    },
    async enviarPessoal(chatId, html) {
      if (!token || !chatId) return "falhou";
      try {
        const r = await chamar("sendMessage", mensagem(chatId, html));
        return r.ok ? "ok" : r.status === 403 ? "bloqueado" : "falhou";
      } catch (_) { return "falhou"; }
    },
    async ligarWebhook(url, segredo, conversas) {
      if (!token) return false;
      return (await chamar("setWebhook", { url, secret_token: segredo, allowed_updates: ["my_chat_member", "channel_post", ...(conversas ? ["message"] : [])], max_connections: 10 })).ok;
    },
    async situacaoWebhook() {
      const r = await api("getWebhookInfo") as { url?: string; pending_update_count?: number; last_error_message?: string } | null;
      return r ? { url: r.url ?? "", pendentes: r.pending_update_count ?? 0, erro: r.last_error_message ?? null } : null;
    },
    async situacaoNoChat(chatId) {
      const eu = await api("getMe") as { id?: number } | null;
      if (!eu?.id) return null;
      const m = await api("getChatMember", { chat_id: chatId, user_id: eu.id }) as { status?: string } | null;
      return m?.status ?? null;
    },
    async criarConvite(chatId, validadeSegundos) {
      const res = await api("createChatInviteLink", { chat_id: chatId, name: "EB Pro", member_limit: 1,
        ...(validadeSegundos ? { expire_date: Math.floor(Date.now() / 1000) + validadeSegundos } : {}) }) as { invite_link?: string } | null;
      return res?.invite_link ?? null;
    },
    async nomeDoBot() {
      const res = await api("getMe") as { username?: string } | null;
      return res?.username ?? null;
    },
  };
}
