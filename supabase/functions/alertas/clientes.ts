// Envio dos alertas que cada cliente criou (página /alertas/). A avaliação é do banco (avaliar_alertas_cliente), uma vez por
// fechamento; aqui só sai o que está pendente: um e-mail por pessoa, com todos os alertas do dia, e uma mensagem na conversa
// direta do Telegram. Cada canal é marcado só depois de aceito, então uma falha é tentada de novo na próxima rodada.
import type { Banco } from "../_shared/supabase.ts";
import type { EnviarEmails, MensagemEmail, Telegram } from "../_shared/avisos/index.ts";
import { escaparHtml, montarEmail } from "../_shared/avisos/index.ts";

export interface Aviso { id: number; titulo: string; texto: string; pagina: string | null }
export interface Pendente { email: string | null; email_avisos: Aviso[] | null; adiado: boolean; chat: string | null; telegram_avisos: Aviso[] | null }

const RODAPE = "Você recebe este aviso porque criou o alerta na sua conta do Estratégia Bitcoin.";

export function emailDoCliente(avisos: Aviso[], site: string): Omit<MensagemEmail, "para"> {
  const um = avisos.length === 1, titulo = um ? avisos[0].titulo : `${avisos.length} dos seus alertas dispararam`;
  return { assunto: um ? `Alerta: ${titulo}` : titulo, ...montarEmail({ titulo,
    linhas: um ? [avisos[0].texto] : avisos.map((a) => `${a.titulo}\n${a.texto}`),
    botao: um && avisos[0].pagina ? { texto: "Ver o gráfico", url: `${site}graficos/?m=${encodeURIComponent(avisos[0].pagina)}` } : { texto: "Abrir os meus alertas", url: `${site}alertas/` },
    rodape: RODAPE, contaUrl: `${site}alertas/` }, site) };
}

export function telegramDoCliente(avisos: Aviso[], site: string): string {
  const mostra = avisos.slice(0, 12);
  const blocos = mostra.map((a) => `<b>${escaparHtml(a.titulo)}</b>\n${escaparHtml(a.texto)}${a.pagina ? `\n<a href="${site}graficos/?m=${encodeURIComponent(a.pagina)}">Ver o gráfico</a>` : ""}`);
  if (avisos.length > mostra.length) blocos.push(`E mais ${avisos.length - mostra.length} na página de alertas.`);
  return `${blocos.join("\n\n")}\n\n<a href="${site}alertas/">Mudar os meus alertas</a> · Conteúdo educativo, não é recomendação.`;
}

export async function enviarAvisosClientes(d: { banco: Banco; emails: EnviarEmails; emailLigado: boolean; telegram?: Telegram; site: string }) {
  const lista = (await d.banco.rpc<Pendente[]>("avisos_a_enviar", {})) ?? [];
  const r = { pessoas: lista.length, emails: 0, telegram: 0, adiados: lista.filter((p) => p.adiado).length, bloqueados: 0, falhas: 0 };
  const ids = (a: Aviso[]) => a.map((x) => x.id);

  if (d.emailLigado) {
    const comEmail = lista.filter((p) => p.email && p.email_avisos?.length);
    for (let i = 0; i < comEmail.length; i += 100) {
      const lote = comEmail.slice(i, i + 100), avisos = lote.flatMap((p) => ids(p.email_avisos!));
      // a chave depende só do conteúdo: se o envio passou e a marcação falhou, o Resend não manda de novo
      const n = await d.emails(lote.map((p) => ({ para: p.email!, ...emailDoCliente(p.email_avisos!, d.site) })), `clientes-${avisos[0]}-${avisos.at(-1)}-${avisos.length}`);
      if (n === lote.length) { r.emails += n; await d.banco.rpc("avisos_enviados", { p_ids: avisos, p_canal: "email" }); }
      else r.falhas += lote.length;
    }
  }
  if (d.telegram?.configurado()) {
    for (const p of lista) {
      if (!p.chat || !p.telegram_avisos?.length) continue;
      const s = await d.telegram.enviarPessoal(p.chat, telegramDoCliente(p.telegram_avisos, d.site));
      if (s === "ok") { r.telegram++; await d.banco.rpc("avisos_enviados", { p_ids: ids(p.telegram_avisos), p_canal: "telegram" }); }
      else if (s === "bloqueado") { r.bloqueados++; await d.banco.rpc("telegram_desvincular", { p_chat_id: Number(p.chat) }); }
      else r.falhas++;
    }
  }
  return { ok: r.falhas === 0, modo: "clientes", ...r };
}
