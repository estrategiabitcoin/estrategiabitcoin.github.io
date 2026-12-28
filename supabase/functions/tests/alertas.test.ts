// Testes do motor de alertas e do webhook do WhatsApp (banco, preço e envios falsos).
// Rodam no Node 22 (node --experimental-strip-types) e no Deno (deno run).
import assert from "node:assert/strict";
import { criarHandlerAlertas } from "../alertas/handler.ts";
import { criarHandlerWhatsapp } from "../whatsapp-webhook/handler.ts";
import { criarBuscarPreco, criarEmails, criarTelegram, criarWhatsapp, montarEmail, textoParaModelo } from "../_shared/avisos/index.ts";
import { criarHandlerTelegram } from "../telegram/handler.ts";
import { emailDoPro, mensagemTelegram } from "../alertas/handler.ts";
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
const emOk = async (m: { para: string }[]) => m.length;   // e-mail falso: aceita tudo
const ligado = { alertas_config: () => ({ email_ligado: "sim" }) };
let n = 0;
async function teste(nome: string, fn: () => Promise<void>) { await fn(); n++; console.log("ok -", nome); }

const destinos = [
  { email: "a@x.com", whatsapp_id: "5511", email_ok: true, whatsapp_ok: true },
  { email: "b@x.com", whatsapp_id: null, email_ok: true, whatsapp_ok: false },
  { email: "c@x.com", whatsapp_id: "5533", email_ok: false, whatsapp_ok: true },
];

await teste("sem ALERTAS_TOKEN, confere o token com o banco (vault)", async () => {
  const { b } = banco({ alertas_config: () => ({}) });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, autorizar: async (t) => t === "do-vault" });
  assert.equal((await h(req({ modo: "estado" }, { "x-alertas-token": "do-vault" }))).status, 200);
  assert.equal((await h(req({ modo: "estado" }, { "x-alertas-token": "outro" }))).status, 401);
  assert.equal((await h(req({ modo: "estado" }))).status, 401);
  const quebra = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, autorizar: async () => { throw new Error("banco fora"); } });
  assert.equal((await quebra(req({}, { "x-alertas-token": "x" }))).status, 401);
});

await teste("recusa sem token do agendador", async () => {
  const { b } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "errado" }))).status, 401);
  assert.equal((await h(req({}))).status, 401);
});

await teste("cruzamento vai por WhatsApp (modelo) e e-mail, conforme as preferências", async () => {
  const tg: string[] = [], em: string[] = [];
  const { b, chamadas } = banco({ ...ligado,
    avaliar_alertas: (a) => { assert.equal(a.p_preco, 88000); return [{ id: "d1", tipo: "custo_curto", texto: "O preço cruzou…", canais: ["whatsapp", "email"] }]; },
    destinatarios_alerta: (a) => { assert.equal(a.p_tipo, "custo_curto"); return destinos; },
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 88000, whatsapp: async (c, _t, tipo) => { tg.push(c + ":" + tipo); return true; }, emails: async (ms, chave) => { assert.equal(chave, "alerta-d1"); ms.forEach((m) => em.push(m.para + "|" + m.assunto)); return ms.length; }, whatsappLigado: true, emailChave: true, token: "seg" });
  const r = await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }));
  assert.equal(r.status, 200);
  assert.deepEqual(tg, ["5511:modelo", "5533:modelo"]);
  assert.deepEqual(em, ["a@x.com|Alerta Richter: custo do curto prazo", "b@x.com|Alerta Richter: custo do curto prazo"]);
  assert.deepEqual(chamadas.at(-1), { fn: "registrar_envio_alerta", args: { p_id: "d1", p_whatsapp: 2, p_email: 2, p_telegram: 0 } });
});

await teste("boletim por e-mail só para quem pediu", async () => {
  const em: string[] = [];
  const { b, chamadas } = banco({ ...ligado,
    boletim_diario: () => [{ id: "b1", tipo: "boletim", texto: "Bom dia. Boletim Richter de 28/12.\nPreço: US$ 48.414\nConteúdo educativo, não é recomendação.", canais: ["telegram", "whatsapp", "email"] }],
    destinatarios_alerta: () => destinos,
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 95000, whatsapp: async () => true, emails: async (ms) => { ms.forEach((m) => em.push(m.para + "|" + m.assunto)); return ms.length; }, emailChave: true, token: "seg" });
  await h(req({ modo: "boletim" }, { "x-alertas-token": "seg" }));
  assert.deepEqual(em, ["a@x.com|Boletim Richter", "b@x.com|Boletim Richter"]);   // c@x.com tem email_ok false
  assert.deepEqual(chamadas.at(-1)?.args, { p_id: "b1", p_whatsapp: 0, p_email: 2, p_telegram: 0 });
});

await teste("com a chave do Resend mas sem ligar o e-mail, nada sai nem é avaliado", async () => {
  const { b, chamadas } = banco({ alertas_config: () => ({}) });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("não devia buscar"); }, whatsapp: async () => true, emails: async () => { throw new Error("não devia enviar"); }, emailChave: true, token: "seg" });
  for (const modo of ["alertas", "boletim", "fechamento"]) assert.equal((await (await h(req({ modo }, { "x-alertas-token": "seg" }))).json()).motivo, "sem_canal");
  assert.deepEqual([...new Set(chamadas.map((c) => c.fn))], ["alertas_config"]);
});

await teste("fechamento: um e-mail por assinante do Essencial, só quando houve novidade", async () => {
  const envios: { chave: string; para: string[]; m: any }[] = [];
  let sit = "novo";
  const { b, chamadas } = banco({ ...ligado,
    fechamento_diario: () => sit === "novo" ? { situacao: "novo", dia: "2026-12-26", assunto: "Escala de Richter: a zona mudou para Acumulação", titulo: "A zona mudou para Acumulação", linhas: ["No fechamento de 26/12, às 21h de Brasília, o preço estava em US$ 49.171."] } : { situacao: sit, dia: "2026-12-27" },
    destinatarios_fechamento: () => ["e1@x.com", "e2@x.com"], registrar_fechamento: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("fechamento não usa preço ao vivo"); }, whatsapp: async () => true, emails: async (ms, chave) => { envios.push({ chave, para: ms.map((x) => x.para), m: ms[0] }); return ms.length; }, emailChave: true, token: "seg" });
  const r = await (await h(req({ modo: "fechamento" }, { "x-alertas-token": "seg" }))).json();
  assert.deepEqual(r, { ok: true, modo: "fechamento", situacao: "novo", dia: "2026-12-26", destinos: 2, enviados: 2 });
  assert.equal(envios[0].chave, "fechamento-2026-12-26"); assert.deepEqual(envios[0].para, ["e1@x.com", "e2@x.com"]);
  assert.match(envios[0].m.html, /EB Essencial/); assert.match(envios[0].m.texto, /membros\/#alertas/);
  assert.deepEqual(chamadas.at(-1), { fn: "registrar_fechamento", args: { p_dia: "2026-12-26", p_enviados: 2 } });
  for (sit of ["sem_novidade", "sem_dado", "ja_feito"]) await h(req({ modo: "fechamento" }, { "x-alertas-token": "seg" }));
  assert.equal(envios.length, 1);
});

await teste("email_ligar: manda o teste ao fundador e só então liga", async () => {
  const gravados: Record<string, string> = {}; let aceita = 0;
  const { b } = banco({ alertas_config: () => ({}), alertas_email_teste: () => "fundador@x.com", alertas_config_gravar: (a) => { gravados[a.p_chave] = a.p_valor; return null; } });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: async (ms) => { assert.equal(ms[0].para, "fundador@x.com"); return aceita; }, emailChave: true, token: "seg" });
  assert.equal((await (await h(req({ modo: "email_ligar" }, { "x-alertas-token": "seg" }))).json()).motivo, "envio_recusado"); assert.deepEqual(gravados, {});
  aceita = 1; assert.equal((await (await h(req({ modo: "email_ligar" }, { "x-alertas-token": "seg" }))).json()).ok, true); assert.deepEqual(gravados, { email_ligado: "sim" });
});

await teste("Resend: lote de até 100, uma pessoa por e-mail, chave contra repetição; falha não conta", async () => {
  const pedidos: any[] = []; let status = 200;
  const f = (async (u: string, o: any) => { pedidos.push({ u, h: o.headers, c: JSON.parse(o.body) }); return new Response("{}", { status }); }) as any;
  const env = criarEmails("re_x", "EB <alertas@eb.com.br>", f);
  assert.equal(await env(Array.from({ length: 130 }, (_, i) => ({ para: `p${i}@x.com`, assunto: "s", texto: "t", html: "<p>t</p>" })), "alerta-1"), 130);
  assert.equal(pedidos.length, 2); assert.equal(pedidos[0].u, "https://api.resend.com/emails/batch"); assert.equal(pedidos[0].c.length, 100);
  assert.deepEqual(pedidos[0].c[0].to, ["p0@x.com"]); assert.equal(pedidos[1].h["Idempotency-Key"], "alerta-1-1");
  status = 429; assert.equal(await env([{ para: "a@x.com", assunto: "s", texto: "t" }], "k"), 0);
  assert.equal(await criarEmails("", "x", f)([{ para: "a@x.com", assunto: "s", texto: "t" }], "k"), 0);
});

await teste("e-mail do Pro: texto escapado e aviso legal uma vez só", async () => {
  const m = emailDoPro({ id: "1", tipo: "zona", texto: "O preço <cruzou> para cima. Conteúdo educativo, não é recomendação.", canais: [] }, "https://eb/");
  assert.equal(m.assunto, "Alerta Richter: mudança de zona"); assert.match(m.html!, /&lt;cruzou&gt;/); assert.equal(m.html!.match(/recomendação/g)!.length, 1);
  assert.ok(montarEmail({ titulo: "t", linhas: ["a\nb"], botao: { texto: "b", url: "https://eb/" }, rodape: "r", contaUrl: "https://eb/c" }, "https://eb/").html.includes("a<br>b"));
});

await teste("uma falha de envio não derruba os outros", async () => {
  const { b, chamadas } = banco({ ...ligado,
    avaliar_alertas: () => [{ id: "d2", tipo: "zona", texto: "t", canais: ["whatsapp", "email"] }],
    destinatarios_alerta: () => destinos, registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async (c) => { if (c === "5511") throw new Error("rede"); return true; }, emails: async () => 0, whatsappLigado: true, emailChave: true, token: "seg" });
  assert.equal((await h(req({}, { "x-alertas-token": "seg" }))).status, 200);
  assert.deepEqual(chamadas.at(-1)?.args, { p_id: "d2", p_whatsapp: 1, p_email: 0, p_telegram: 0 });
});

await teste("sem preço, responde 503 e não chama o banco", async () => {
  const { b, chamadas } = banco({});
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("x"); }, whatsapp: async () => true, emails: emOk, whatsappLigado: true, token: "seg" });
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

function tgFalso(situacao = "administrator", pessoal: Record<string, "ok" | "bloqueado" | "falhou"> = {}) {
  const enviados: { chat: string; html: string }[] = [], convites: (number | undefined)[] = [], webhooks: unknown[] = [];
  return { enviados, convites, webhooks, tg: { configurado: () => true, enviar: async (chat: string, html: string) => { enviados.push({ chat, html }); return true; },
    enviarPessoal: async (chat: string, html: string) => { enviados.push({ chat, html }); return pessoal[chat] ?? "ok" as const; },
    ligarWebhook: async (url: string, segredo: string, conversas: boolean) => { webhooks.push([url, segredo, conversas]); return true; },
    situacaoWebhook: async () => ({ url: "https://f/telegram", pendentes: 0, erro: null }), situacaoNoChat: async () => situacao,
    criarConvite: async (_c: string, s?: number) => { convites.push(s); return "https://t.me/+abc"; }, nomeDoBot: async () => "EBAlertasBot" } };
}
const CANAL = { id: "-1001234", tipo: "channel", titulo: "EB Pro · Alertas", situacao: "administrator" };

await teste("Telegram: um envio por alerta no canal, com título e link do painel", async () => {
  const { enviados, tg } = tgFalso();
  const { b, chamadas } = banco({
    alertas_config: () => ({ tg_chat_id: "-1001", tg_titulo: "EB Pro · Alertas" }),
    avaliar_alertas: () => [{ id: "d9", tipo: "custo_longo", texto: "O preço cruzou para baixo o custo médio (US$ 46.668) <teste>.", canais: ["telegram", "whatsapp", "email"] }],
    registrar_envio_alerta: () => null,
  });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 46500, whatsapp: async () => true, emails: emOk, telegram: tg, token: "seg" });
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
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("não devia buscar"); }, whatsapp: async () => true, emails: emOk, telegram: tg, token: "seg" });
  const r = await (await h(req({ modo: "alertas" }, { "x-alertas-token": "seg" }))).json();
  assert.equal(r.motivo, "sem_canal");
  assert.deepEqual(chamadas.map((c) => c.fn), ["alertas_config"]);
});

await teste("telegram_ligar: confere o canal, guarda, testa o convite e manda as boas-vindas; convite por cliente", async () => {
  const { enviados, convites, tg } = tgFalso();
  const gravados: Record<string, string> = {};
  const liga = (vistos: unknown[], t = tg) => criarHandlerAlertas({ banco: banco({ alertas_config: () => ({}), telegram_chats_vistos: () => vistos,
    alertas_config_gravar: (a) => { gravados[a.p_chave] = a.p_valor; return null; } }).b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, telegram: t, token: "seg" });
  const pede = async (h: any, corpo: unknown) => await (await h(req(corpo, { "x-alertas-token": "seg" }))).json();
  const grupo = { id: "-55512", tipo: "supergroup", titulo: "EB Pro · Alertas", situacao: "administrator" };
  const outro = { id: "-1009999", tipo: "channel", titulo: "Canal de outra pessoa", situacao: "administrator" };
  // só um grupo: não liga, e diz onde o bot está
  assert.deepEqual(await pede(liga([grupo]), { modo: "telegram_ligar" }), { ok: false, motivo: "canal_nao_encontrado", bot: "EBAlertasBot", vistos: [grupo] });
  // dois canais: não escolhe sozinho
  assert.equal((await pede(liga([outro, CANAL]), { modo: "telegram_ligar" })).motivo, "mais_de_um_canal");
  assert.equal((await pede(liga([CANAL], tgFalso("member").tg), { modo: "telegram_ligar" })).motivo, "bot_nao_e_administrador");
  assert.deepEqual(gravados, {}); assert.equal(enviados.length, 0);
  assert.deepEqual(await pede(liga([outro, CANAL]), { modo: "telegram_ligar", chat_id: "-1001234" }), { ok: true, canal: "EB Pro · Alertas", pode_convidar: true });
  assert.deepEqual(convites, [60]);
  assert.deepEqual(gravados, { tg_chat_id: "-1001234", tg_titulo: "EB Pro · Alertas" });
  assert.match(enviados[0].html, /^Canal ligado/);
  const com = criarHandlerAlertas({ banco: banco({ alertas_config: () => ({ tg_chat_id: "-1001" }) }).b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, telegram: tg, token: "seg" });
  assert.deepEqual(await pede(com, { modo: "convite" }), { ok: true, link: "https://t.me/+abc" });
  assert.equal((await com(req({ modo: "convite" }, { "x-alertas-token": "errado" }))).status, 401);
  assert.equal((await pede(liga([]), { modo: "convite" })).motivo, "sem_canal");
});

await teste("telegram_webhook: registra o receptor com o segredo do vault e guarda o nome do bot", async () => {
  const { webhooks, tg } = tgFalso(); const gravados: Record<string, string> = {};
  const { b } = banco({ alertas_config: () => ({}), telegram_webhook_segredo: () => "s3gr", alertas_config_gravar: (a) => { gravados[a.p_chave] = a.p_valor; return null; } });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: emOk, telegram: tg, token: "seg", funcoesUrl: "https://f" });
  assert.equal((await (await h(req({ modo: "telegram_webhook" }, { "x-alertas-token": "seg" }))).json()).ok, true);
  await h(req({ modo: "telegram_webhook", conversas: true }, { "x-alertas-token": "seg" }));
  assert.deepEqual(webhooks, [["https://f/telegram", "s3gr", false], ["https://f/telegram", "s3gr", true]]);
  assert.deepEqual(gravados, { tg_bot: "EBAlertasBot" });
});

await teste("clientes: um e-mail por pessoa, Telegram pessoal, bloqueio desliga, adiado espera", async () => {
  const { enviados, tg } = tgFalso("administrator", { "9": "bloqueado" });
  const av = (id: number, titulo: string, pagina: string | null = "mvrv") => ({ id, titulo, texto: `Texto ${id} <x>`, pagina });
  const lotes: { msgs: any[]; chave: string }[] = [];
  const { b, chamadas } = banco({ ...ligado, avisos_enviados: () => null, telegram_desvincular: () => true, avisos_a_enviar: () => [
    { email: "p@x.com", email_avisos: [av(1, "MVRV abaixo de 1")], adiado: false, chat: "7", telegram_avisos: [av(1, "MVRV abaixo de 1")] },
    { email: "e@x.com", email_avisos: [av(2, "A"), av(3, "B")], adiado: false, chat: null, telegram_avisos: null },
    { email: null, email_avisos: null, adiado: true, chat: "9", telegram_avisos: [av(4, "C", null)] } ] });
  const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => { throw new Error("não precisa de preço"); }, whatsapp: async () => true,
    emails: async (msgs, chave) => { lotes.push({ msgs, chave }); return msgs.length; }, emailChave: true, telegram: tg, token: "seg", siteUrl: "https://eb/" });
  const r = await (await h(req({ modo: "clientes" }, { "x-alertas-token": "seg" }))).json();
  assert.deepEqual(r, { ok: true, modo: "clientes", pessoas: 3, emails: 2, telegram: 1, adiados: 1, bloqueados: 1, falhas: 0 });
  assert.equal(lotes[0].chave, "clientes-1-3-3");
  assert.equal(lotes[0].msgs[0].assunto, "Alerta: MVRV abaixo de 1"); assert.match(lotes[0].msgs[0].html, /graficos\/\?m=mvrv/); assert.match(lotes[0].msgs[0].html, /&lt;x&gt;/);
  assert.equal(lotes[0].msgs[1].assunto, "2 dos seus alertas dispararam"); assert.match(lotes[0].msgs[1].texto, /https:\/\/eb\/alertas\//);
  assert.match(enviados[0].html, /^<b>MVRV abaixo de 1<\/b>\nTexto 1 &lt;x&gt;/);
  assert.deepEqual(chamadas.filter((c) => c.fn === "avisos_enviados").map((c) => c.args), [{ p_ids: [1, 2, 3], p_canal: "email" }, { p_ids: [1], p_canal: "telegram" }]);
  assert.deepEqual(chamadas.find((c) => c.fn === "telegram_desvincular")?.args, { p_chat_id: 9 });
});
await teste("clientes: e-mail recusado não é marcado como enviado; e-mail desligado manda só no Telegram", async () => {
  const pend = () => [{ email: "p@x.com", email_avisos: [{ id: 1, titulo: "T", texto: "x", pagina: null }], adiado: false, chat: "7", telegram_avisos: [{ id: 1, titulo: "T", texto: "x", pagina: null }] }];
  const roda = async (cfg: any, aceita: number) => { const { b, chamadas } = banco({ alertas_config: () => cfg, avisos_enviados: () => null, avisos_a_enviar: pend });
    const h = criarHandlerAlertas({ banco: b, buscarPreco: async () => 1, whatsapp: async () => true, emails: async () => aceita, emailChave: true, telegram: tgFalso().tg, token: "seg" });
    return { r: await (await h(req({ modo: "clientes" }, { "x-alertas-token": "seg" }))).json(), canais: chamadas.filter((c) => c.fn === "avisos_enviados").map((c) => c.args.p_canal) }; };
  const a = await roda({ email_ligado: "sim" }, 0); assert.equal(a.r.ok, false); assert.equal(a.r.falhas, 1); assert.deepEqual(a.canais, ["telegram"]);
  const b2 = await roda({}, 1); assert.equal(b2.r.ok, true); assert.equal(b2.r.emails, 0); assert.deepEqual(b2.canais, ["telegram"]);
});

function receptor(respostas: Record<string, (a: any) => unknown> = {}) {
  const { enviados, tg } = tgFalso();
  const { b, chamadas } = banco({ telegram_webhook_confere: (a) => a.p_token === "s", telegram_chat_visto: () => null, telegram_vincular: (a) => ({ ok: a.p_codigo === "ab".repeat(16) }), telegram_desvincular: () => true, ...respostas });
  const h = criarHandlerTelegram({ banco: b, telegram: tg, siteUrl: "https://eb/" });
  return { enviados, chamadas, manda: (u: unknown, s = "s") => h(req(u, { "x-telegram-bot-api-secret-token": s })) };
}
await teste("receptor: recusa chamada sem o segredo", async () => {
  const { chamadas, manda } = receptor();
  assert.equal((await manda({ message: { chat: { id: 1, type: "private" }, text: "/start" } }, "errado")).status, 401);
  assert.deepEqual(chamadas.map((c) => c.fn), ["telegram_webhook_confere"]);
});
await teste("receptor: anota canal e grupo, sem responder neles", async () => {
  const { enviados, chamadas, manda } = receptor();
  await manda({ my_chat_member: { chat: { id: -100, type: "channel", title: "EB Pro · Alertas" }, new_chat_member: { status: "administrator" } } });
  await manda({ channel_post: { chat: { id: -100, type: "channel", title: "EB Pro · Alertas" }, text: "teste" } });
  await manda({ my_chat_member: { chat: { id: -7, type: "group", title: "G" }, new_chat_member: { status: "member" } } });
  assert.deepEqual(chamadas.filter((c) => c.fn === "telegram_chat_visto").map((c) => [c.args.p_chat_id, c.args.p_tipo, c.args.p_situacao]), [[-100, "channel", "administrator"], [-100, "channel", null], [-7, "group", "member"]]);
  assert.equal(enviados.length, 0);
});
await teste("receptor: /start com código liga a conta; código velho avisa; /parar e bloqueio desligam", async () => {
  const { enviados, chamadas, manda } = receptor();
  const msg = (text: string) => ({ message: { chat: { id: 42, type: "private" }, text } });
  await manda(msg("/start " + "ab".repeat(16))); assert.match(enviados[0].html, /está ligado/); assert.equal(enviados[0].chat, "42");
  await manda(msg("/start " + "cd".repeat(16))); assert.match(enviados[1].html, /expirou/);
  await manda(msg("oi")); assert.match(enviados[2].html, /Ligar o meu Telegram/);
  await manda(msg("/parar")); assert.match(enviados[3].html, /não chegam mais/);
  await manda({ my_chat_member: { chat: { id: 42, type: "private" }, new_chat_member: { status: "kicked" } } });
  assert.equal(chamadas.filter((c) => c.fn === "telegram_desvincular").length, 2); assert.equal(enviados.length, 4);
});
await teste("receptor: banco fora do ar devolve erro, para o Telegram reenviar", async () => {
  const { manda } = receptor({ telegram_chat_visto: () => { throw new Error("fora"); } });
  assert.equal((await manda({ my_chat_member: { chat: { id: -1, type: "channel", title: "x" }, new_chat_member: { status: "administrator" } } })).status, 500);
});

await teste("Telegram: webhook só de canais antes do lançamento; conversa direta diz quando foi bloqueada", async () => {
  const pedidos: { url: string; corpo: any }[] = [];
  const t = criarTelegram("T", (async (u: string, i: any) => { const corpo = JSON.parse(i.body); pedidos.push({ url: String(u), corpo });
    if (corpo.chat_id === "9") return new Response(JSON.stringify({ ok: false, description: "Forbidden: bot was blocked by the user" }), { status: 403 });
    return new Response(JSON.stringify({ ok: true, result: { username: "EBAlertasBot", id: 1, status: "administrator", invite_link: "https://t.me/+x" } })); }) as any);
  assert.equal(await t.enviarPessoal("9", "oi"), "bloqueado"); assert.equal(await t.enviarPessoal("8", "oi"), "ok");
  assert.equal(await t.situacaoNoChat("-1"), "administrator");
  await t.ligarWebhook("https://f/telegram", "s", false); assert.deepEqual(pedidos.at(-1)!.corpo.allowed_updates, ["my_chat_member", "channel_post"]);
  await t.ligarWebhook("https://f/telegram", "s", true); assert.ok(pedidos.at(-1)!.corpo.allowed_updates.includes("message"));
  await t.criarConvite("-1001"); assert.equal(pedidos.at(-1)!.corpo.member_limit, 1);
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
