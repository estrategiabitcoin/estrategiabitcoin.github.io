// supabase functions deploy alertas --no-verify-jwt   (quem chama é o pg_cron, com o cabeçalho x-alertas-token)
// Quem chama: o pg_cron (_chamar_alertas), com o token do vault "alertas_token"; a função confere pelo banco
// (alertas_token_confere), então não precisa de segredo ALERTAS_TOKEN. Segredo: TELEGRAM_BOT_TOKEN (do @BotFather, colado pelo fundador).
// Prontos para depois: WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO (ex.: alerta_richter), RESEND_API_KEY,
// EMAIL_REMETENTE (ex.: "EB Pro <alertas@dominio>").
import { criarHandlerAlertas } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarBuscarPreco, criarEmail, criarTelegram, criarWhatsapp } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const banco = criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") });
Deno.serve(criarHandlerAlertas({
  banco,
  buscarPreco: criarBuscarPreco(),
  whatsapp: criarWhatsapp({ token: env("WHATSAPP_TOKEN"), numeroId: env("WHATSAPP_NUMERO_ID"), modelo: env("WHATSAPP_MODELO") }),
  email: criarEmail(env("RESEND_API_KEY"), env("EMAIL_REMETENTE")),
  telegram: criarTelegram(env("TELEGRAM_BOT_TOKEN")),
  whatsappLigado: !!(env("WHATSAPP_TOKEN") && env("WHATSAPP_NUMERO_ID") && env("WHATSAPP_MODELO")),
  emailLigado: !!(env("RESEND_API_KEY") && env("EMAIL_REMETENTE")),
  token: env("ALERTAS_TOKEN"),
  autorizar: (t) => banco.rpc<boolean>("alertas_token_confere", { p_token: t }),
}));
