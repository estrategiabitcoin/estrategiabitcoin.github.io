// Envio de avisos do EB Pro: Telegram (Bot API) e e-mail (Resend), e o preço ao vivo do Bitcoin.
// Só fetch, sem dependências. As chaves ficam nos segredos do Supabase, nunca no site.

export type EnviarTelegram = (chatId: number, texto: string) => Promise<boolean>;
export type EnviarEmail = (para: string, assunto: string, texto: string) => Promise<boolean>;
export type BuscarPreco = () => Promise<number>;

export function criarTelegram(token: string, fetchFn: typeof fetch = fetch): EnviarTelegram {
  return async (chatId, texto) => {
    if (!token) return false;
    const r = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: texto, disable_web_page_preview: true }),
    });
    if (!r.ok) console.error("[telegram] envio recusado", r.status);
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
