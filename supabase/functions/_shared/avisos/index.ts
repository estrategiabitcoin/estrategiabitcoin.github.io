// Envio de avisos do EB Pro: Telegram (canal do Pro), WhatsApp (Cloud API da Meta) e e-mail (Resend), e o preço ao vivo do Bitcoin.
// Só fetch, sem dependências. As chaves ficam nos segredos do Supabase, nunca no site.

// modelo: mensagem de modelo aprovado pela Meta (alertas e boletim: começa a conversa);
// texto: resposta livre, só dentro das 24 h depois de a pessoa escrever (ativação, PARAR).
export type EnviarWhatsapp = (waId: string, texto: string, tipo: "modelo" | "texto") => Promise<boolean>;
export type EnviarEmail = (para: string, assunto: string, texto: string) => Promise<boolean>;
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

export function criarEmail(apiKey: string, remetente: string, fetchFn: typeof fetch = fetch): EnviarEmail {
  return async (para, assunto, texto) => {
    if (!apiKey || !remetente) return false;
    const r = await fetchFn("https://api.resend.com/emails", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from: remetente, to: [para], subject: assunto, text: texto }),
    });
    if (!r.ok) console.error("[email] envio recusado", r.status);
    return r.ok;
  };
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
export interface CanalTelegram { id: string; titulo: string }
export interface Telegram {
  configurado(): boolean;
  enviar(chatId: string, html: string): Promise<boolean>;
  descobrirCanal(): Promise<CanalTelegram | null>;
  criarConvite(chatId: string): Promise<string | null>;
  nomeDoBot(): Promise<string | null>;
}

export function escaparHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function criarTelegram(token: string, fetchFn: typeof fetch = fetch): Telegram {
  const api = async (metodo: string, corpo: Record<string, unknown> = {}) => {
    const r = await fetchFn(`https://api.telegram.org/bot${token}/${metodo}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; result?: unknown; description?: string } | null;
    if (!r.ok || !j?.ok) { console.error("[telegram]", metodo, r.status, j?.description ?? ""); return null; }
    return j.result;
  };
  return {
    configurado: () => !!token,
    async enviar(chatId, html) {
      if (!token || !chatId) return false;
      const res = await api("sendMessage", { chat_id: chatId, text: html.slice(0, 4000), parse_mode: "HTML", link_preview_options: { is_disabled: true } });
      return res != null;
    },
    // O canal em que o bot virou administrador (ou o último canal em que ele leu uma mensagem), nas últimas 24 horas.
    async descobrirCanal() {
      if (!token) return null;
      const ups = await api("getUpdates", { allowed_updates: ["my_chat_member", "channel_post"], limit: 100 }) as any[] | null;
      let achado: CanalTelegram | null = null;
      for (const u of ups ?? []) {
        const m = u.my_chat_member, c = m?.chat ?? u.channel_post?.chat;
        if (!c || c.type !== "channel") continue;
        if (m && !["administrator", "creator"].includes(m.new_chat_member?.status)) { if (achado?.id === String(c.id)) achado = null; continue; }
        achado = { id: String(c.id), titulo: String(c.title ?? "") };
      }
      return achado;
    },
    async criarConvite(chatId) {
      const res = await api("createChatInviteLink", { chat_id: chatId, name: "EB Pro" }) as { invite_link?: string } | null;
      return res?.invite_link ?? null;
    },
    async nomeDoBot() {
      const res = await api("getMe") as { username?: string } | null;
      return res?.username ?? null;
    },
  };
}
