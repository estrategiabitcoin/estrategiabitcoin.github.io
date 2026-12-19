# Laboratório de estratégias

- `tecnicos.py`: referência em Python dos indicadores técnicos (a produção é a função SQL `calcular_tecnicos()`).
- `laboratorio.py`: motor de teste. Gera `laboratorio/resultados.json`, que a página /laboratorio/ lê.

Para refazer (a cada trimestre): exporte do Supabase a tabela diária com dia, abertura, máxima, mínima, preço, MVRV,
preço realizado e custos STH/LTH (mesma consulta usada em 19/12/2026) para `diario.json`, instale
`numpy pandas scipy hmmlearn` e rode `python laboratorio.py`. As regras do teste estão no topo do arquivo (CFG) e
não devem ser afrouxadas para aprovar regras.

- `variacoes.py` (19/12/2026): três variações da regra da Escala de Richter, criadas depois do primeiro teste, no mesmo
  motor e filtro. A conta em reais usa a PTAX diária (SGS 1 até 2019, tabela `bitview_diario` chave `ptax` depois) e o CDI
  mensal (SGS 4391), salvos em `brl.json`. Os resultados entram em `laboratorio/resultados.json` na chave `variacoes`.
