-- Derivativos grátis (19/12/2026): o COT da CFTC (futuro de bitcoin da CME, relatório Traders in Financial Futures)
-- é dado público do governo dos EUA. Pela regra de 14/12 (dado público = grátis), as séries cot_* saem do nível 3 (EB Pro)
-- e vão para o nível 0 (aberto). Alimentam as métricas cot, cme-oi, cme-alav, cme-fundos e cme-quem do catálogo.
update public.bitview_mapa set nivel = 0 where chave like 'cot\_%';
select public.atualizar_cache_bitview();
