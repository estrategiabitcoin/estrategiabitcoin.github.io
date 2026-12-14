/* Estratégia Bitcoin · EB Inteligência: configuração pública.
   SUPABASE_URL e SUPABASE_ANON_KEY → Supabase do EB ("estrategiabitcoin") > Project Settings > API.
   NUNCA cole aqui a chave service_role: este arquivo é público (o repositório do site é aberto).
   O dado pago (Painel Richter) não fica no site: só o Supabase entrega, e só para membro Pro. */
window.EB_CONFIG = {
  SUPABASE_URL: "https://zufdshtgqfosnxvjyoms.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1ZmRzaHRncWZvc254dmp5b21zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MDk2MjgsImV4cCI6MjExMjQ4NTYyOH0.VTTs0H7W75UiF727lsXFLNeHAt1RWKoZxVF5bNyekTA",
  FUNCOES_URL: "",
  /* Número de WhatsApp do EB para os alertas, só dígitos com DDI (ex.: "5551999999999"). Vazio = botão escondido. */
  WHATSAPP_NUMERO: "",
  VIDEO_HOSTS: ["youtube-nocookie.com", "iframe.mediadelivery.net", "player.mediadelivery.net", "pandavideo.com.br"],
  LINKS: {
    newsletter: "https://estrategiabitcoin.substack.com/subscribe",
    contato: "mailto:contato@estrategiabitcoin.com.br"
  }
};
