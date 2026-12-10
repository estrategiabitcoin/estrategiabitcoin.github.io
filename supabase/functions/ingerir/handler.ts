// Porta de entrada do dado diário do nó do EB. Só o servidor do nó conhece o INGERIR_TOKEN.
// A validação completa (coerência de MVRV, zona, faixas) fica no banco, em ingerir_richter.
import { json } from "../_shared/http.ts";
import { ErroBanco } from "../_shared/supabase.ts";
import type { Banco } from "../_shared/supabase.ts";

export interface DepsIngerir {
  banco: Banco;
  token: string;
}

const CAMPOS = ["dia", "preco", "preco_realizado", "custo_curto", "custo_longo", "mvrv", "zona",
  "oferta_btc", "cap_realizada", "oferta_lucro", "ondas", "altura"];

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function criarHandlerIngerir(deps: DepsIngerir) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json({ erro: "metodo_nao_permitido" }, 405);
    if (deps.token.length < 32 || !iguais(req.headers.get("x-ingerir-token") ?? "", deps.token)) {
      return json({ erro: "nao_autorizado" }, 401);
    }
    let corpo: Record<string, unknown>;
    try {
      const texto = await req.text();
      if (texto.length > 400000) return json({ erro: "grande_demais" }, 413);
      corpo = JSON.parse(texto);
      if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) throw new Error();
    } catch (_) {
      return json({ erro: "json_invalido" }, 400);
    }
    let fn = "ingerir_richter", args: Record<string, unknown>;
    if (corpo.tipo === "rede") {
      // lote de dias de rede/mineração (hashrate, dificuldade, emissão, preço)
      if (!Array.isArray(corpo.linhas) || corpo.linhas.length > 2000) return json({ erro: "lote_invalido" }, 400);
      fn = "ingerir_rede";
      args = { p_linhas: corpo.linhas };
    } else {
      if (JSON.stringify(corpo).length > 20000) return json({ erro: "grande_demais" }, 413);
      const dia: Record<string, unknown> = {};
      for (const k of CAMPOS) if (k in corpo) dia[k] = corpo[k];
      args = { p: dia };
    }
    try {
      const r = await deps.banco.rpc(fn, args);
      return json(r, 200);
    } catch (e) {
      if (e instanceof ErroBanco && e.codigo === "22023") return json({ erro: e.message }, 422);
      console.error("[ingerir]", e instanceof Error ? e.message : e);
      return json({ erro: "falha_no_banco" }, 500);
    }
  };
}
