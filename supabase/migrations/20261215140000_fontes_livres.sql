-- Fontes com uso comercial liberado e indicadores novos (15/12/2026, pedido do fundador: "Troque as fontes e inclua os indicadores no site").
--
-- 1. A coleta antiga (Coin Metrics Community, licença não comercial, e BGeometrics, uso pessoal) para de rodar: o Bitview já cobre
--    richter_diario e rede_diario desde 14/12/2026.
-- 2. Stablecoins: sai a DefiLlama (termos vedam uso comercial sem autorização escrita). Entram os números publicados pelos próprios
--    emissores: Tether (app.tether.to/transparency.json: tokens emitidos por rede, menos a reserva não emitida e os bloqueados) e
--    Circle (api.circle.com/v1/stablecoins: USDC em circulação). Só o valor do dia existe nessas fontes, então a série recomeça hoje.
--    O histórico que veio da DefiLlama (e o SSR e as stablecoins de real calculados com ele) não é apagado: muda para chaves dl_*
--    de nível 9 (interno, nunca sai no serie_bitview). Se a DefiLlama autorizar por escrito, basta devolver as chaves.
-- 3. Séries novas do Bitview (CC BY 4.0, uso comercial com crédito): coortes, lucro e prejuízo realizados, Reserve Risk, RHODL,
--    thermocap, NVT, carteiras por tamanho, receita dos mineradores, taxas, hash price e Taproot.
-- 4. Posição na CME por tipo de participante: relatório COT da CFTC (dado público do governo dos EUA), semanal, EB Pro.

-- 1 ---------------------------------------------------------------------------------------------------------------
select cron.unschedule('eb-coleta-gratis') where exists (select 1 from cron.job where jobname = 'eb-coleta-gratis');

-- 2 ---------------------------------------------------------------------------------------------------------------
insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('dl_st_total', 'ext:defillama-arquivo', 9, false, 1, 3),
  ('dl_st_usdt',  'ext:defillama-arquivo', 9, false, 1, 3),
  ('dl_st_usdc',  'ext:defillama-arquivo', 9, false, 1, 3),
  ('dl_st_brl',   'ext:defillama-arquivo', 9, false, 1, 3),
  ('dl_ssr',      'ext:defillama-arquivo', 9, false, 1, 3)
on conflict (chave) do nothing;
update public.bitview_diario set chave = 'dl_' || chave where chave in ('st_total', 'st_usdt', 'st_usdc', 'st_brl', 'ssr');
delete from public.bitview_mapa where chave = 'st_brl';
update public.bitview_mapa set serie = 'ext:tether-transparencia' where chave = 'st_usdt';
update public.bitview_mapa set serie = 'ext:circle-api' where chave = 'st_usdc';
update public.bitview_mapa set serie = 'ext:calculo-eb' where chave = 'st_total';

create or replace function public.coletar_stablecoins()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; v_avisos text[] := '{}'; n_bin int := 0; n_ptax int := 0; v_ini bigint; v_res jsonb;
        v_usdt numeric; v_usdc numeric;
begin
  perform set_config('statement_timeout', '0', true);
  -- Tether: soma, rede a rede, dos tokens emitidos menos a reserva ainda não emitida e os bloqueados (US$ bilhões)
  begin
    j := public._baixar_json('https://app.tether.to/transparency.json')->'data'->'usdt';
    select sum(case when k like 'totaltokens\_%' then 1 else -1 end * coalesce(nullif(j->>k, '')::numeric, 0)) / 1e9
      into v_usdt
    from jsonb_object_keys(j) k
    where k like 'totaltokens\_%' or k like 'reserve\_balance\_%' or k like 'quarantined\_%';
    if v_usdt is null or v_usdt < 50 then raise exception 'USDT fora do esperado: %', v_usdt; end if;
    insert into public.bitview_diario (chave, dia, v) values ('st_usdt', current_date, round(v_usdt, 3)::double precision)
    on conflict (chave, dia) do update set v = excluded.v;
  exception when others then v_avisos := v_avisos || ('tether: ' || sqlerrm); end;
  -- Circle: USDC em circulação (US$ bilhões)
  begin
    j := public._baixar_json('https://api.circle.com/v1/stablecoins');
    select (e->>'totalAmount')::numeric / 1e9 into v_usdc from jsonb_array_elements(j->'data') e where e->>'symbol' = 'USDC';
    if v_usdc is null or v_usdc < 10 then raise exception 'USDC fora do esperado: %', v_usdc; end if;
    insert into public.bitview_diario (chave, dia, v) values ('st_usdc', current_date, round(v_usdc, 3)::double precision)
    on conflict (chave, dia) do update set v = excluded.v;
  exception when others then v_avisos := v_avisos || ('circle: ' || sqlerrm); end;
  -- USDT + USDC (as duas maiores, mais de 85% das stablecoins em dólar)
  insert into public.bitview_diario (chave, dia, v)
  select 'st_total', a.dia, round((a.v + b.v)::numeric, 3)::double precision
  from public.bitview_diario a join public.bitview_diario b on b.chave = 'st_usdc' and b.dia = a.dia
  where a.chave = 'st_usdt'
  on conflict (chave, dia) do update set v = excluded.v;

  -- Binance USDT/BRL, fechamento diário (UTC). Pendente de autorização por escrito da corretora (ver doc do site).
  begin
    v_ini := coalesce((select (extract(epoch from max(dia) - 10) * 1000)::bigint from public.bitview_diario where chave = 'usdt_brl'),
                      extract(epoch from date '2020-01-01')::bigint * 1000);
    loop
      j := public._baixar_json('https://api.binance.com/api/v3/klines?symbol=USDTBRL&interval=1d&limit=1000&startTime=' || v_ini);
      exit when jsonb_array_length(j) = 0;
      insert into public.bitview_diario (chave, dia, v)
      select 'usdt_brl', to_timestamp((e->>0)::bigint / 1000)::date, round((e->>4)::numeric, 4)::double precision
      from jsonb_array_elements(j) e
      on conflict (chave, dia) do update set v = excluded.v;
      n_bin := n_bin + jsonb_array_length(j);
      exit when jsonb_array_length(j) < 1000;
      v_ini := (j->-1->>0)::bigint + 86400000;
    end loop;
  exception when others then v_avisos := v_avisos || ('binance: ' || sqlerrm); end;

  -- PTAX de venda (SGS 1), desde 2020
  begin
    j := public._baixar_json('https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial='
         || to_char(coalesce((select max(dia) - 15 from public.bitview_diario where chave = 'ptax'), date '2020-01-01'), 'DD/MM/YYYY')
         || '&dataFinal=' || to_char(current_date, 'DD/MM/YYYY'));
    insert into public.bitview_diario (chave, dia, v)
    select 'ptax', to_date(e->>'data', 'DD/MM/YYYY'), (e->>'valor')::double precision from jsonb_array_elements(j) e
    on conflict (chave, dia) do update set v = excluded.v;
    get diagnostics n_ptax = row_count;
  exception when others then v_avisos := v_avisos || ('ptax: ' || sqlerrm); end;

  -- Prêmio do dólar cripto: USDT/BRL ÷ última PTAX disponível até o dia − 1, em %
  insert into public.bitview_diario (chave, dia, v)
  select 'usdt_premio', u.dia, round(((u.v / p.v - 1) * 100)::numeric, 3)::double precision
  from public.bitview_diario u
  cross join lateral (select v from public.bitview_diario p where p.chave = 'ptax' and p.dia <= u.dia order by p.dia desc limit 1) p
  where u.chave = 'usdt_brl'
  on conflict (chave, dia) do update set v = excluded.v;

  -- SSR: valor de mercado do bitcoin ÷ (USDT + USDC). Usa o último preço e a última oferta do Bitview até o dia.
  insert into public.bitview_diario (chave, dia, v)
  select 'ssr', s.dia, round((pr.v * ofe.v / (s.v * 1e9))::numeric, 3)::double precision
  from public.bitview_diario s
  cross join lateral (select v from public.bitview_diario x where x.chave = 'preco' and x.dia <= s.dia order by x.dia desc limit 1) pr
  cross join lateral (select v from public.bitview_diario x where x.chave = 'oferta' and x.dia <= s.dia order by x.dia desc limit 1) ofe
  where s.chave = 'st_total' and s.v > 0
  on conflict (chave, dia) do update set v = excluded.v;

  v_res := jsonb_build_object('ok', true, 'fonte', 'stablecoins', 'usdt_bi', v_usdt, 'usdc_bi', v_usdc,
                              'binance', n_bin, 'ptax', n_ptax, 'avisos', to_jsonb(v_avisos));
  insert into public.coleta_log (ok, resultado) values (true, v_res);
  return v_res;
end $$;
revoke all on function public.coletar_stablecoins() from public, anon, authenticated;

-- 3 ---------------------------------------------------------------------------------------------------------------
-- nível: 0 aberto, 2 conta grátis, 3 EB Pro, 9 interno. escala converte para a unidade do gráfico.
insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('sth_mvrv',     'sth_mvrv',                              3, false, 1,    4),
  ('lth_mvrv',     'lth_mvrv',                              3, false, 1,    4),
  ('sth_nupl',     'sth_nupl',                              2, true,  1,    4),
  ('lth_nupl',     'lth_nupl',                              2, true,  1,    4),
  ('rp_1s',        'age_1d_to_1w_realized_price',           3, false, 1,    2),
  ('rp_1m',        'age_1w_to_1m_realized_price',           3, false, 1,    2),
  ('rp_6m',        'age_6m_to_9m_realized_price',           3, false, 1,    2),
  ('rp_1a',        'age_1y_to_18m_realized_price',          3, false, 1,    2),
  ('rp_2a',        'age_2y_to_3y_realized_price',           3, false, 1,    2),
  ('rp_5a',        'age_5y_to_6y_realized_price',           3, false, 1,    2),
  ('o_10a',        'age_10y_to_12y_supply',                 0, true,  1e-6, 4),
  ('o_12a',        'age_12y_to_15y_supply',                 0, true,  1e-6, 4),
  ('o_15a',        'age_over_15y_supply',                   0, true,  1e-6, 4),
  ('lucro_real',   'realized_profit_sum_24h',               2, true,  1e-6, 2),
  ('prej_real',    'realized_loss_sum_24h',                 2, true,  1e-6, 2),
  ('nrpl',         'net_realized_pnl_sum_24h',              2, true,  1e-6, 2),
  ('lp_razao',     'realized_profit_to_loss_24h',           3, true,  1,    4),
  ('asopr',        'adjusted_sopr_24h',                     2, false, 1,    4),
  ('dormencia',    'dormancy_24h',                          2, true,  1,    2),
  ('reserve_risk', 'reserve_risk',                          3, false, 1,    8),
  ('rhodl',        'rhodl_ratio',                           3, false, 1,    2),
  ('termocap',     'thermo_cap',                            2, false, 1e-9, 3),
  ('cap_mercado',  'market_cap',                            0, false, 1e-9, 3),
  ('nvt',          'nvt',                                   2, false, 1,    3),
  ('nvt_sinal',    'nvt_signal',                            2, false, 1,    3),
  ('bal_1',        'balance_1_to_10_btc_supply_share',      3, true,  1,    3),
  ('bal_10',       'balance_10_to_100_btc_supply_share',    3, true,  1,    3),
  ('bal_100',      'balance_100_to_1k_btc_supply_share',    3, true,  1,    3),
  ('bal_1k',       'balance_1k_to_10k_btc_supply_share',    3, true,  1,    3),
  ('bal_10k',      'balance_10k_to_100k_btc_supply_share',  3, true,  1,    3),
  ('bal_100k',     'balance_over_100k_btc_supply_share',    3, true,  1,    3),
  ('end_1',        'balance_1_to_10_btc_address_count',     0, true,  1,    0),
  ('end_10',       'balance_10_to_100_btc_address_count',   0, true,  1,    0),
  ('end_100',      'balance_100_to_1k_btc_address_count',   0, true,  1,    0),
  ('end_1k',       'balance_1k_to_10k_btc_address_count',   0, true,  1,    0),
  ('end_10k',      'balance_10k_to_100k_btc_address_count', 0, true,  1,    0),
  ('end_100k',     'balance_over_100k_btc_address_count',   0, true,  1,    0),
  ('receita_min',  'coinbase_sum_24h_usd',                  0, false, 1e-6, 3),
  ('taxas_part',   'fee_share_24h',                         0, true,  1,    3),
  ('hashprice',    'hash_price',                            0, false, 1,    3),
  ('p2tr_oferta',  'p2tr_supply_share',                     0, true,  1,    3),
  ('p2tr_tx',      'p2tr_tx_share_1m',                      0, true,  1,    3)
on conflict (chave) do update set serie = excluded.serie, nivel = excluded.nivel, zero_ok = excluded.zero_ok,
  escala = excluded.escala, casas = excluded.casas;

-- 4 ---------------------------------------------------------------------------------------------------------------
-- COT da CFTC, Traders in Financial Futures (futuros e opções combinados), contrato de bitcoin da CME (código 133741, 5 BTC).
-- A posição é de terça; grava no domingo seguinte (+5 dias), para entrar na série semanal de domingos do serie_bitview.
insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('cot_oi',      'ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_am_l',    'ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_am_s',    'ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_lev_l',   'ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_lev_s',   'ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_dealer_l','ext:cftc-tff-133741', 3, true, 1, 0),
  ('cot_dealer_s','ext:cftc-tff-133741', 3, true, 1, 0)
on conflict (chave) do update set serie = excluded.serie, nivel = excluded.nivel, zero_ok = excluded.zero_ok,
  escala = excluded.escala, casas = excluded.casas;

create or replace function public.coletar_cot()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; n int := 0; v_res jsonb;
begin
  perform set_config('statement_timeout', '0', true);
  j := public._baixar_json('https://publicreporting.cftc.gov/resource/yw9f-hn96.json?$limit=5000'
       || '&$order=report_date_as_yyyy_mm_dd&$where=cftc_contract_market_code=%27133741%27');
  insert into public.bitview_diario (chave, dia, v)
  select k.chave, (e->>'report_date_as_yyyy_mm_dd')::date + 5, (e->>k.campo)::double precision
  from jsonb_array_elements(j) e
  cross join (values ('cot_oi','open_interest_all'), ('cot_am_l','asset_mgr_positions_long'), ('cot_am_s','asset_mgr_positions_short'),
                     ('cot_lev_l','lev_money_positions_long'), ('cot_lev_s','lev_money_positions_short'),
                     ('cot_dealer_l','dealer_positions_long_all'), ('cot_dealer_s','dealer_positions_short_all')) k(chave, campo)
  where e ? k.campo and nullif(e->>k.campo, '') is not null
  on conflict (chave, dia) do update set v = excluded.v;
  get diagnostics n = row_count;
  v_res := jsonb_build_object('ok', true, 'fonte', 'cftc-cot', 'linhas', n);
  insert into public.coleta_log (ok, resultado) values (true, v_res);
  return v_res;
end $$;
revoke all on function public.coletar_cot() from public, anon, authenticated;

select cron.unschedule('eb-coleta-cot') where exists (select 1 from cron.job where jobname = 'eb-coleta-cot');
select cron.schedule('eb-coleta-cot', '15 12 * * 6', 'select public.coletar_cot()');
