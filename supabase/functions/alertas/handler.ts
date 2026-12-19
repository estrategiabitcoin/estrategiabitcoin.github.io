// Motor de alertas do EB Pro. O agendador (pg_cron, função _chamar_alertas) chama a cada 15 minutos com {"modo":"alertas"}
// e às 7h com {"modo":"boletim"}. A regra (níveis, 1 hora, 24 horas, texto) fica toda no banco
// (avaliar_alertas e boletim_diario); aqui só busca o preço, pede os alertas novos e envia.
// Canal principal desde 19/12/2026: o canal privado do Telegram do Pro (um envio por alerta).
// WhatsApp e e-mail continuam prontos, por pessoa, e só saem quando os segredos deles existirem.
// Outros modos: "telegram_ligar" (acha o canal em que o bot virou administrador, guarda, cria o convite e manda a
// mensagem de boas-vindas) e "estado" (o que está ligado). Sem nenhum canal ligado, o motor não avalia nada:
// assim nenhum alerta é gasto antes de ter para onde ir.
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { BuscarPreco, EnviarEmail, EnviarWhatsapp, Telegram } from "../_shared/avisos/index.ts";
import { escaparHtml } from "../_shared/avisos/index.ts";

export interface DepsAlertas {
  banco: Banco;
  buscarPreco: BuscarPreco;
  whatsapp: EnviarWhatsapp;
  email: EnviarEmail;
  telegram?: Telegram;
  whatsappLigado?: boolean;   // segredos do WhatsApp presentes
  emailLigado?: boolean;      // segredos do Resend presentes
  token?: string;             // ALERTAS_TOKEN, se existir como segredo da função
  autorizar?: (t: string) => Promise<boolean>;   // senão: confere com o vault ("alertas_token"), pelo banco
  siteUrl?: string;
}

interface Novo { id: string; tipo: string; texto: string; canais: string[] }
interface Destino { email: string; whatsapp_id: string | null; email_ok: boolean; whatsapp_ok: boolean }

export const TITULOS: Record<string, string> = {
  zona: "Alerta Richter: mudança de zona",
  custo_curto: "Alerta Richter: custo do curto prazo",
  custo_longo: "Alerta Richter: custo do longo prazo",
  pre_alerta: "Pré-alerta Richter",
};

export const BOAS_VINDAS = "Canal ligado. Os alertas do EB Pro chegam aqui:\n\n" +
  "• quando a Escala de Richter muda de zona (MVRV 1 e MVRV 3);\n" +
  "• quando o preço cruza o custo médio dos holders de curto ou de longo prazo;\n" +
  "• pré-alerta quando o preço chega a 5% de um desses níveis;\n" +
  "• o boletim das 7h, com o preço e a distância até cada nível.\n\n" +
  "Um cruzamento só vira alerta depois de 1 hora do outro lado, e cada nível avisa no máximo uma vez a cada 24 horas. " +
  "Conteúdo educativo, não é recomendação.";

export function mensagemTelegram(a: Novo, siteUrl: string): string {
  const titulo = TITULOS[a.tipo];
  const corpo = escaparHtml(a.texto);
  const painel = `\n\n<a href="${siteUrl}indicadores/#painel-richter">Abrir o Painel Richter</a>`;
  return (titulo ? `<b>${escaparHtml(titulo)}</b>\n\n` : "") + corpo + painel;
}

export function criarHandlerAlertas(deps: DepsAlertas) {
  const site = deps.siteUrl ?? "https://estrategiabitcoin.com.br/";
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    const recebido = req.headers.get("x-alertas-token") ?? "";
    let autorizado = false;
    if (recebido) {
      if (deps.token) autorizado = recebido === deps.token;
      else if (deps.autorizar) { try { autorizado = await deps.autorizar(recebido); } catch (_) { autorizado = false; } }
    }
    if (!autorizado) return json({ erro: "nao_autorizado" }, 401);
    let modo = "alertas";
    try {
      const m = (await req.json())?.modo;
      if (["boletim", "telegram_ligar", "estado"].includes(m)) modo = m;
    } catch (_) { /* padrão */ }

    const tg = deps.telegram;
    const cfg = tg?.configurado() ? (await deps.banco.rpc<Record<string, string> | null>("alertas_config", {})) ?? {} : {};
    const chat = cfg.tg_chat_id ?? "";

    if (modo === "estado") {
      return json({ ok: true, telegram_token: !!tg?.configurado(), canal: cfg.tg_titulo ?? null, convite: !!cfg.tg_convite,
                    whatsapp: !!deps.whatsappLigado, email: !!deps.emailLigado }, 200);
    }

    if (modo === "telegram_ligar") {
      if (!tg?.configurado()) return json({ ok: false, motivo: "sem_token_telegram" }, 200);
      const canal = await tg.descobrirCanal();
      if (!canal) return json({ ok: false, motivo: "canal_nao_encontrado", bot: await tg.nomeDoBot() }, 200);
      const convite = await tg.criarConvite(canal.id);
      await deps.banco.rpc("alertas_config_gravar", { p_chave: "tg_chat_id", p_valor: canal.id });
      await deps.banco.rpc("alertas_config_gravar", { p_chave: "tg_titulo", p_valor: canal.titulo });
      if (convite) await deps.banco.rpc("alertas_config_gravar", { p_chave: "tg_convite", p_valor: convite });
      const enviado = await tg.enviar(canal.id, escaparHtml(BOAS_VINDAS));
      return json({ ok: enviado, canal: canal.titulo, convite: !!convite }, 200);
    }

    const temTelegram = !!(tg?.configurado() && chat);
    if (!temTelegram && !deps.whatsappLigado && !deps.emailLigado) return json({ ok: true, modo, motivo: "sem_canal", alertas: [] }, 200);

    let preco: number;
    try { preco = await deps.buscarPreco(); } catch (e) {
      console.error("[alertas] preço indisponível", e instanceof Error ? e.message : e);
      return json({ erro: "preco_indisponivel" }, 503);
    }
    const novos = await deps.banco.rpc<Novo[]>(modo === "boletim" ? "boletim_diario" : "avaliar_alertas", { p_preco: preco });
    const resumo: { id: string; tipo: string; telegram: number; whatsapp: number; email: number }[] = [];
    for (const a of novos ?? []) {
      let tgN = 0, wa = 0, em = 0;
      if (temTelegram) {
        try { if (await tg!.enviar(chat, mensagemTelegram(a, site))) tgN = 1; } catch (_) { /* segue */ }
      }
      if (deps.whatsappLigado || deps.emailLigado) {
        const dest = await deps.banco.rpc<Destino[]>("destinatarios_alerta", { p_tipo: a.tipo });
        for (const d of dest ?? []) {
          if (deps.whatsappLigado && a.canais.includes("whatsapp") && d.whatsapp_ok && d.whatsapp_id) {
            try { if (await deps.whatsapp(d.whatsapp_id, a.texto, "modelo")) wa++; } catch (_) { /* segue para o próximo */ }
          }
          if (deps.emailLigado && a.canais.includes("email") && d.email_ok) {
            try { if (await deps.email(d.email, TITULOS[a.tipo] ?? "Alerta Richter", a.texto)) em++; } catch (_) { /* segue */ }
          }
        }
      }
      await deps.banco.rpc("registrar_envio_alerta", { p_id: a.id, p_whatsapp: wa, p_email: em, p_telegram: tgN });
      resumo.push({ id: a.id, tipo: a.tipo, telegram: tgN, whatsapp: wa, email: em });
    }
    return json({ ok: true, modo, preco, alertas: resumo }, 200);
  };
}
