// Webhook do número de WhatsApp do EB (Cloud API da Meta).
// GET: verificação do webhook (hub.verify_token). POST: mensagens recebidas, assinadas pela Meta
// (X-Hub-Signature-256 = HMAC-SHA256 do corpo com o App Secret); sem assinatura válida, nada é processado.
// "ATIVAR <código>" liga o número à conta Pro (código do botão em /membros/, 30 minutos, uso único);
// "PARAR" desliga. Responder aqui é grátis: a pessoa acabou de escrever (janela de 24 h).
import { json } from "../_shared/http.ts";
import type { Banco } from "../_shared/supabase.ts";
import type { EnviarWhatsapp } from "../_shared/avisos/index.ts";

export interface DepsWhatsapp {
  banco: Banco;
  whatsapp: EnviarWhatsapp;
  segredoApp: string;     // App Secret do app da Meta
  tokenVerificacao: string; // texto escolhido por nós e colado na tela de webhook da Meta
  siteUrl: string;
}

async function assinaturaOk(segredo: string, corpo: string, cabecalho: string | null): Promise<boolean> {
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(corpo)));
  const esperado = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  const recebido = cabecalho.slice(7).toLowerCase();
  if (recebido.length !== esperado.length) return false;
  let d = 0;
  for (let i = 0; i < esperado.length; i++) d |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return d === 0;
}

export function criarHandlerWhatsapp(deps: DepsWhatsapp) {
  const membros = `${deps.siteUrl}membros/`;
  return async (req: Request): Promise<Response> => {
    if (req.method === "GET") {
      const u = new URL(req.url);
      if (deps.tokenVerificacao && u.searchParams.get("hub.mode") === "subscribe" &&
          u.searchParams.get("hub.verify_token") === deps.tokenVerificacao) {
        return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
      }
      return json({ erro: "nao_autorizado" }, 403);
    }
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    const corpo = await req.text();
    if (!(await assinaturaOk(deps.segredoApp, corpo, req.headers.get("x-hub-signature-256")))) return json({ erro: "nao_autorizado" }, 401);
    let dados: any;
    try { dados = JSON.parse(corpo); } catch (_) { return json({ ok: true }, 200); }

    const msgs: { from: string; texto: string }[] = [];
    for (const e of dados?.entry ?? []) for (const c of e?.changes ?? []) for (const m of c?.value?.messages ?? []) {
      const texto = m?.type === "text" ? String(m?.text?.body ?? "") : m?.type === "button" ? String(m?.button?.text ?? "") : "";
      if (/^[0-9]{8,15}$/.test(String(m?.from ?? ""))) msgs.push({ from: String(m.from), texto: texto.trim() });
    }
    for (const m of msgs) {
      try {
        const ativar = m.texto.match(/^ativar\s+([0-9a-f]{10})\b/i);
        if (ativar) {
          const r = await deps.banco.rpc<{ ok: boolean }>("vincular_whatsapp", { p_codigo: ativar[1], p_wa_id: m.from });
          await deps.whatsapp(m.from, r.ok
            ? "Pronto: os alertas e o boletim do EB Pro vão chegar aqui. Para desligar, mande PARAR. Conteúdo educativo, não é recomendação."
            : `Esse código expirou ou já foi usado. Gere outro em ${membros} e toque de novo em "Ligar o WhatsApp".`, "texto");
        } else if (/^(parar|sair|stop)\b/i.test(m.texto)) {
          await deps.banco.rpc("desvincular_whatsapp", { p_wa_id: m.from });
          await deps.whatsapp(m.from, `Alertas desligados neste número. Para ligar de novo, use o botão em ${membros}`, "texto");
        } else {
          await deps.whatsapp(m.from, `Este é o número de alertas do EB Pro. Para receber, entre em ${membros} e toque em "Ligar o WhatsApp". Para desligar, mande PARAR.`, "texto");
        }
      } catch (e) {
        console.error("[whatsapp-webhook]", e instanceof Error ? e.message : e);
      }
    }
    return json({ ok: true }, 200);   // a Meta reenvia se não receber 200
  };
}
