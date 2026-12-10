# EB Pro · área de membros (núcleo, 10/12/2026)

Cópia enxuta da escola do ConstruExpert (XCIX-XCIX/construexpert). O CE não foi alterado.

## Onde está
| Onde | O quê |
|---|---|
| Supabase `estrategiabitcoin` (ref zufdshtgqfosnxvjyoms, São Paulo) | Banco do EB Pro, já com as migrations abaixo aplicadas |
| `supabase/migrations/` | Núcleo (produtos com prazo, acessos, pedidos, pagamentos, conteúdos, lista de espera, Painel Richter, alertas) e arquivo de conteúdo |
| `supabase/tests/nucleo_teste.sql` | 31 verificações de acesso; rodam e desfazem tudo (saída esperada: `TESTES_OK 31`) |
| `supabase/tests/alertas_teste.sql` | 28 verificações do motor de alertas e do Telegram (`TESTES_OK 28`) |
| `supabase/functions/alertas`, `telegram-webhook` | Busca o preço, pede ao banco os alertas novos e envia; robô que liga o Telegram à conta. Testes: `node --experimental-transform-types supabase/functions/tests/alertas.test.ts` (9) |
| `supabase/functions/checkout`, `asaas-webhook` | Iguais às do CE, com o nome do EB; ainda NÃO publicadas (faltam as chaves do Asaas) |
| `assets/pro/` | Cliente (login por link mágico, RPC, checkout), CSS no brand kit do EB, scripts das páginas |
| `entrar/`, `membros/`, `membros/conteudo/`, `pro/` | Páginas: login, área Pro, texto, lista de espera provisória |

## Regras de acesso (testadas)
- Visitante vê só a zona do dia, os planos publicados e os alertas com 7 dias de atraso.
- Painel Richter completo, textos Pro e arquivos: só com acesso ativo e no prazo a um plano com `da_pro`.
- O acesso só é liberado pelo webhook do pagamento; estorno revoga; evento repetido não duplica.
- Lote de fundador: para de vender no fim do prazo (`venda_ate`) ou quando as vagas acabam.
- Planos `pro-fundador` (R$ 199, 100 vagas) e `pro-anual` (R$ 249) criados como NÃO publicados.

## Falta (ordem)
1. Acesso de escrita ao repositório do EB para subir estas pastas numa branch.
2. Domínio do EB no Cloudflare Pages (GitHub Pages proíbe venda), como foi feito no CE.
3. Supabase > Authentication: Site URL e Redirect URLs do domínio; SMTP próprio (Resend/Brevo) para o link mágico.
4. Conta Asaas (mesmo CNPJ do CE ou outro, conforme o contador): segredos ASAAS_API_KEY, ASAAS_AMBIENTE, ASAAS_WEBHOOK_TOKEN, SITE_ORIGINS e deploy das duas funções.
5. Fase 2: carga diária do dado licenciado em `richter_diario` (depende da licença BGeometrics).
6. Alertas: segredos ALERTAS_TOKEN, TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, RESEND_API_KEY, EMAIL_REMETENTE, SITE_URL; deploy de `alertas` e `telegram-webhook`; `setWebhook` do robô; `TELEGRAM_BOT` em assets/pro/config.js; agendamento abaixo.
7. Mensal recorrente (assinatura do Asaas).

## Motor de alertas
Regras no banco (`avaliar_alertas`): níveis do dia em `richter_diario` (preço realizado = MVRV 1, 3x ele = MVRV 3, custo do curto e do longo prazo); o cruzamento só vale depois de 1 hora do lado novo; cada nível dispara no máximo 1 vez a cada 24 h; pré-alerta a 5% (só Telegram, 1 por dia por nível); boletim das 7h (`boletim_diario`). O texto descreve e nunca recomenda.

Agendamento (SQL Editor, depois do deploy; o token fica no Vault, não no código):
```sql
select vault.create_secret('<o mesmo ALERTAS_TOKEN>', 'alertas_token');
select cron.schedule('eb-alertas', '*/10 * * * *', $$
  select net.http_post(url := 'https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/alertas',
    headers := jsonb_build_object('Content-Type','application/json','x-alertas-token',
      (select decrypted_secret from vault.decrypted_secrets where name = 'alertas_token')),
    body := '{"modo":"alertas"}'::jsonb) $$);
select cron.schedule('eb-boletim', '0 10 * * *', $$   -- 10h UTC = 7h em Brasília
  select net.http_post(url := 'https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/alertas',
    headers := jsonb_build_object('Content-Type','application/json','x-alertas-token',
      (select decrypted_secret from vault.decrypted_secrets where name = 'alertas_token')),
    body := '{"modo":"boletim"}'::jsonb) $$);
```
