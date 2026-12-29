# EB Pro · área de membros, dado próprio e beta (10/12/2026)

Cópia enxuta da escola do ConstruExpert (XCIX-XCIX/construexpert). O CE não foi alterado.

## Onde está
| Onde | O quê |
|---|---|
| Supabase `estrategiabitcoin` (ref zufdshtgqfosnxvjyoms, São Paulo) | Banco do EB Pro. Aplicadas: `nucleo_pro`, `arquivo_conteudo`, `motor_alertas` (WhatsApp), `dado_proprio_beta`. Função `ingerir` publicada |
| `supabase/migrations/` | Núcleo (produtos com prazo, acessos, pedidos, pagamentos, conteúdos, lista de espera, Painel Richter, alertas) e arquivo de conteúdo |
| `supabase/tests/nucleo_teste.sql` | 31 verificações de acesso; rodam e desfazem tudo (saída esperada: `TESTES_OK 31`) |
| `supabase/tests/alertas_teste.sql` | 35 verificações do motor de alertas e do WhatsApp (`TESTES_OK 35`) |
| `supabase/tests/alertas_cliente_teste.sql` | 26 verificações dos alertas criados pelo cliente (`TESTES_OK 26`) |
| `supabase/tests/alertas_email_teste.sql` | 37 verificações do e-mail do fechamento, das preferências, do convite do Telegram e do Essencial na plataforma (`TESTES_OK 37`) |
| `supabase/tests/rede_teste.sql` | 10 verificações da rede/mineração (`TESTES_OK 10`) |
| `supabase/tests/beta_teste.sql` | 23 verificações da entrada do dado do nó e do beta grátis (`TESTES_OK 23`) |
| `supabase/functions/alertas`, `whatsapp-webhook` | Busca o preço, pede ao banco os alertas novos e envia (WhatsApp por modelo aprovado e e-mail); webhook que liga o número à conta ("ATIVAR código") e desliga ("PARAR"). Testes: `node --experimental-transform-types supabase/functions/tests/alertas.test.ts` (10) |
| `supabase/functions/ingerir` | Recebe o dia calculado pelo nó (cabeçalho `x-ingerir-token`) e grava por `ingerir_richter`. Testes: `tests/ingerir.test.ts` (4) |
| `scripts/onchain/` | Dado próprio: `utxo.py` lê o retrato do UTXO do Bitcoin Core, `metricas.py` calcula preço realizado, custo do curto/longo prazo, MVRV, zona, oferta em lucro e ondas HODL, `coletar.py` roda no servidor todo dia. Testes: `python3 scripts/onchain/teste_onchain.py` (30) |
| `scripts/onchain/servidor/` | `instalar.sh` monta o servidor do nó sozinho; `cloud-init.yaml` é o texto colado na Hetzner |
| `supabase/functions/checkout`, `asaas-webhook` | Iguais às do CE, com o nome do EB; ver "Venda no site" |
| `assets/pro/` | Cliente (login por link mágico, RPC, checkout), CSS no brand kit do EB, scripts das páginas |
| `membros/indicadores/` + `assets/pro/indicadores.js` | Indicadores no estilo Glassnode/LookIntoBitcoin, em 4 grupos: valor e custo (preço realizado, custos de curto/longo prazo, oferta em lucro, ondas HODL), ciclo (MVRV/Zona Richter, MVRV Z-Score, NUPL), mineração (hashrate e Hash Ribbons, dificuldade, Puell) e preço (média de 200 semanas, Pi Cycle). Dado por `serie_indicadores` (aplicada) e `serie_rede` (migration `rede_mineracao`, aplicada em 10/12; `ingerir` v2 aceita `tipo:"rede"`). Em breve: derivativos (funding, juros em aberto, liquidações, estilo Counterflow), fluxo dos ETFs, taxas e uso da rede |
| `entrar/`, `membros/`, `membros/conteudo/`, `pro/` | Páginas: login, área Pro, texto, lista de espera provisória |

## Regras de acesso (testadas)
- Visitante (sem conta) vê só as páginas do site (home com a zona do dia, planos, /pro/ com os alertas com 7 dias de atraso, Biblioteca, Relatório); desde 20/12/2026 a Plataforma fica fechada atrás do convite da conta grátis (data-plano em assets/tema.js, trava em assets/plataforma.css e plataforma.js; /membros/ tem a própria trava, body.pl-livre). A trava é só de exibição: as séries seguem nos JSON públicos.
- Painel Richter completo, textos Pro e arquivos: só com acesso ativo e no prazo a um plano com `da_pro`.
- Teste fechado (desde 14/12/2026, migration `acesso_manual`): o beta grátis está fechado e o Pro só abre para e-mails liberados pelo fundador em /membros/admin/ (`admin_liberar_pro`, `admin_revogar_pro`, `admin_membros`, só admin). E-mail sem conta fica em `liberacoes` e vira acesso `cortesia` (produto `pro-cortesia`, não publicado) no primeiro login.
- Depois do pagamento automático: o acesso comprado é liberado pelo webhook do pagamento; estorno revoga; evento repetido não duplica.
- Lote de fundador: para de vender no fim do prazo (`venda_ate`) ou quando as vagas acabam.
- Planos `pro-fundador` (R$ 199, 100 vagas) e `pro-anual` (R$ 249) criados como NÃO publicados.
- Beta grátis: produto `pro-beta` (dá Pro, 100 vagas, acesso até 30/06/2027 em `oferta.acesso_ate`), NÃO publicado. Publicar = abrir o beta; `venda_ate` fecha a entrada de novos sem tirar quem já entrou.
- O dado do Painel Richter só entra por `ingerir_richter` (service_role), que recusa MVRV ou zona incoerentes.

## Beta de custo zero (agora)
Para testar com o sócio sem pagar nada: sem servidor, sem WhatsApp pago, sem domínio.
- Coleta: migration `coleta_gratis`. O próprio Supabase (extensões `http` e `pg_cron`, plano grátis) roda `coletar_gratis()` todo dia às 04:20 UTC.
  - Coin Metrics Community API (CC BY-NC 4.0: uso não comercial, com atribuição): preço, MVRV, capitalização, oferta, hashrate; blocos e emissão. A dificuldade (DiffLast) não está no plano aberto (403): o gráfico de dificuldade fica em "Em breve" até o nó.
  - BGeometrics, plano grátis: custo dos holders de curto e longo prazo (desde 2022, uns 7 dias de atraso).
  - Grava com `fonte = 'coinmetrics-community'` e nunca sobrescreve linha do nó próprio (`no-proprio`). Resultado de cada dia em `coleta_log`.
  - Rodar na hora: `select public.coletar_gratis();` no SQL Editor.
- Indicadores no beta: preço realizado, custos STH/LTH, MVRV/Zona Richter, Z-Score, NUPL, hashrate e Hash Ribbons, dificuldade, Puell, média de 200 semanas, Pi Cycle. A página cita a fonte. Oferta em lucro e ondas HODL ficam em "Em breve" (só o nó calcula).
- Site: páginas Pro no GitHub Pages, sem link no menu e com `noindex`. Entrada pelo botão do beta em /pro/.
- Login: o SMTP padrão do Supabase só envia link mágico para quem é da equipe da organização no Supabase. Para o sócio entrar, configure um SMTP grátis (Gmail com senha de app, ou Brevo grátis) em Authentication > Emails > SMTP. Não convide o sócio para a organização: ela também tem o projeto do CE.
- Authentication > URL Configuration (10/12/2026): Site URL `https://estrategiabitcoin.com.br`; Redirect URLs `https://estrategiabitcoin.com.br/**`, `https://www.estrategiabitcoin.com.br/**` e o antigo `https://estrategiabitcoin.github.io/**`.

## Plano futuro (melhorias, depois do beta)
1. Nó próprio: servidor Hetzner CX33 (~€9/mês) com `scripts/onchain/servidor/cloud-init.yaml`; segredo INGERIR_TOKEN = saída de `eb-token`. Traz oferta em lucro, ondas HODL, custos STH/LTH sem atraso e histórico desde 2009, sem depender de licença. Os dados do nó substituem os da coleta grátis sozinhos.
2. Licença dos dados abertos: Coin Metrics Community é não comercial e o plano grátis da BGeometrics também; antes de cobrar, ou o nó cobre tudo, ou compra-se licença.
3. Derivativos e fluxos no estilo Bitcoin Counterflow: funding, juros em aberto, liquidações, fluxo dos ETFs, modelo de regime. Exige dado de corretoras (API paga ou coleta própria).
4. Taxas e uso da rede (transações por dia, taxas em BTC/US$), do nó.
5. Alertas pelo WhatsApp (Cloud API da Meta, ~R$ 0,035 por mensagem de utilidade): número dedicado, modelo "alerta_richter"; segredos WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO, WHATSAPP_APP_SECRET, WHATSAPP_VERIFICACAO, ALERTAS_TOKEN, RESEND_API_KEY, EMAIL_REMETENTE, SITE_URL; deploy de `alertas` e `whatsapp-webhook`; `WHATSAPP_NUMERO` em assets/pro/config.js; agendamento abaixo.
6. Domínio e hospedagem (11/12/2026): estrategiabitcoin.com.br servido pelo Cloudflare Pages (projeto `estrategiabitcoin`, conta contato.estrategiabitcoin@gmail.com, ligado a este repositório, branch main, sem build; cada commit publica sozinho). www redireciona para a raiz por Redirect Rule. O arquivo CNAME continua no repositório só para o GitHub Pages redirecionar estrategiabitcoin.github.io para o domínio. Falta: SMTP com o domínio (Resend).
7. Venda (2027, com CNPJ): gateway, `checkout` e `asaas-webhook`; publicar `pro-fundador`/`pro-anual`; fechar o beta com `venda_ate`.

## Alertas à escolha do cliente (28/12/2026)
- Página `/alertas/` (`assets/pro/alertas.js`). Lista pronta (25, `alertas_modelos`) e alerta próprio em 26 métricas (`alertas_metricas`: 19 grátis, 7 só do Pro). Limite: Grátis 1, Essencial 10, Pro 100 (`_limite_alertas`). Os da Escala são automáticos nos planos pagos e não contam.
- Regra: avaliação no fechamento do dia (cron `eb-alertas-clientes`, 21h25 a 22h55 de Brasília), só quando o valor cruza o limite. `alertas_catalogo` não mostra valor nem data das métricas do Pro a quem não tem o Pro.
- Envio: função `alertas`, modo `clientes` (`clientes.ts`): um e-mail por pessoa por dia e a conversa direta no Telegram. `email_teto_dia` em `alertas_config` (padrão 60) segura os e-mails no plano grátis do Resend, com Pro e Essencial na frente. Aumentar: `select public.alertas_config_gravar('email_teto_dia', '1000');`
- Telegram pessoal: função `telegram` (webhook). `select public._chamar_alertas('telegram_webhook', '{"conversas":true}');` liga também a conversa direta. Canal do Pro: `telegram_chats` lista onde o bot entrou e `select public._chamar_alertas('telegram_ligar', '{"chat_id":"..."}');` liga.
- Conta grátis precisa entrar por link de e-mail para ligar um alerta (o e-mail fica confirmado).
- Métrica nova: linha em `alertas_metricas` (e, se for calculada, um caso em `_alerta_serie`) e no mapa `ALERTA` de `assets/pro/indicadores.js`.

## Alertas por plano (28/12/2026, vale acima do que está abaixo)
| Plano | Canal | Quando | O quê |
|---|---|---|---|
| Grátis | /pro/ (`assets/pro/amostra.js`, `alertas_publicos`) | 7 dias depois | amostra dos últimos alertas do Pro |
| Essencial | e-mail | uma vez por dia no máximo, no fechamento (21h de Brasília) | zona e cruzamento do custo de curto e de longo prazo |
| Pro | Telegram, e-mail ou os dois (Minha conta) | cerca de 1 hora depois do cruzamento | os mesmos, mais pré-alerta a 5% e boletim das 7h (por e-mail, só se a pessoa ligar) |

- Migração `20261228120000_alertas_email.sql`; função `alertas` com os modos `alertas`, `boletim`, `fechamento`, `telegram_ligar`, `email_ligar`, `convite` e `estado`.
- Ligar o e-mail: segredo `RESEND_API_KEY` (Edge Functions, Secrets) e `select public._chamar_alertas('email_ligar');` (manda um teste ao fundador e grava `email_ligado = sim`). Desligar: `delete from public.alertas_config where chave = 'email_ligado';`
- Ligar o Telegram: bot do @BotFather como administrador do canal (publicar e convidar), segredo `TELEGRAM_BOT_TOKEN` e `telegram_ligar` (acima). LIGADO em 28/12/2026 no canal "EB Pro • Alertas".
- Convite do Telegram: `meu_convite_telegram()`, uma pessoa por convite, até 3 por cliente. Quando um contrato acaba, a pessoa ainda precisa ser tirada do canal à mão.
- Pré-alerta: só quando o preço entra na faixa de 5%; volta a valer depois de se afastar mais de 7%.
- Resend grátis: 100 e-mails por dia, somados aos links de login. Trocar de plano antes de passar de uns 80 assinantes do Essencial.

## Três planos, três selos, e o Substack à parte (28/12/2026)
- Selos do site: Grátis, Essencial e Pro, sempre o plano mais barato que abre o item (`EBCAT.selo` no catálogo, `tier` em plataforma.js). Não existe mais "Conta" nem "Aberto". Métrica do Essencial: `essencial:true` no catálogo; ferramenta: `pro:2` na ARVORE e `EBTrava(..., "essencial")`. Mudou o catálogo: `node scripts/metricas_busca.js` e `python3 scripts/versao.py`.
- Essencial hoje: Painel Richter e gráfico dos níveis com 12 meses (`painel_richter`), alerta por e-mail, simulador de alocação e imposto. Migração `20261228130000_essencial_no_site.sql`.
- A newsletter paga do Substack é outro produto: o site não vende a assinatura do Substack. Desde 29/12/2026 o EB Pro lê os textos pagos em /textos/; a conta grátis segue com o texto pago do mês.


## Motor de alertas
Regras no banco (`avaliar_alertas`): níveis do dia em `richter_diario` (preço realizado = MVRV 1, 3x ele = MVRV 3, custo do curto e do longo prazo); o cruzamento só vale depois de 1 hora do lado novo; cada nível dispara no máximo 1 vez a cada 24 h; pré-alerta a 5% (só WhatsApp, 1 por dia por nível); boletim das 7h (`boletim_diario`). O texto descreve e nunca recomenda.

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

## Venda no site (22/12/2026)

- Asaas na conta do fundador (CPF). `/assinar/?plano=essencial|pro` (assets/pro/assinar.js) → função `checkout` → Pix na tela ou cartão na página do Asaas → `asaas-webhook` → `registrar_evento_pagamento` abre o acesso.
- Segredos (Edge Functions > Secrets): `ASAAS_API_KEY`, `ASAAS_AMBIENTE=producao`, `ASAAS_WEBHOOK_TOKEN` (o mesmo do webhook no Asaas), `SITE_ORIGINS`.
- **Abrir**: `update produtos set publicado = true where slug in ('eb-essencial','eb-inteligencia');` **Fechar**: `false`. Os botões de /planos/, /pro/ e /obrigado/ trocam sozinhos (assets/pro/abertura.js).
- Compra teste: publicar `teste-compra` (R$ 5), abrir `/assinar/?plano=teste`, pagar, conferir, devolver no Asaas, despublicar.
- Textos pagos no Substack: liberados à mão; lista em /membros/admin/ > Vendas.
- Testes: `supabase/tests/venda_teste.sql` e `deno test -A supabase/functions/tests/`.

## Textos do Substack no site (/textos/, 29/12/2026)
- Página `/textos/` (`assets/pro/textos.js`): lista, leitura (`?t=slug`) e ebook dos pagos (`?ebook=todos` ou `?ebook=2026`, salvo em PDF pela impressão). Migração `20261229040000_textos_substack.sql`, testes `supabase/tests/textos_teste.sql` (`TESTES_OK 22`).
- Entrada: Substack > Settings > Export (.zip) e depois /membros/admin/ > Textos do Substack. Entra como rascunho; publicar é um botão. Reimportar atualiza sem duplicar.
- Texto pago nunca vai para este repositório (é público). Quem lê os pagos: só o EB Pro (decisão do fundador, 29/12/2026; muda a regra de 28/12 acima), pela função `_le_textos_pagos`, o único lugar da regra.
- Textos novos: os gratuitos entram sozinhos todo dia às 19h40 de Brasília (cron `eb-textos-gratis`, função `coletar_textos_gratis`, resultado em `coleta_log` com `fonte = textos`). Os pagos entram uma vez por semana pelo Chrome do fundador.
