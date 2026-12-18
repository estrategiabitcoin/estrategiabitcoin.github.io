# Peças de redes do Estratégia Bitcoin: regras de design

Vale para carrossel, card do feed, card do LinkedIn, capa e vídeo do Reels, TikTok e Shorts.
Escrito em 18/12/2026, depois da auditoria das peças de 16 a 18/12 com a lista do artigo
"How I unslop design" (Hewar, x.com/hewarsaber/status/2133864530132214094).

As peças saem só do `gerar.py` desta pasta. Ele aplica estas regras e recusa o roteiro que
fura alguma delas. Se uma regra estiver atrapalhando, mude a regra aqui e no `pecas.css`,
não contorne na tarefa.

## O que fazia as peças parecerem feitas por IA

Encontrado nas peças de 16 a 18/12:

- Quatro famílias de letra numa semana: serifada na capa, Roboto Light nos slides, condensada
  em caixa alta no vídeo, itálico na assinatura. Nenhuma é a da marca.
- Sobretítulo verde em caixa alta espaçada em todo slide ("DOIS RELÓGIOS", "O QUE O COMERCIANTE FEZ").
- Uma palavra pintada de verde em todo título. Quando tudo tem destaque, nada tem.
- Verde do Substack (#17A34A) como cor da marca. No site, verde quer dizer sinal de alta.
- Laranja no número da Zona do dia. Laranja não é da marca, e no site essa zona é azul.
- Slides brancos, pretos e verdes alternados sem motivo.
- Assinatura dupla em todo slide: "Estratégia Bitcoin 🇧🇷" em itálico mais o endereço em caixa alta.
- Emoji da bandeira ao lado do logo, que já é a bandeira.
- Lista numerada 01, 02, 03 em verde.
- Ponto do meio ("MVRV · 16/12/2026") e nome de seção no topo do vídeo ("O ANALISTA MONETÁRIO").
- Texto que repete o gráfico ("Abaixo de 1, Acumulação. Acima de 3, Euforia" num slide só para isso).
- Recuo diferente entre itens da mesma lista (148 px num, 153 px no outro).

## Proibido nas peças

Sobretítulo. Nome de seção. Emoji. Ponto do meio (·). Seta (→). Travessão. Lista com 01, 02, 03.
Letra serifada. Itálico. Degradê. Brilho. Ícone desenhado. Botão desenhado (a imagem não é
clicável). Fundo de cor que muda de slide para slide. Cor sem significado.

## Letra

Uma família: Inter. Inter Tight 800 nos títulos e números, Inter 400 e 600 no texto.
Três tamanhos por peça, na tela de 1080 px de largura:

| Papel | Tamanho | Uso |
| --- | --- | --- |
| Título | 76 px, Inter Tight 800, entrelinha 1,06 | Uma frase. No máximo 3 linhas na capa |
| Texto | 42 px, Inter 400, entrelinha 1,36 | Até 34 palavras |
| Pequeno | 30 px, Inter 400 | Fonte do dado, endereço do site, rótulos da régua |
| Número | 220 px, Inter Tight 800 | Substitui o título no slide de número. Nunca os dois juntos |

Hierarquia se faz com cor antes de tamanho: título em `texto`, o resto em `suave`.
Texto que não cabe se corta. Não se diminui a letra.

## Cor

Os valores são os do site (`assets/eb.css`).

| Token | Valor | Papel |
| --- | --- | --- |
| fundo | #0d0e10 | Fundo de todas as peças, sempre o mesmo |
| texto | #f4f4f5 | Título, número, marca da lista (17,6:1 sobre o fundo) |
| suave | #a1a3ab | Texto, fonte, endereço (7,7:1) |
| amarelo | #fddd10 | Só o sublinhado de uma frase-chave. No máximo 2 por carrossel |

Cores de dado, só no número e na régua, com o mesmo sentido do site:

| Escala de Richter | Termômetro |
| --- | --- |
| Acumulação #3d74e0 | Valor extremo #3d74e0, Valor #8fb0ee |
| Intermediária #7a7a7a | Neutro #7a7a7a |
| Euforia #e5534b | Aquecido #f2c94c, Euforia #e5534b |

Verde (#16a34a) fica para sinal de alta ou entrada, quando houver um. Não é cor de enfeite.

## Espaço

Escala única: 8, 16, 24, 32, 48, 64, 96 px. Valor fora dela é erro.

- Margem lateral: 96 px.
- Quadrado (1080 × 1080): texto começa a 120 px do topo, alinhado em cima, em todos os slides,
  para o título ficar no mesmo lugar ao passar o carrossel.
- Vertical (1080 × 1920): texto centrado na área livre entre 336 px do topo e 416 px da base,
  fora das barras do Instagram e do TikTok.
- Título para texto: 32. Número ou régua para texto: 48. Texto para fonte: 48. Itens da lista: 24.
- Cantos: 8 px. Caixa dentro de caixa: raio de fora = raio de dentro + o espaço entre elas.

## Marca

O símbolo (disco azul com ₿, `assets/marca/simbolo.png`) a 48 px no canto de baixo, à esquerda.
Na capa e no último slide, o endereço `estrategiabitcoin.com.br` ao lado, em `suave`.
Sem nome em itálico, sem bandeira em emoji, sem contador 02/08 (o Instagram já mostra os pontos).

## Os seis slides

| Tipo | Leva | Quando |
| --- | --- | --- |
| capa | imagem do post em cima, título embaixo | Primeiro slide de post com capa |
| numero | número grande, texto, fonte | Um dado que é o assunto do slide |
| texto | título, texto, fonte se houver dado | Uma ideia por slide |
| lista | título e até 4 itens; a marca de cada item é um dado (ano, valor) | Linha do tempo, comparação curta |
| regua | número na cor da faixa, régua da escala, texto | Zona do dia, Termômetro |
| cta | a tese do post, "Link na bio." | Último slide |

Post sem imagem (Zona do dia) começa pelo próprio número. O card do feed e do LinkedIn é o
primeiro slide sozinho. A capa do vídeo é o primeiro slide em 9:16.

## Texto

Antes de gerar, corte:

- Título com até 14 palavras e texto com até 34.
- O sobretítulo entra no título ("O comerciante parou de mandar metal", não "O QUE O COMERCIANTE FEZ" em cima).
- Se a régua ou o número já mostram, o texto não repete.
- Capa sem subtítulo: o título é a pergunta ou a ideia do post, uma vez só.
- Sem aforismo inventado. A frase do último slide sai do próprio post.

## Movimento (vídeo)

Uma coisa só se mexe: quando o slide muda, o texto aparece em 0,45 s subindo 32 px.
A capa já abre pronta, porque é o quadro que aparece no feed. Nada pulsa, nada brilha, sem
barra de progresso. A trilha do vídeo atual pode continuar (`--audio`), com saída em 1,5 s.

## Capa do post (Grok)

A imagem da capa entra nas peças, então ela também segue a marca:

- Tirar o "destaque laranja Bitcoin (#F7931A)" do prompt fixo: laranja não é da marca.
- Um estilo só para todas as capas (as de dezembro já estão em gravura em preto e branco: manter).
- Sem texto, sem logo, sem moeda dourada com ₿, sem circuito azul brilhando.

## Antes de publicar

1. Abrir o carrossel inteiro lado a lado: o título cai no mesmo lugar em todos?
2. Contar as cores: fora o fundo e os dois cinzas, só aparece amarelo (no máximo 2 vezes) e cor de dado?
3. Algum slide explica o que o gráfico do lado já mostra? Cortar.
4. Ler em voz alta: alguma frase soa como slogan que o post não escreveu? Cortar.

## Como gerar

```
python modelos/redes/gerar.py roteiro.json --saida redes/AAAA-MM-DD --audio trilha.m4a
```

Exemplos de roteiro em `exemplos/`. Formato do roteiro no topo do `gerar.py`.
