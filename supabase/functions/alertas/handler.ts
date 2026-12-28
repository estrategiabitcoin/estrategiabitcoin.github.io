// Motor de alertas do EB Pro. O agendador (pg_cron, função _chamar_alertas) chama a cada 15 minutos com {"modo":"alertas"}
// e às 7h com {"modo":"boletim"}. A regra (níveis, 1 hora, 24 horas, texto) fica toda no banco
// (avaliar_alertas e boletim_diario); aqui só busca o preço, pede os alertas novos e envia.
// Pro: canal privado do Telegram (um envio por alerta), e-mail na hora, ou os dois; cada pessoa escolhe em Minha conta.
// Essencial: modo "fechamento", um e-mail por dia no máximo, só quando houve mudança (fechamento_diario).
// Outros modos: "telegram_ligar" (acha o canal em que o bot virou administrador, guarda e manda as boas-vindas),
// "email_ligar" (manda um teste ao fundador e liga o e-mail), "convite" (convite do canal para uma pessoa só) e
// "estado" (o que está ligado). Sem nenhum canal ligado, o motor não avalia nada: nenhum alerta é gasto à toa.
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { BuscarPreco, EnviarEmails, EnviarWhatsapp, MensagemEmail, Telegram } from "../_shared/avisos/index.ts";
import { escaparHtml, montarEmail } from "../_shared/avisos/index.ts";

export interface DepsAlertas {
  banco: Banco;
  buscarPreco: BuscarPreco;
  whatsapp: EnviarWhatsapp;
  emails: EnviarEmails;
  telegram?: Telegram;
  whatsappLigado?: boolean;   // segredos do WhatsApp presentes
  emailChave?: boolean;       // chave do Resend presente; o canal só vale com email_ligado = sim em alertas_config
  token?: string;             // ALERTAS_TOKEN, se existir como segredo da função
  autorizar?: (t: string) => Promise<boolean>;   // senão: confere com o vault ("alertas_token"), pelo banco
  siteUrl?: string;
}

interface Novo { id: string; tipo: string; texto: string; canais: string[] }
interface Fechamento { situacao: string; dia?: string; assunto?: string; titulo?: string; linhas?: string[] }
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
  "• pré-alerta quando o preço entra na faixa de 5% de um desses níveis;\n" +
  "• o boletim das 7h, com o preço e a distância até cada nível.\n\n" +
  "Um cruzamento só vira alerta depois de 1 hora do outro lado, e cada nível avisa no máximo uma vez a cada 24 horas. " +
  "Conteúdo educativo, não é recomendação.";

export function mensagemTelegram(a: Novo, siteUrl: string): string {
  const titulo = TITULOS[a.tipo];
  const corpo = escaparHtml(a.texto);
  const painel = `\n\n<a href="${siteUrl}indicadores/#painel-richter">Abrir o Painel Richter</a>`;
  return (titulo ? `<b>${escaparHtml(titulo)}</b>\n\n` : "") + corpo + painel;
}

const RODAPE_PRO = "Você recebe este aviso porque assina o EB Pro.";
const RODAPE_ESSENCIAL = "Você recebe este e-mail porque assina o EB Essencial. Ele só sai no dia em que algo muda.";

export function emailDoPro(a: Novo, siteUrl: string): Omit<MensagemEmail, "para"> {
  const titulo = TITULOS[a.tipo] ?? "Boletim Richter";
  const linhas = a.texto.replace(/\s*Conteúdo educativo, não é recomendação\.\s*$/, "").split("\n").map((l) => l.trim()).filter(Boolean);
  return { assunto: titulo, ...montarEmail({ titulo, linhas, botao: { texto: "Abrir o Painel Richter", url: `${siteUrl}indicadores/#painel-richter` },
    rodape: RODAPE_PRO, contaUrl: `${siteUrl}membros/#alertas` }, siteUrl) };
}

export function emailDoFechamento(f: Fechamento, siteUrl: string): Omit<MensagemEmail, "para"> {
  return { assunto: f.assunto ?? "", ...montarEmail({ titulo: f.titulo ?? "", linhas: f.linhas ?? [], botao: { texto: "Ver a leitura do dia", url: `${siteUrl}indicadores/` },
    rodape: RODAPE_ESSENCIAL, contaUrl: `${siteUrl}membros/#alertas` }, siteUrl) };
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
      if (["boletim", "fechamento", "telegram_ligar", "email_ligar", "convite", "estado"].includes(m)) modo = m;
    } catch (_) { /* padrão */ }

    const tg = deps.telegram;
    const cfg = tg?.configurado() || deps.emailChave ? (await deps.banco.rpc<Record<string, string> | null>("alertas_config", {})) ?? {} : {};
    const chat = cfg.tg_chat_id ?? "";
    const emailLigado = !!deps.emailChave && cfg.email_ligado === "sim";

    if (modo === "estado") {
      return json({ ok: true, telegram_token: !!tg?.configurado(), canal: cfg.tg_titulo ?? null,
                    whatsapp: !!deps.whatsappLigado, email_chave: !!deps.emailChave, email: emailLigado }, 200);
    }

    if (modo === "telegram_ligar") {
      if (!tg?.configurado()) return json({ ok: false, motivo: "sem_token_telegram" }, 200);
      const canal = await tg.descobrirCanal();
      if (!canal) return json({ ok: false, motivo: "canal_nao_encontrado", bot: await tg.nomeDoBot() }, 200);
      const convite = await tg.criarConvite(canal.id, 60);   // só confere a permissão de convidar; vale 1 minuto
      await deps.banco.rpc("alertas_config_gravar", { p_chave: "tg_chat_id", p_valor: canal.id });
      await deps.banco.rpc("alertas_config_gravar", { p_chave: "tg_titulo", p_valor: canal.titulo });
      const enviado = await tg.enviar(canal.id, escaparHtml(BOAS_VINDAS));
      return json({ ok: enviado, canal: canal.titulo, pode_convidar: !!convite }, 200);
    }

    if (modo === "convite") {
      if (!tg?.configurado() || !chat) return json({ ok: false, motivo: "sem_canal" }, 200);
      return json({ ok: true, link: await tg.criarConvite(chat) }, 200);
    }

    if (modo === "email_ligar") {
      if (!deps.emailChave) return json({ ok: false, motivo: "sem_chave_resend" }, 200);
      const para = await deps.banco.rpc<string | null>("alertas_email_teste", {});
      if (!para) return json({ ok: false, motivo: "sem_email_do_fundador" }, 200);
      const m = montarEmail({ titulo: "Os alertas por e-mail estão ligados",
        linhas: ["Este é o e-mail de teste. A partir de agora, o Essencial recebe um aviso no fechamento do dia em que a zona muda ou o preço cruza um nível de custo.",
          "O Pro recebe o mesmo aviso cerca de 1 hora depois do cruzamento, no Telegram, por e-mail ou nos dois."],
        botao: { texto: "Abrir Minha conta", url: `${site}membros/#alertas` }, rodape: "Mensagem de teste, enviada só ao fundador.", contaUrl: `${site}membros/#alertas` }, site);
      const n = await deps.emails([{ para, assunto: "Teste: alertas do EB por e-mail", ...m }], `teste-${Date.now()}`);
      if (n !== 1) return json({ ok: false, motivo: "envio_recusado" }, 200);
      await deps.banco.rpc("alertas_config_gravar", { p_chave: "email_ligado", p_valor: "sim" });
      return json({ ok: true }, 200);
    }

    if (modo === "fechamento") {
      if (!emailLigado) return json({ ok: true, modo, motivo: "sem_canal" }, 200);
      const f = await deps.banco.rpc<Fechamento>("fechamento_diario", {});
      if (f?.situacao !== "novo") return json({ ok: true, modo, situacao: f?.situacao ?? null, dia: f?.dia ?? null }, 200);
      const dest = (await deps.banco.rpc<string[]>("destinatarios_fechamento", {})) ?? [];
      const m = emailDoFechamento(f, site);
      const enviados = dest.length ? await deps.emails(dest.map((para) => ({ para, ...m })), `fechamento-${f.dia}`) : 0;
      await deps.banco.rpc("registrar_fechamento", { p_dia: f.dia, p_enviados: enviados });
      return json({ ok: enviados === dest.length, modo, situacao: "novo", dia: f.dia, destinos: dest.length, enviados }, 200);
    }

    const temTelegram = !!(tg?.configurado() && chat);
    if (!temTelegram && !deps.whatsappLigado && !emailLigado) return json({ ok: true, modo, motivo: "sem_canal", alertas: [] }, 200);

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
      if (deps.whatsappLigado || emailLigado) {
        const dest = await deps.banco.rpc<Destino[]>("destinatarios_alerta", { p_tipo: a.tipo });
        if (emailLigado && a.canais.includes("email")) {
          const m = emailDoPro(a, site);
          const para = (dest ?? []).filter((d) => d.email_ok).map((d) => ({ para: d.email, ...m }));
          if (para.length) { try { em = await deps.emails(para, `alerta-${a.id}`); } catch (_) { /* segue */ } }
        }
        for (const d of dest ?? []) {
          if (deps.whatsappLigado && a.canais.includes("whatsapp") && d.whatsapp_ok && d.whatsapp_id) {
            try { if (await deps.whatsapp(d.whatsapp_id, a.texto, "modelo")) wa++; } catch (_) { /* segue para o próximo */ }
          }
        }
      }
      await deps.banco.rpc("registrar_envio_alerta", { p_id: a.id, p_whatsapp: wa, p_email: em, p_telegram: tgN });
      resumo.push({ id: a.id, tipo: a.tipo, telegram: tgN, whatsapp: wa, email: em });
    }
    return json({ ok: true, modo, preco, alertas: resumo }, 200);
  };
}
