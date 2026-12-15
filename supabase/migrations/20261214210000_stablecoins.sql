-- Painel de stablecoins do EB.
-- Oferta de stablecoins (total em dólar, USDT, USDC e as de real): DefiLlama, API pública (os termos pedem autorização para uso comercial;
-- ver o doc "EB: mapa do Glassnode e do Bitview"). Prêmio do dólar cripto: USDT/BRL na Binance contra a PTAX de venda do Banco Central,
-- cálculo do EB. SSR: valor de mercado do bitcoin (Bitview) dividido pela oferta de stablecoins em dólar.
-- As séries ficam em bitview_diario com chaves próprias; em bitview_mapa, serie = 'ext:...' (a coleta do Bitview pula essas).

insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('st_total',   'ext:defillama-total', 0, false, 1, 3),
  ('st_usdt',    'ext:defillama-usdt',  0, false, 1, 3),
  ('st_usdc',    'ext:defillama-usdc',  0, false, 1, 3),
  ('st_brl',     'ext:defillama-brl',   0, false, 1, 3),
  ('usdt_brl',   'ext:binance-usdtbrl', 2, false, 1, 4),
  ('usdt_premio','ext:calculo-eb',      2, true,  1, 3),
  ('ssr',        'ext:calculo-eb',      2, false, 1, 3),
  ('ptax',       'ext:bcb-sgs-1',       9, false, 1, 4)
on conflict (chave) do update set serie = excluded.serie, nivel = excluded.nivel, zero_ok = excluded.zero_ok,
  escala = excluded.escala, casas = excluded.casas;

-- A coleta do Bitview passa a ignorar as séries de outras fontes
do $$
declare d text;
begin
  d := pg_get_functiondef('public.coletar_bitview(integer,text[],boolean)'::regprocedure);
  d := replace(d, 'where p_chaves is null or chave = any(p_chaves) order by chave loop',
                  'where serie not like ''ext:%'' and (p_chaves is null or chave = any(p_chaves)) order by chave loop');
  if position('ext:%' in d) = 0 then raise exception 'filtro ext não aplicado'; end if;
  execute d;
end $$;

create or replace function public.coletar_stablecoins()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; v_avisos text[] := '{}'; n_total int := 0; n_bin int := 0; n_ptax int := 0; v_ini bigint; v_res jsonb; k int;
begin
  perform set_config('statement_timeout', '0', true);
  -- DefiLlama: total em dólar e as de real (gráfico geral), USDT (id 1) e USDC (id 2)
  begin
    j := public._baixar_json('https://stablecoins.llama.fi/stablecoincharts/all');
    insert into public.bitview_diario (chave, dia, v)
    select x.chave, x.dia, x.v from (
      select 'st_total' chave, to_timestamp((e->>'date')::bigint)::date dia, round(((e->'totalCirculatingUSD'->>'peggedUSD')::numeric / 1e9), 3)::double precision v from jsonb_array_elements(j) e
      union all
      select 'st_brl', to_timestamp((e->>'date')::bigint)::date, round(((e->'totalCirculating'->>'peggedREAL')::numeric / 1e6), 3)::double precision from jsonb_array_elements(j) e
    ) x where x.v is not null and x.v > 0
    on conflict (chave, dia) do update set v = excluded.v;
    get diagnostics n_total = row_count;
  exception when others then v_avisos := v_avisos || ('defillama total: ' || sqlerrm); end;
  foreach k in array array[1, 2] loop
    begin
      j := public._baixar_json('https://stablecoins.llama.fi/stablecoincharts/all?stablecoin=' || k);
      insert into public.bitview_diario (chave, dia, v)
      select case when k = 1 then 'st_usdt' else 'st_usdc' end, to_timestamp((e->>'date')::bigint)::date,
             round(((e->'totalCirculatingUSD'->>'peggedUSD')::numeric / 1e9), 3)::double precision
      from jsonb_array_elements(j) e
      where (e->'totalCirculatingUSD'->>'peggedUSD') is not null and (e->'totalCirculatingUSD'->>'peggedUSD')::numeric > 0
      on conflict (chave, dia) do update set v = excluded.v;
    exception when others then v_avisos := v_avisos || ('defillama ' || k || ': ' || sqlerrm); end;
  end loop;

  -- Binance USDT/BRL, fechamento diário (UTC), desde 2020, em blocos de 1000 dias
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

  -- SSR: valor de mercado do bitcoin ÷ oferta de stablecoins em dólar
  insert into public.bitview_diario (chave, dia, v)
  select 'ssr', s.dia, round((pr.v * ofe.v / (s.v * 1e9))::numeric, 3)::double precision
  from public.bitview_diario s
  join public.bitview_diario pr on pr.chave = 'preco' and pr.dia = s.dia
  join public.bitview_diario ofe on ofe.chave = 'oferta' and ofe.dia = s.dia
  where s.chave = 'st_total' and s.v > 0
  on conflict (chave, dia) do update set v = excluded.v;

  v_res := jsonb_build_object('ok', true, 'fonte', 'stablecoins', 'defillama', n_total, 'binance', n_bin, 'ptax', n_ptax, 'avisos', to_jsonb(v_avisos));
  insert into public.coleta_log (ok, resultado) values (true, v_res);
  return v_res;
end $$;
revoke all on function public.coletar_stablecoins() from public, anon, authenticated;

select cron.unschedule('eb-coleta-stablecoins') where exists (select 1 from cron.job where jobname = 'eb-coleta-stablecoins');
select cron.schedule('eb-coleta-stablecoins', '10 5 * * *', 'select public.coletar_stablecoins()');
