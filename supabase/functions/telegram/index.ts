// supabase functions deploy telegram --no-verify-jwt   (quem chama é o Telegram, com o cabeçalho X-Telegram-Bot-Api-Secret-Token)
// O endereço é registrado no Telegram pela função alertas, modo "telegram_webhook". Segredo: TELEGRAM_BOT_TOKEN.
import { criarHandlerTelegram } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarTelegram } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerTelegram({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  telegram: criarTelegram(env("TELEGRAM_BOT_TOKEN")),
  siteUrl: env("SITE_URL") || "https://estrategiabitcoin.com.br/",
}));
