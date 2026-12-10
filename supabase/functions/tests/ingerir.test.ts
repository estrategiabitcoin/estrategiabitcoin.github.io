// Testes da função ingerir (banco falso). Node 22: node --experimental-transform-types tests/ingerir.test.ts
import assert from "node:assert/strict";
import { criarHandlerIngerir } from "../ingerir/handler.ts";
import { ErroBanco } from "../_shared/supabase.ts";
import type { Banco } from "../_shared/supabase.ts";

const TOKEN = "t".repeat(64);
let n = 0;
async function teste(nome: string, fn: () => Promise<void>) { await fn(); n++; console.log("ok -", nome); }
const req = (corpo: string, h: Record<string, string> = {}, metodo = "POST") =>
  new Request("http://x/", { method: metodo, headers: { "Content-Type": "application/json", ...h }, body: metodo === "POST" ? corpo : undefined });
function banco(f: (args: any) => unknown) {
  const chamadas: any[] = [];
  const b: Banco = { async rpc(fn: string, args: any) { chamadas.push({ fn, args }); return f(args) as any; }, async usuario() { return null; } };
  return { b, chamadas };
}

await teste("recusa sem token, com token errado e com token curto configurado", async () => {
  const { b, chamadas } = banco(() => ({}));
  const h = criarHandlerIngerir({ banco: b, token: TOKEN });
  assert.equal((await h(req("{}"))).status, 401);
  assert.equal((await h(req("{}", { "x-ingerir-token": "x".repeat(64) }))).status, 401);
  const curto = criarHandlerIngerir({ banco: b, token: "" });
  assert.equal((await curto(req("{}", { "x-ingerir-token": "" }))).status, 401);
  assert.equal(chamadas.length, 0);
});

await teste("só aceita POST e JSON de objeto", async () => {
  const { b } = banco(() => ({}));
  const h = criarHandlerIngerir({ banco: b, token: TOKEN });
  assert.equal((await h(req("", {}, "GET"))).status, 405);
  assert.equal((await h(req("não é json", { "x-ingerir-token": TOKEN }))).status, 400);
  assert.equal((await h(req("[1]", { "x-ingerir-token": TOKEN }))).status, 400);
  assert.equal((await h(req("x".repeat(400001), { "x-ingerir-token": TOKEN }))).status, 413);
  assert.equal((await h(req(JSON.stringify({ dia: "x".repeat(20001) }), { "x-ingerir-token": TOKEN }))).status, 413);
});

await teste("repassa só os campos conhecidos ao banco", async () => {
  const { b, chamadas } = banco(() => ({ ok: true, dia: "2026-12-10" }));
  const h = criarHandlerIngerir({ banco: b, token: TOKEN });
  const r = await h(req(JSON.stringify({ dia: "2026-12-10", preco: 90000, mvrv: 2, fonte: "outra", extra: 1 }), { "x-ingerir-token": TOKEN }));
  assert.equal(r.status, 200);
  assert.deepEqual(chamadas[0], { fn: "ingerir_richter", args: { p: { dia: "2026-12-10", preco: 90000, mvrv: 2 } } });
});

await teste("dado incoerente volta 422 com o motivo; falha do banco volta 500", async () => {
  const h1 = criarHandlerIngerir({ banco: banco(() => { throw new ErroBanco(400, "22023", "dado_invalido: zona"); }).b, token: TOKEN });
  const r1 = await h1(req("{}", { "x-ingerir-token": TOKEN }));
  assert.equal(r1.status, 422);
  assert.equal((await r1.json()).erro, "dado_invalido: zona");
  const h2 = criarHandlerIngerir({ banco: banco(() => { throw new Error("rede"); }).b, token: TOKEN });
  const orig = console.error; console.error = () => {};
  try { assert.equal((await h2(req("{}", { "x-ingerir-token": TOKEN }))).status, 500); } finally { console.error = orig; }
});

await teste("lote de rede vai para ingerir_rede; lote inválido é recusado", async () => {
  const { b, chamadas } = banco(() => ({ ok: true, linhas: 2 }));
  const h = criarHandlerIngerir({ banco: b, token: TOKEN });
  const linhas = [{ dia: "2024-04-19", blocos: 144 }, { dia: "2024-04-20", blocos: 143 }];
  assert.equal((await h(req(JSON.stringify({ tipo: "rede", linhas }), { "x-ingerir-token": TOKEN }))).status, 200);
  assert.deepEqual(chamadas[0], { fn: "ingerir_rede", args: { p_linhas: linhas } });
  assert.equal((await h(req(JSON.stringify({ tipo: "rede", linhas: {} }), { "x-ingerir-token": TOKEN }))).status, 400);
  assert.equal((await h(req(JSON.stringify({ tipo: "rede", linhas: new Array(2001).fill({}) }), { "x-ingerir-token": TOKEN }))).status, 400);
  assert.equal(chamadas.length, 1);
});

console.log("TESTES_OK", n);
