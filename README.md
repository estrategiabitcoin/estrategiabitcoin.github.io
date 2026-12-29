# Estratégia Bitcoin · site

Endereço: https://estrategiabitcoin.com.br, hospedado no Cloudflare Pages (projeto `estrategiabitcoin`; cada commit na main publica sozinho). O antigo https://estrategiabitcoin.github.io continua no GitHub Pages só para redirecionar: não apague o arquivo CNAME.

- `index.html`: site com a Biblioteca.
- `dados/livros.json`: **lista de livros do acervo** (é aqui que se adiciona ou corrige livro).
- `dados/posts.json`: ajustes da lista "Os textos mais recentes" (quantidade, rótulos, posts a esconder).
- `termometro/`: Termômetro do Bitcoin. A página lê `termometro/dados.json`.
- `painel/`: Painel on-chain e Escala de Richter. A página lê `painel/series.json` (gráficos, gerado pelo robô todo dia) e `painel/dados.json` (painel da semana e alertas, gravado pelas tarefas do Claude aos domingos e quando há alerta).
- `scripts/painel_series.py`: monta as séries dos gráficos (Coin Metrics e BGeometrics) e a Escala de Richter (preço spot × preço realizado).
- `indicadores/`: página única (piloto) com Termômetro, Escala de Richter e Painel on-chain. Lê os JSON de `termometro/` e `painel/`.
- `etfs/`: fluxo diário dos ETFs de Bitcoin à vista dos EUA e custo médio estimado. Lê `ferramentas/etf.json`.
- `ciclo/`: Topo, fundo e recuperação. Três listas de oito sinais do ciclo (fundo, topo e recuperação): quantos estão acesos hoje, o valor de cada indicador, o limite e desde quando (aberto, com a conta grátis); o histórico desde 2011, quais sinais estavam acesos em cada dia e os períodos parecidos com hoje ficam no EB Pro (assets/ciclo.js). Lê `painel/ciclo.json`, gravado por `scripts/ciclo.py` com o dado diário da API do Bitview (CC BY 4.0) a cada rodada do robô; se o Bitview falhar, o arquivo anterior fica. Limites e textos de cada sinal ficam em `LISTAS`, no próprio script. Testes: `python3 scripts/teste_ciclo.py`. O histórico das três contagens também está em Gráficos (métrica `ciclo-sinais`, EB Pro), lido do mesmo arquivo.
- `dca/`: calculadora DCA com multiplicadores pelas faixas do MVRV (Escala de Richter). Lê `painel/series.json` e `ferramentas/dolar.json`.
- `brasil/`: Painel Brasil. Preço em reais e Prêmio Brasil ao vivo (Coinbase, AwesomeAPI, Mercado Bitcoin, Binance e Foxbit, direto do navegador), histórico do prêmio, comparador Bitcoin × CDI/Selic/poupança/IPCA/dólar, calculadora de IR, resumo dos fundos da CVM, leis e projetos. Lê `ferramentas/painel_brasil.json`, `ferramentas/brasil.json` e `brasil/projetos.json`.
- `membros/impostos-brasil/` (EB Pro): Impostos do Brasil no estilo do Impostômetro: arrecadação federal ano a ano desde 1995 (nominal e corrigida pelo IPCA), tabela da Receita por ano, dias trabalhados para pagar impostos (IBPT, desde 1986) e arrecadação por tributo. Lê `ferramentas/impostos_brasil.json`, atualizado à mão: total do ano e tributos pelo relatório de janeiro da Receita (sai em fevereiro), parcial do ano a cada relatório mensal, dias trabalhados no fim de maio (IBPT).
- `bitcoin-x-cdi/` e `premio-brasil/`: páginas abertas, sem conta (exceção de 28/12/2026 à regra de 20/12), feitas para o Google, a imprensa e os vídeos. Os números entre `<!--AUTO:nome-->` são escritos no HTML por `scripts/paginas_abertas.py`, que também grava o `sitemap.xml`. A calculadora é `assets/abertas.js`.
- Origem do cadastro: `assets/tema.js` guarda por 30 dias o primeiro link de fora (`eb-origem`) e `ebOrigem()` entrega isso ao cadastro, ao relatório e ao login.
- `metricas/`: catálogo de métricas. Monta a lista com todas as métricas de `assets/pro/catalogo.js` (seção, pasta, nível de acesso e fonte) e junta as fichas escritas à mão na própria página (a conta e como ler). Métrica nova em Gráficos aparece ali sozinha; ficha à mão é opcional.
- `aprenda/`: Guia do holder em 5 perguntas (respostas calculadas com o dado do dia) e as aulas 1 e 2. Lê `painel/series.json`.
- `painel/zonas_dia.json`: leitura congelada da Escala de Richter, uma linha por dia, gravada por `painel_series.py` depois do fechamento (UTC) e nunca reescrita. Dia em que o robô falhou entra na execução seguinte. Não edite à mão.
- `scripts/painel_brasil.py`: grava `ferramentas/painel_brasil.json` (Coinbase, Mercado Bitcoin e Banco Central/SGS). Teste sem internet: `--teste pasta_de_fixtures`.
- `scripts/ferramentas.py`: grava `ferramentas/etf.json` (BGeometrics + Coin Metrics) e `ferramentas/dolar.json` (Banco Central, SGS 3698).
- `scripts/montar_site.py`: monta o acervo, as capas e a lista de textos a partir do feed do Substack.
- `scripts/coleta.py`: busca os dados públicos do Termômetro (Coin Metrics, alternative.me, Banco Central, FRED).
- `.github/workflows/atualizar.yml`: roda tudo sozinho. Textos do Substack a cada 3 horas; Termômetro todo dia às 7h17 (Brasília). Para atualizar na hora: aba **Actions** → *Atualizar site* → **Run workflow**.

## Como adicionar um livro

1. Abra `dados/livros.json` no GitHub e clique no lápis (Edit).
2. Copie um bloco de livro inteiro, de `{` até `},`, e cole logo abaixo dele.
3. Troque os campos:
   - `id`: o próximo número livre (ex.: `EB-033`). Não reaproveite números.
   - `titulo`, `autor`, `resumo` (uma frase dizendo por que vale a leitura).
   - `estante`: uma destas: `Bitcoin`, `Economia`, `Escola Austríaca`, `Negócios e finanças`, `Literatura`, `Outros`.
   - `comprar`: o link de afiliado da Amazon (SiteStripe → Texto).
   - `capa`: na página do livro na Amazon, clique com o botão direito na capa → "Copiar endereço da imagem". Se ficar em branco (`null`), o site usa a capa provisória com a cor da estante.
   - `pdf`: link do PDF grátis, ou `null`.
   - `comentado`: link do post do Substack que comenta o livro, ou `null`.
4. Clique em **Commit changes**. Em 1 ou 2 minutos o site se atualiza sozinho (contadores, filtros e capa incluídos).

Se algo estiver errado no arquivo (vírgula faltando, estante com nome diferente), a atualização para e o site continua como estava. A aba **Actions** mostra o erro.

Conteúdo educacional; não é recomendação de investimento.

## Relatório anual em PDF (/relatorio/)

O PDF de `relatorio/pdf/` sai do modelo em `relatorio/modelo/`: `capa.html` (capa), `corpo.html` (texto, tabelas e gráficos em SVG) e `relatorio.css` (identidade do EB, fontes em `fontes/`). Para mudar o texto, edite `corpo.html` e gere de novo:

    pip install playwright pypdf && python -m playwright install chromium
    python relatorio/modelo/gerar_pdf.py

O nome do arquivo não muda, para não quebrar links já enviados. Para uma edição nova, copie os dois HTML, troque o texto e ajuste `SAIDA` e `TITULO` em `gerar_pdf.py`.

## Grátis × EB Pro (desde 14/12/2026)
- O mapa do que é grátis e do que é Pro está na aba "Site no ar" da planilha "EB: pacote de implementações" e na seção 2 do "EB: plano único". Mudança no mapa passa pelo CEO antes de ir ao ar.
- Páginas grátis mostram a leitura do dia; o gráfico com histórico desses sinais fica em /membros/indicadores/ (assets/pro/indicadores.js).
- A calculadora é uma só e é grátis: dca/index.html, com a venda na euforia (swing) inclusa. Desde 14/12/2026 não existe mais o Laboratório do EB Pro: /membros/laboratorio/ só redireciona para /dca/.
- Trava atual: as páginas Pro só desenham para quem tem acesso ativo, mas as séries tiradas de dados públicos (preço, MVRV, Prêmio Brasil, fundos da CVM) seguem nos JSON do repositório. Antes de abrir o lote pago, tirar do repositório o que for dado do nó ou licenciado (custo de curto e longo prazo hoje).

## Gráficos interativos e painel do Pro (desde 14/12/2026)
- Todos os gráficos do site usam `assets/graficos.js` (`EBG.chart`), sobre a TradingView Lightweight Charts™ 5.4 (`assets/lightweight-charts.standalone.production.js`, Apache 2.0, licença em `assets/lightweight-charts.LICENSE.txt`; o logo da TradingView no gráfico é o crédito exigido). Em /brasil/, /etfs/ e /dca/ o `EBC.chart` antigo (SVG) fica só de reserva, se a biblioteca não carregar.
- Regra grátis × Pro: dado público com gráfico e histórico é grátis; a camada do EB (níveis, STH/LTH, alertas, comparação, painel pessoal, indicadores próprios como o histórico do Prêmio Brasil) é Pro.
- EB Pro: `assets/pro/catalogo.js` (catálogo e dados dos indicadores), `/membros/indicadores/` = bancada (comparar no eixo da esquerda, tabela dia a dia, "Fixar no meu painel"), `/membros/#painel` = painel pessoal (Supabase: `paineis_pro`, funções `meu_painel` e `salvar_painel`, migração `20261214160000_painel_pessoal.sql`).
- Desde 14/12/2026 (rastreio do site): o custo de curto e longo prazo (STH/LTH) não sai mais em painel/series.json; o Prêmio Brasil público tem só 45 dias e um resumo (o histórico fica no Supabase, tabela premio_brasil, coletada por coletar_premio às 8h35 e 20h35); o custo médio dos ETFs e os fundos fundo a fundo são do EB Pro (assets/pro/catalogo.js).

## Plataforma (desde dez/2026)

O site tem dois lados, como o Glassnode:

- **Site** (home, `/pro/`, `/relatorio/`, `/biblioteca/`, termos): `assets/site.css` (home e futuras páginas) e o cabeçalho de `scripts/cabecalho.py` (biblioteca, relatório, obrigado).
- **Plataforma** (todas as páginas de dados): barra de cima com as seções (Visão geral, Gráficos, Painéis, Ferramentas, Academia), busca de métricas (tecla /) e menu lateral, montados por `assets/plataforma.js` + `assets/plataforma.css`.
  - Visão geral: `/indicadores/` (ciclo hoje: ao vivo, Termômetro, Escala de Richter, macro).
  - Gráficos: `/graficos/` (todas as métricas, grátis e Pro). Catálogo em `assets/pro/catalogo.js`; página em `assets/pro/indicadores.js`. `/membros/indicadores/` redireciona para cá.
  - Painéis: `/etfs/`, `/brasil/`, `/membros/` (Meu painel, Pro). Ferramentas: `/dca/` e, no Pro, `/membros/alocacao/`, `/membros/imposto/`, `/membros/carta/`. Academia: `/aprenda/`, `/metricas/`.
  - `scripts/plataforma.py` põe as páginas de dados antigas dentro da casca (tira cabeçalho, faixa de ferramentas, convite da newsletter e rodapé). Não rodar `scripts/cabecalho.py` nelas.
  - Painéis no formato do menu do Glassnode Studio (desde 22/12/2026): 25 painéis em `assets/paineis.js` (`PAINEIS`), em grupos Ciclo, Mercado à vista, Derivativos, ETFs e tesourarias, On-chain: rede, On-chain: oferta e lucro, Brasil e Macro; o menu lateral está em `ARVORE` de `assets/plataforma.js`. Cada painel lista métricas do catálogo (`m`) e, em `breve`, cartões "em breve" do que precisa de coletor diário ou só existe em fonte paga. Endereços antigos (`#preco`, `#holders`) passam por `ALIAS`.
  - Tipos de métrica do catálogo além das séries do site: `BVM` (série do Bitview lida na hora), `BVC` (série do Bitview com conta do EB, `calc`; `antes` = dias a mais para a conta, `tudo` = histórico inteiro), `APIM` (série de API pública lida pelo navegador de quem vê: Binance, Bybit, OKX, Coinbase, Bitstamp, Deribit, mempool.space, DefiLlama; `carga(jan)` devolve as linhas) e `FOTO` (retrato de agora, por vencimento ou preço de exercício, desenhado em barras ou linha por `desenhaFoto`). As APIM e FOTO não passam pelo servidor do EB nem ficam gravadas: se a fonte cair, o cartão avisa e o resto do painel segue. Antes de cobrar por elas, conferir os termos de uso de cada corretora.
  - Métrica nova: acrescente no catálogo (`TODAS` ou `MAIS`, com `nivel:2` para conta grátis e `pro:true` para EB Pro, e a pasta em `LUGAR`) e regere a lista `METRICAS` de `assets/plataforma.js` (a busca) com `node scripts/metricas_busca.js`. Em 22/12/2026: 229 métricas em 4 seções e 25 pastas, no formato do Glassnode Studio (122 abertas, 77 com conta grátis, 30 Pro); o número aparece na faixa "A plataforma em números" da página inicial (`index.html`), que precisa ser atualizada à mão. As fórmulas das métricas novas seguem as definições publicadas pelo Glassnode Studio (conferidas em 22/12/2026): bandas de desvio extremo (MVRV com média e desvio de todo o histórico; aSOPR, Puell e Reserve Risk com 4 anos), estocástico (14, 3), Fibonacci ancorado no fundo de 2022, base de 3 meses interpolada para 90 dias, funding ponderado pelo contrato em aberto, oscilador do SSR (média de 200 dias dentro das bandas de Bollinger 200, 2), RPV na média de 7 dias e NRPL relativo na de 30. Onde a fonte do EB difere (corretoras, stablecoins da DefiLlama), o texto da métrica diz. As do Bitview com `bvd` vêm direto da API do Bitview quando o gráfico abre.
  - Tema claro e escuro: o CSS usa `light-dark(claro, escuro)`, gerado por `scripts/tema.py` (rode depois de `scripts/cabecalho.py` e antes de `scripts/versao.py`; pode rodar de novo). `assets/tema.js` vai no `<head>` de toda página: aplica o tema salvo (`eb-tema`), põe o controle discreto "Tema" no pé do menu lateral e no rodapé, e troca as cores dos gráficos.
  - Macro do mundo: `scripts/macro_mais.py` grava `painel/macro.json` (FRED e Banco Central Europeu). O FRED usa a chave da API quando existe o segredo `FRED_API_KEY` no GitHub; sem ela, o CSV, que às vezes responde 403.
  - Grátis: dado público, uma leitura por semana nas métricas on-chain (`painel/series.json`). EB Pro: as mesmas métricas dia a dia (Supabase), as métricas só do Pro, comparar, tabela dia a dia e painel pessoal.

## Versão dos arquivos (cache)

A Cloudflare manda o navegador guardar JS e CSS por 4 horas. Depois de mudar qualquer arquivo de `assets/`, rode `python3 scripts/versao.py`: ele põe `?v=` com o hash do arquivo nos links das páginas, e o navegador baixa a versão nova na hora.
