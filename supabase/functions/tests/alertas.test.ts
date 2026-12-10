// Testes do motor de alertas e do robô do Telegram (banco, preço e envios falsos).
// Rodam no Node 22 (node --experimental-strip-types) e no Deno (deno run).
import assert from "node:assert/strict";
import { criarHandlerAlertas } from "../alertas/handler.ts";
import { criarHandlerTelegram } from "../telegram-webhook/handler.ts";
import { criarBuscarPreco } from "../_shared/avisos/index.ts";
import type { Banco } from "../_shared/supabase.ts";

function banco(respostas: Record<string, (a: any) => unknown>) {
  const chamadas: { fn: string; args: any }[] = [];
  const b: Banco = {
    async rpc(fn: string, args: any) { chamadas.push({ fn, args }); const f = respostas[fn]; if (!f) throw new Error("rpc inesperada " + fn); return f(args) as any; },
    async usuario() { return null; },
  };
  return { b, chamadas };
}
const req = (corpo: unknown, h: Record<string, string> = {}) => new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(corpo) });
let n = 0;
async function teste(nome: string, fn: () => Promise<void>) { await fn(); n++; console.log("ok -", nome); }

const destinos = [
  { email: "a@x.com", telegram_chat_id: 11, email_ok: true, telegram_ok: true },
  { email: "b@x.com", telegram_chat_id: null, email_ok: true, telegram_ok: false },
  { email: "c@x.com", telegram_chat_id: 33, email_ok: false, telegram_ok: true },
];

await teste("recusa sem token do agendador", async () => {
  const { b } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, telegram: async () => true, email: async () => true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "errado" }))).status, 401);
  assert.equal((await h(req({}))).status, 401);
});

await teste("cruzamento vai por Telegram e e-mail, conforme as preferências", async () => {
  const tg: number[] = [], em: string[] = [];
  const { b, chamadas } = banco({
    avaliar_alertas: (a) => { assert.equal(a.p_preco, 88000); return [{ id: "d1", tipo: "custo_curto", texto: "O preço cruzou…", canais: ["telegram", "email"] }]; },
    destinatarios_alerta: (a) => { assert.equal(a.p_tipo, "custo_curto"); return destinos; },
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 88000, telegram: async (c) => { tg.push(c); return true; }, email: async (p, s) => { em.push(p + "|" + s); return true; }, token: "seg" });
  const r = await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }));
  assert.equal(r.status, 200);
  assert.deepEqual(tg, [11, 33]);
  assert.deepEqual(em, ["a@x.com|Alerta Richter: custo do curto prazo", "b@x.com|Alerta Richter: custo do curto prazo"]);
  assert.deepEqual(chamadas.at(-1), { fn: "registrar_envio_alerta", args: { p_id: "d1", p_telegram: 2, p_email: 2 } });
});

await teste("pré-alerta e boletim não vão por e-mail", async () => {
  const em: string[] = [];
  const { b, chamadas } = banco({
    boletim_diario: () => [{ id: "b1", tipo: "boletim", texto: "Bom dia", canais: ["telegram"] }],
    destinatarios_alerta: () => destinos.map((d) => ({ ...d, email_ok: true })),
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 95000, telegram: async () => true, email: async (p) => { em.push(p); return true; }, token: "seg" });
  await h(req({ modo: "boletim" }, { "x-alertas-token": "seg" }));
  assert.deepEqual(em, []);
  assert.equal(chamadas[0].fn, "boletim_diario");
});

await teste("uma falha de envio não derruba os outros", async () => {
  const { b, chamadas } = banco({
    avaliar_alertas: () => [{ id: "d2", tipo: "zona", texto: "t", canais: ["telegram", "email"] }],
    destinatarios_alerta: () => destinos, registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, telegram: async (c) => { if (c === 11) throw new Error("rede"); return true; }, email: async () => false, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "seg" }))).status, 200);
  assert.deepEqual(chamadas.at(-1)?.args, { p_id: "d2", p_telegram: 1, p_email: 0 });
});

await teste("sem preço, responde 503 e não chama o banco", async () => {
  const { b, chamadas } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("x"); }, telegram: async () => true, email: async () => true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "seg" }))).status, 503);
  assert.equal(chamadas.length, 0);
});

await teste("preço: Coinbase, e Kraken se a Coinbase falhar", async () => {
  const ok = criarBuscarPreco((async (u: string) => new Response(JSON.stringify({ data: { amount: "91234.5" } }))) as any);
  assert.equal(await ok(), 91234.5);
  const reserva = criarBuscarPreco((async (u: string) => String(u).includes("coinbase")
    ? new Response("erro", { status: 500 })
    : new Response(JSON.stringify({ result: { XXBTZUSD: { c: ["90000.1", "1"] } } }))) as any);
  assert.equal(await reserva(), 90000.1);
});

const tgSeg = { "x-telegram-bot-api-secret-token": "s3" };
const upd = (texto: string, tipo = "private") => ({ message: { chat: { id: 77, type: tipo }, text: texto } });
const tok = "a".repeat(36);

await teste("robô: recusa sem o segredo do webhook", async () => {
  const { b } = banco({});
  const h = criarHandlerTelegram({ banco: b, telegram: async () => true, segredo: "s3", siteUrl: "https://eb/" });
  assert.equal((await h(req(upd("/start " + tok)))).status, 401);
});

await teste("robô: /start com código liga; código ruim avisa", async () => {
  const msgs: string[] = [];
  let ok = true;
  const { b, chamadas } = banco({ vincular_telegram: (a) => { assert.deepEqual(a, { p_token: tok, p_chat_id: 77 }); return { ok }; } });
  const h = criarHandlerTelegram({ banco: b, telegram: async (_c, t) => { msgs.push(t); return true; }, segredo: "s3", siteUrl: "https://eb/" });
  await h(req(upd("/start " + tok), tgSeg));
  ok = false; await h(req(upd("/start " + tok), tgSeg));
  assert.equal(chamadas.length, 2);
  assert.match(msgs[0], /^Pronto/); assert.match(msgs[1], /expirou/);
});

await teste("robô: /parar desliga; grupo e texto solto não vinculam", async () => {
  const { b, chamadas } = banco({ desvincular_telegram: () => ({ ok: true }) });
  const h = criarHandlerTelegram({ banco: b, telegram: async () => true, segredo: "s3", siteUrl: "https://eb/" });
  await h(req(upd("/parar"), tgSeg));
  await h(req(upd("/start " + tok, "group"), tgSeg));
  await h(req(upd("oi"), tgSeg));
  assert.deepEqual(chamadas.map((c) => c.fn), ["desvincular_telegram"]);
});

console.log(`TESTES_OK ${n}`);
