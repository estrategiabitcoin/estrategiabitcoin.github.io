// supabase functions deploy ingerir --no-verify-jwt   (quem chama é o servidor do nó, com o cabeçalho x-ingerir-token)
// Segredo: INGERIR_TOKEN (64 caracteres aleatórios; o mesmo vai no /etc/eb-coleta.env do servidor).
import { criarHandlerIngerir } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerIngerir({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  token: env("INGERIR_TOKEN"),
}));
