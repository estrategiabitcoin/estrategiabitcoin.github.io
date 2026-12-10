// supabase functions deploy alertas --no-verify-jwt   (quem chama é o pg_cron, com o cabeçalho x-alertas-token)
// Segredos: ALERTAS_TOKEN, TELEGRAM_BOT_TOKEN, RESEND_API_KEY, EMAIL_REMETENTE (ex.: "EB Pro <alertas@dominio>").
import { criarHandlerAlertas } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarBuscarPreco, criarEmail, criarTelegram } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerAlertas({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  buscarPreco: criarBuscarPreco(),
  telegram: criarTelegram(env("TELEGRAM_BOT_TOKEN")),
  email: criarEmail(env("RESEND_API_KEY"), env("EMAIL_REMETENTE")),
  token: env("ALERTAS_TOKEN"),
}));
