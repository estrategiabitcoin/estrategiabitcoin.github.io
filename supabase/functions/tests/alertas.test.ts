// Testes do motor de alertas e do webhook do WhatsApp (banco, preço e envios falsos).
// Rodam no Node 22 (node --experimental-strip-types) e no Deno (deno run).
import assert from "node:assert/strict";
import { criarHandlerAlertas } from "../alertas/handler.ts";
import { criarHandlerWhatsapp } from "../whatsapp-webhook/handler.ts";
import { criarBuscarPreco, criarTelegram, criarWhatsapp, textoParaModelo } from "../_shared/avisos/index.ts";
import { mensagemTelegram } from "../alertas/handler.ts";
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
  { email: "a@x.com", whatsapp_id: "5511", email_ok: true, whatsapp_ok: true },
  { email: "b@x.com", whatsapp_id: null, email_ok: true, whatsapp_ok: false },
  { email: "c@x.com", whatsapp_id: "5533", email_ok: false, whatsapp_ok: true },
];

await teste("sem ALERTAS_TOKEN, confere o token com o banco (vault)", async () => {
  const { b } = banco({ alertas_config: () => ({}) });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, email: async () => true, autorizar: async (t) => t === "do-vault" });
  assert.equal((await h(req({ modo: "estado" }, { "x-alertas-token": "do-vault" }))).status, 200);
  assert.equal((await h(req({ modo: "estado" }, { "x-alertas-token": "outro" }))).status, 401);
  assert.equal((await h(req({ modo: "estado" }))).status, 401);
  const quebra = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, email: async () => true, autorizar: async () => { throw new Error("banco fora"); } });
  assert.equal((await quebra(req({}, { "x-alertas-token": "x" }))).status, 401);
});

await teste("recusa sem token do agendador", async () => {
  const { b } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, email: async () => true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "errado" }))).status, 401);
  assert.equal((await h(req({}))).status, 401);
});

await teste("cruzamento vai por WhatsApp (modelo) e e-mail, conforme as preferências", async () => {
  const tg: string[] = [], em: string[] = [];
  const { b, chamadas } = banco({
    avaliar_alertas: (a) => { assert.equal(a.p_preco, 88000); return [{ id: "d1", tipo: "custo_curto", texto: "O preço cruzou…", canais: ["whatsapp", "email"] }]; },
    destinatarios_alerta: (a) => { assert.equal(a.p_tipo, "custo_curto"); return destinos; },
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 88000, whatsapp: async (c, _t, tipo) => { tg.push(c + ":" + tipo); return true; }, email: async (p, s) => { em.push(p + "|" + s); return true; }, whatsappLigado: true, emailLigado: true, token: "seg" });
  const r = await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }));
  assert.equal(r.status, 200);
  assert.deepEqual(tg, ["5511:modelo", "5533:modelo"]);
  assert.deepEqual(em, ["a@x.com|Alerta Richter: custo do curto prazo", "b@x.com|Alerta Richter: custo do curto prazo"]);
  assert.deepEqual(chamadas.at(-1), { fn: "registrar_envio_alerta", args: { p_id: "d1", p_whatsapp: 2, p_email: 2, p_telegram: 0 } });
});

await teste("pré-alerta e boletim não vão por e-mail", async () => {
  const em: string[] = [];
  const { b, chamadas } = banco({
    boletim_diario: () => [{ id: "b1", tipo: "boletim", texto: "Bom dia", canais: ["whatsapp"] }],
    destinatarios_alerta: () => destinos.map((d) => ({ ...d, email_ok: true })),
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 95000, whatsapp: async () => true, email: async (p) => { em.push(p); return true; }, whatsappLigado: true, emailLigado: true, token: "seg" });
  await h(req({ modo: "boletim" }, { "x-alertas-token": "seg" }));
  assert.deepEqual(em, []);
  assert.equal(chamadas[0].fn, "boletim_diario");
});

await teste("uma falha de envio não derruba os outros", async () => {
  const { b, chamadas } = banco({
    avaliar_alertas: () => [{ id: "d2", tipo: "zona", texto: "t", canais: ["whatsapp", "email"] }],
    destinatarios_alerta: () => destinos, registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async (c) => { if (c === "5511") throw new Error("rede"); return true; }, email: async () => false, whatsappLigado: true, emailLigado: true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "seg" }))).status, 200);
  assert.deepEqual(chamadas.at(-1)?.args, { p_id: "d2", p_whatsapp: 1, p_email: 0, p_telegram: 0 });
});

await teste("sem preço, responde 503 e não chama o banco", async () => {
  const { b, chamadas } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("x"); }, whatsapp: async () => true, email: async () => true, whatsappLigado: true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "seg" }))).status, 503);
  assert.equal(chamadas.length, 0);
});

await teste("preço: fechamento do dia no Bitview; recusa dado velho", async () => {
  const agora = () => new Date(Date.UTC(2026, 11, 19, 12));
  const inicio = (Date.UTC(2026, 11, 18) - Date.UTC(2009, 0, 1)) / 864e5;   // 18/12 e 19/12
  const pedidos: string[] = [];
  const ok = criarBuscarPreco((async (u: string) => { pedidos.push(String(u)); return new Response(JSON.stringify({ start: inicio, data: [45706.14, 47240.79] })); }) as any, agora);
  assert.equal(await ok(), 47240.79);
  assert.match(pedidos[0], /^https:\/\/bitview\.space\/api\/series\/price_close\/day1/);
  const velho = criarBuscarPreco((async () => new Response(JSON.stringify({ start: inicio - 10, data: [1, 2] }))) as any, agora);
  await assert.rejects(velho(), /preco_velho/);
  const fora = criarBuscarPreco((async () => new Response("erro", { status: 500 })) as any, agora);
  await assert.rejects(fora(), /preco_indisponivel/);
});

function tgFalso(canal: { id: string; titulo: string } | null = { id: "-1001", titulo: "EB Pro · Alertas" }) {
  const enviados: { chat: string; html: string }[] = [];
  return { enviados, tg: { configurado: () => true, enviar: async (chat: string, html: string) => { enviados.push({ chat, html }); return true; },
    descobrirCanal: async () => canal, criarConvite: async () => "https://t.me/+abc", nomeDoBot: async () => "EBAlertasBot" } };
}

await teste("Telegram: um envio por alerta no canal, com título e link do painel", async () => {
  const { enviados, tg } = tgFalso();
  const { b, chamadas } = banco({
    alertas_config: () => ({ tg_chat_id: "-1001", tg_titulo: "EB Pro · Alertas" }),
    avaliar_alertas: () => [{ id: "d9", tipo: "custo_longo", texto: "O preço cruzou para baixo o custo médio (US$ 46.668) <teste>.", canais: ["telegram", "whatsapp", "email"] }],
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 46500, whatsapp: async () => true, email: async () => true, telegram: tg, token: "seg" });
  const r = await (await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }))).json();
  assert.equal(r.alertas[0].telegram, 1);
  assert.equal(enviados.length, 1); assert.equal(enviados[0].chat, "-1001");
  assert.match(enviados[0].html, /^<b>Alerta Richter: custo do longo prazo<\/b>/);
  assert.match(enviados[0].html, /&lt;teste&gt;/);
  assert.match(enviados[0].html, /indicadores\/#painel-richter/);
  assert.ok(!chamadas.some((c) => c.fn === "destinatarios_alerta"));   // sem WhatsApp e e-mail ligados, não busca pessoas
  assert.deepEqual(chamadas.at(-1)?.args, { p_id: "d9", p_whatsapp: 0, p_email: 0, p_telegram: 1 });
});

await teste("sem nenhum canal ligado, não avalia (nenhum alerta é gasto)", async () => {
  const { b, chamadas } = banco({ alertas_config: () => ({}) });
  const { tg } = tgFalso();
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("não devia buscar"); }, whatsapp: async () => true, email: async () => true, telegram: tg, token: "seg" });
  const r = await (await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }))).json();
  assert.equal(r.motivo, "sem_canal");
  assert.deepEqual(chamadas.map((c) => c.fn), ["alertas_config"]);
});

await teste("telegram_ligar: acha o canal, guarda, cria o convite e manda as boas-vindas", async () => {
  const { enviados, tg } = tgFalso();
  const gravados: Record<string, string> = {};
  const { b } = banco({ alertas_config: () => ({}), alertas_config_gravar: (a) => { gravados[a.p_chave] = a.p_valor; return null; } });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, email: async () => true, telegram: tg, token: "seg" });
  const r = await (await h(req({ modo: "telegram_ligar" }, { "x-alertas-token": "seg" }))).json();
  assert.deepEqual(r, { ok: true, canal: "EB Pro · Alertas", convite: true });
  assert.deepEqual(gravados, { tg_chat_id: "-1001", tg_titulo: "EB Pro · Alertas", tg_convite: "https://t.me/+abc" });
  assert.match(enviados[0].html, /^Canal ligado/);
  const semCanal = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, email: async () => true, telegram: tgFalso(null).tg, token: "seg" });
  assert.deepEqual(await (await semCanal(req({ modo: "telegram_ligar" }, { "x-alertas-token": "seg" }))).json(), { ok: false, motivo: "canal_nao_encontrado", bot: "EBAlertasBot" });
});

await teste("Telegram: descobre o canal em que o bot virou administrador; ignora grupo e canal de onde saiu", async () => {
  const ups = [
    { my_chat_member: { chat: { id: -1002, type: "channel", title: "Velho" }, new_chat_member: { status: "administrator" } } },
    { my_chat_member: { chat: { id: -1002, type: "channel", title: "Velho" }, new_chat_member: { status: "left" } } },
    { my_chat_member: { chat: { id: -5, type: "group", title: "Grupo" }, new_chat_member: { status: "administrator" } } },
    { my_chat_member: { chat: { id: -1001, type: "channel", title: "EB Pro · Alertas" }, new_chat_member: { status: "administrator" } } },
  ];
  const pedidos: any[] = [];
  const t = criarTelegram("123:abc", (async (u: string, o: any) => { pedidos.push({ u, corpo: JSON.parse(o.body) });
    return new Response(JSON.stringify({ ok: true, result: String(u).endsWith("/getUpdates") ? ups : { message_id: 1 } })); }) as any);
  assert.deepEqual(await t.descobrirCanal(), { id: "-1001", titulo: "EB Pro · Alertas" });
  assert.equal(await t.enviar("-1001", "<b>x</b>"), true);
  assert.equal(pedidos[1].u, "https://api.telegram.org/bot123:abc/sendMessage");
  assert.equal(pedidos[1].corpo.parse_mode, "HTML");
  const sem = criarTelegram("", (async () => { throw new Error("não devia chamar"); }) as any);
  assert.equal(sem.configurado(), false); assert.equal(await sem.enviar("1", "x"), false);
});

await teste("boletim vai sem título extra; pré-alerta leva o título", async () => {
  assert.match(mensagemTelegram({ id: "1", tipo: "boletim", texto: "Bom dia. Boletim Richter de 19/12.", canais: [] }, "https://eb/"), /^Bom dia/);
  assert.match(mensagemTelegram({ id: "2", tipo: "pre_alerta", texto: "O preço…", canais: [] }, "https://eb/"), /^<b>Pré-alerta Richter<\/b>/);
});

await teste("WhatsApp: modelo leva o texto como variável, sem quebra de linha", async () => {
  const pedidos: any[] = [];
  const wa = criarWhatsapp({ token: "tk", numeroId: "123", modelo: "alerta_richter" },
    (async (u: string, o: any) => { pedidos.push({ u, o }); return new Response("{}"); }) as any);
  assert.equal(await wa("5511999", "Bom dia.\nPreço: US$ 1\n\nZona: X", "modelo"), true);
  assert.equal(pedidos[0].u, "https://graph.facebook.com/v23.0/123/messages");
  assert.equal(pedidos[0].o.headers.Authorization, "Bearer tk");
  const c = JSON.parse(pedidos[0].o.body);
  assert.equal(c.template.name, "alerta_richter");
  assert.equal(c.template.language.code, "pt_BR");
  assert.equal(c.template.components[0].parameters[0].text, "Bom dia. · Preço: US$ 1 · Zona: X");
  await wa("5511999", "oi", "texto");
  assert.deepEqual(JSON.parse(pedidos[1].o.body).text, { body: "oi", preview_url: false });
  const semToken = criarWhatsapp({ token: "", numeroId: "1", modelo: "m" }, (async () => { throw new Error("não devia chamar"); }) as any);
  assert.equal(await semToken("1", "x", "modelo"), false);
  assert.equal(textoParaModelo("a\t b      c"), "a  b   c");
});

async function assinar(segredo: string, corpo: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const m = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(corpo)));
  return "sha256=" + Array.from(m, (b) => b.toString(16).padStart(2, "0")).join("");
}
const evento = (texto: string, de = "5551999990000") => JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: de, type: "text", text: { body: texto } }] } }] }] });
const post = async (corpo: string, segredo = "app") => new Request("http://x/", { method: "POST", headers: { "x-hub-signature-256": await assinar(segredo, corpo) }, body: corpo });
const depsWa = (b: Banco, msgs: string[]) => ({ banco: b, whatsapp: async (_w: string, t: string, tipo: string) => { assert.equal(tipo, "texto"); msgs.push(t); return true; }, segredoApp: "app", tokenVerificacao: "verif", siteUrl: "https://eb/" });

await teste("webhook WhatsApp: verificação da Meta só com o token certo", async () => {
  const h = criarHandlerWhatsapp(depsWa(banco({}).b, []));
  const ok = await h(new Request("http://x/?hub.mode=subscribe&hub.verify_token=verif&hub.challenge=abc"));
  assert.equal(ok.status, 200); assert.equal(await ok.text(), "abc");
  assert.equal((await h(new Request("http://x/?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=abc"))).status, 403);
});

await teste("webhook WhatsApp: recusa assinatura errada ou ausente", async () => {
  const { b, chamadas } = banco({});
  const h = criarHandlerWhatsapp(depsWa(b, []));
  assert.equal((await h(await post(evento("ATIVAR ABCDEF0123"), "outro"))).status, 401);
  assert.equal((await h(new Request("http://x/", { method: "POST", body: evento("ATIVAR ABCDEF0123") }))).status, 401);
  assert.equal(chamadas.length, 0);
});

await teste("webhook WhatsApp: ATIVAR liga, código ruim avisa, PARAR desliga, texto solto só orienta", async () => {
  const msgs: string[] = [];
  let ok = true;
  const { b, chamadas } = banco({
    vincular_whatsapp: (a) => { assert.deepEqual(a, { p_codigo: "abcdef0123", p_wa_id: "5551999990000" }); return { ok }; },
    desvincular_whatsapp: (a) => { assert.deepEqual(a, { p_wa_id: "5551999990000" }); return { ok: true }; },
  });
  const h = criarHandlerWhatsapp(depsWa(b, msgs));
  assert.equal((await h(await post(evento("ativar abcdef0123")))).status, 200);
  ok = false; await h(await post(evento("ativar abcdef0123")));
  await h(await post(evento("PARAR")));
  await h(await post(evento("oi, tudo bem?")));
  await h(await post(evento("ATIVAR ABCDEF0123", "+55 51 9999"))); // número fora do padrão: ignora
  assert.deepEqual(chamadas.map((c) => c.fn), ["vincular_whatsapp", "vincular_whatsapp", "desvincular_whatsapp"]);
  assert.match(msgs[0], /^Pronto/); assert.match(msgs[1], /expirou/); assert.match(msgs[2], /desligados/); assert.match(msgs[3], /Ligar o WhatsApp/);
  assert.equal(msgs.length, 4);
});

console.log(`TESTES_OK ${n}`);
