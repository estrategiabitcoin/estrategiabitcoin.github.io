// supabase functions deploy telegram-webhook --no-verify-jwt
// Segredos: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, SITE_URL (ex.: https://estrategiabitcoin.com.br/).
// Registrar no Telegram (uma vez): setWebhook com url=<SUPABASE_URL>/functions/v1/telegram-webhook e secret_token.
import { criarHandlerTelegram } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarTelegram } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerTelegram({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  telegram: criarTelegram(env("TELEGRAM_BOT_TOKEN")),
  segredo: env("TELEGRAM_WEBHOOK_SECRET"),
  siteUrl: env("SITE_URL") || "https://estrategiabitcoin.github.io/",
}));
