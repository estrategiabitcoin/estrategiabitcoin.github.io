// Envio de avisos do EB Pro: WhatsApp (Cloud API da Meta) e e-mail (Resend), e o preço ao vivo do Bitcoin.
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

// Preço à vista em dólar: Coinbase; se falhar, Kraken.
export function criarBuscarPreco(fetchFn: typeof fetch = fetch): BuscarPreco {
  return async () => {
    try {
      const r = await fetchFn("https://api.coinbase.com/v2/prices/BTC-USD/spot");
      const v = Number((await r.json())?.data?.amount);
      if (r.ok && v > 0) return v;
    } catch (_) { /* tenta a próxima */ }
    const r2 = await fetchFn("https://api.kraken.com/0/public/Ticker?pair=XBTUSD");
    const j = await r2.json();
    const par = j?.result ? Object.values(j.result)[0] as { c?: string[] } : null;
    const v2 = Number(par?.c?.[0]);
    if (r2.ok && v2 > 0) return v2;
    throw new Error("preco_indisponivel");
  };
}
