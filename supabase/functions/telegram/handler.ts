// Receptor do bot do Telegram (@eb_alertas_bot). Só processa chamada com o segredo do webhook, guardado no vault.
// Canal ou grupo: anota onde o bot entrou (telegram_chats), para ligar o canal do Pro.
// Conversa direta: "/start <código>" liga o Telegram à conta do site (código de uso único, 30 minutos); "/parar" desliga.
// O bot nunca responde em canal nem em grupo.
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { Telegram } from "../_shared/avisos/index.ts";

export interface DepsReceptor { banco: Banco; telegram: Telegram; siteUrl: string }

export function criarHandlerTelegram(deps: DepsReceptor) {
  const pagina = `${deps.siteUrl}alertas/`;
  const link = `<a href="${pagina}">${pagina.replace(/^https:\/\//, "")}</a>`;
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    const segredo = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
    let ok = false;
    if (segredo) { try { ok = await deps.banco.rpc<boolean>("telegram_webhook_confere", { p_token: segredo }); } catch (_) { ok = false; } }
    if (!ok) return json({ erro: "nao_autorizado" }, 401);
    let u: any;
    try { u = await req.json(); } catch (_) { return json({ ok: true }, 200); }
    try {
      const membro = u?.my_chat_member;
      const chat = membro?.chat ?? u?.channel_post?.chat ?? u?.message?.chat;
      if (!chat?.id) return json({ ok: true }, 200);

      if (chat.type !== "private") {
        if (["channel", "group", "supergroup"].includes(chat.type)) {
          await deps.banco.rpc("telegram_chat_visto", { p_chat_id: chat.id, p_tipo: chat.type, p_titulo: String(chat.title ?? ""),
            p_situacao: membro ? String(membro.new_chat_member?.status ?? "") || null : null });
        }
        return json({ ok: true }, 200);
      }

      if (membro) {   // a pessoa bloqueou o bot: para de tentar escrever para ela
        if (membro.new_chat_member?.status === "kicked") await deps.banco.rpc("telegram_desvincular", { p_chat_id: chat.id });
        return json({ ok: true }, 200);
      }

      const texto = String(u.message?.text ?? "").trim();
      const inicio = texto.match(/^\/start(?:@\w+)?\s+([0-9a-f]{32})$/i);
      if (inicio) {
        const r = await deps.banco.rpc<{ ok: boolean }>("telegram_vincular", { p_codigo: inicio[1].toLowerCase(), p_chat_id: chat.id });
        await deps.telegram.enviar(String(chat.id), r?.ok
          ? `<b>Pronto, o seu Telegram está ligado.</b>\n\nOs alertas que você criar no site chegam aqui.\n\nCriar ou apagar alertas: ${link}\nPara parar de receber: /parar\n\nConteúdo educativo, não é recomendação.`
          : `Este link expirou ou já foi usado. Abra ${link} e toque de novo em “Ligar o meu Telegram”.`);
      } else if (/^\/?(parar|stop|sair)\b/i.test(texto)) {
        await deps.banco.rpc("telegram_desvincular", { p_chat_id: chat.id });
        await deps.telegram.enviar(String(chat.id), `Pronto, os seus alertas não chegam mais aqui. Para ligar de novo: ${link}`);
      } else {
        await deps.telegram.enviar(String(chat.id), `Este é o robô de alertas do Estratégia Bitcoin. Para receber os seus alertas aqui, entre em ${link} e toque em “Ligar o meu Telegram”.\n\nEu não respondo perguntas. Para falar com a gente: contato.estrategiabitcoin@gmail.com`);
      }
    } catch (e) {
      console.error("[telegram]", e instanceof Error ? e.message : e);
      return json({ erro: "tente_de_novo" }, 500);   // o Telegram reenvia
    }
    return json({ ok: true }, 200);
  };
}
