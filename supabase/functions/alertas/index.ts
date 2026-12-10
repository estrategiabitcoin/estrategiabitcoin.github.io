// supabase functions deploy alertas --no-verify-jwt   (quem chama é o pg_cron, com o cabeçalho x-alertas-token)
// Segredos: ALERTAS_TOKEN, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO (ex.: alerta_richter), RESEND_API_KEY, EMAIL_REMETENTE (ex.: "EB Pro <alertas@dominio>").
import { criarHandlerAlertas } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarBuscarPreco, criarEmail, criarWhatsapp } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerAlertas({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  buscarPreco: criarBuscarPreco(),
  whatsapp: criarWhatsapp({ token: env("WHATSAPP_TOKEN"), numeroId: env("WHATSAPP_NUMERO_ID"), modelo: env("WHATSAPP_MODELO") }),
  email: criarEmail(env("RESEND_API_KEY"), env("EMAIL_REMETENTE")),
  token: env("ALERTAS_TOKEN"),
}));
