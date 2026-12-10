// Robô do EB no Telegram. "/start <código>" liga a conversa à conta Pro (o código sai do botão em /membros/,
// vale 30 minutos e só uma vez); "/parar" desliga. O Telegram manda o segredo no cabeçalho
// X-Telegram-Bot-Api-Secret-Token (definido no setWebhook); sem ele, nada é processado.
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { EnviarTelegram } from "../_shared/avisos/index.ts";

export interface DepsTelegram { banco: Banco; telegram: EnviarTelegram; segredo: string; siteUrl: string }

export function criarHandlerTelegram(deps: DepsTelegram) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    if (!deps.segredo || req.headers.get("x-telegram-bot-api-secret-token") !== deps.segredo) return json({ erro: "nao_autorizado" }, 401);
    let upd: any;
    try { upd = await req.json(); } catch (_) { return json({ ok: true }, 200); }
    const msg = upd?.message;
    const chatId = Number(msg?.chat?.id);
    const texto = String(msg?.text ?? "").trim();
    if (!chatId || msg?.chat?.type !== "private") return json({ ok: true }, 200);

    const m = texto.match(/^\/start(?:@\w+)?\s+([a-f0-9]{36})$/i);
    if (m) {
      const r = await deps.banco.rpc<{ ok: boolean; pro?: boolean }>("vincular_telegram", { p_token: m[1].toLowerCase(), p_chat_id: chatId });
      await deps.telegram(chatId, r.ok
        ? "Pronto: os alertas do EB Pro vão chegar aqui. Para desligar, mande /parar. Conteúdo educativo, não é recomendação."
        : `Esse código expirou ou já foi usado. Gere outro em ${deps.siteUrl}membros/ e toque de novo em "Ligar o Telegram".`);
      return json({ ok: true }, 200);
    }
    if (/^\/parar(?:@\w+)?$/i.test(texto)) {
      await deps.banco.rpc("desvincular_telegram", { p_chat_id: chatId });
      await deps.telegram(chatId, "Alertas desligados nesta conversa. Para ligar de novo, use o botão em /membros/.");
      return json({ ok: true }, 200);
    }
    await deps.telegram(chatId, `Este é o robô de alertas do EB Pro. Para ligar, entre em ${deps.siteUrl}membros/ e toque em "Ligar o Telegram".`);
    return json({ ok: true }, 200);
  };
}
