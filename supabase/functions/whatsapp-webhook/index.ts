// supabase functions deploy whatsapp-webhook --no-verify-jwt
// Segredos: WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFICACAO, SITE_URL.
// Na Meta (app > WhatsApp > Configuração): URL de retorno = <SUPABASE_URL>/functions/v1/whatsapp-webhook,
// token de verificação = WHATSAPP_VERIFICACAO; assinar o campo "messages".
import { criarHandlerWhatsapp } from "./handler.ts";
import { criarBanco } from "../_shared/supabase.ts";
import { criarWhatsapp } from "../_shared/avisos/index.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
Deno.serve(criarHandlerWhatsapp({
  banco: criarBanco({ url: env("SUPABASE_URL"), anonKey: env("SUPABASE_ANON_KEY"), serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") }),
  whatsapp: criarWhatsapp({ token: env("WHATSAPP_TOKEN"), numeroId: env("WHATSAPP_NUMERO_ID"), modelo: env("WHATSAPP_MODELO") }),
  segredoApp: env("WHATSAPP_APP_SECRET"),
  tokenVerificacao: env("WHATSAPP_VERIFICACAO"),
  siteUrl: env("SITE_URL") || "https://estrategiabitcoin.github.io/",
}));
