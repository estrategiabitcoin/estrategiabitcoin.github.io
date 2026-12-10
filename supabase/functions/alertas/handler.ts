// Motor de alertas do EB Pro. O agendador (pg_cron) chama a cada 10 minutos com {"modo":"alertas"}
// e às 7h com {"modo":"boletim"}. A regra (níveis, 1 hora, 24 horas, texto) fica toda no banco
// (avaliar_alertas e boletim_diario); aqui só busca o preço, pede os alertas novos e envia.
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { BuscarPreco, EnviarEmail, EnviarTelegram } from "../_shared/avisos/index.ts";

export interface DepsAlertas {
  banco: Banco;
  buscarPreco: BuscarPreco;
  telegram: EnviarTelegram;
  email: EnviarEmail;
  token: string;          // ALERTAS_TOKEN: só o agendador conhece
}

interface Novo { id: string; tipo: string; texto: string; canais: string[] }
interface Destino { email: string; telegram_chat_id: number | null; email_ok: boolean; telegram_ok: boolean }

const ASSUNTOS: Record<string, string> = {
  zona: "Alerta Richter: mudança de zona",
  custo_curto: "Alerta Richter: custo do curto prazo",
  custo_longo: "Alerta Richter: custo do longo prazo",
};

export function criarHandlerAlertas(deps: DepsAlertas) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    if (!deps.token || req.headers.get("x-alertas-token") !== deps.token) return json({ erro: "nao_autorizado" }, 401);
    let modo = "alertas";
    try { modo = (await req.json())?.modo === "boletim" ? "boletim" : "alertas"; } catch (_) { /* padrão */ }

    let preco: number;
    try { preco = await deps.buscarPreco(); } catch (e) {
      console.error("[alertas] preço indisponível", e instanceof Error ? e.message : e);
      return json({ erro: "preco_indisponivel" }, 503);
    }
    const novos = await deps.banco.rpc<Novo[]>(modo === "boletim" ? "boletim_diario" : "avaliar_alertas", { p_preco: preco });
    const resumo: { id: string; tipo: string; telegram: number; email: number }[] = [];
    for (const a of novos ?? []) {
      const dest = await deps.banco.rpc<Destino[]>("destinatarios_alerta", { p_tipo: a.tipo });
      let tg = 0, em = 0;
      for (const d of dest ?? []) {
        if (a.canais.includes("telegram") && d.telegram_ok && d.telegram_chat_id) {
          try { if (await deps.telegram(d.telegram_chat_id, a.texto)) tg++; } catch (_) { /* segue para o próximo */ }
        }
        if (a.canais.includes("email") && d.email_ok) {
          try { if (await deps.email(d.email, ASSUNTOS[a.tipo] ?? "Alerta Richter", a.texto)) em++; } catch (_) { /* segue */ }
        }
      }
      await deps.banco.rpc("registrar_envio_alerta", { p_id: a.id, p_telegram: tg, p_email: em });
      resumo.push({ id: a.id, tipo: a.tipo, telegram: tg, email: em });
    }
    return json({ ok: true, modo, preco, alertas: resumo }, 200);
  };
}
