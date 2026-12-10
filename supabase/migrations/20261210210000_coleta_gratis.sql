-- EB Pro · coleta grátis (beta de custo zero)
-- Enquanto o nó próprio não existe, o próprio Supabase busca o dado uma vez por dia em fontes abertas:
--   Coin Metrics Community API (CC BY-NC 4.0, uso não comercial com atribuição): preço, MVRV,
--     capitalização de mercado, oferta, hashrate; e, se a API liberar, dificuldade, blocos e emissão.
--   BGeometrics, plano gratuito (bitcoin-data.com): custo dos holders de curto e de longo prazo.
-- Nada de servidor, segredo ou cartão: extensões http e pg_cron do plano grátis do Supabase.
-- O dado do nó próprio (fonte 'no-proprio') nunca é sobrescrito por esta coleta.
-- Quando o EB passar a cobrar, esta coleta precisa de licença (Coin Metrics e BGeometrics) ou sai de cena.

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

alter table public.rede_diario add column if not exists fonte text not null default 'no-proprio';

create table if not exists public.coleta_log (
  id         bigint generated always as identity primary key,
  rodado_em  timestamptz not null default now(),
  ok         boolean not null,
  resultado  jsonb
);
alter table public.coleta_log enable row level security;
revoke all on public.coleta_log from anon, authenticated;

-- Baixa um JSON (GET). Separada para os testes locais trocarem por dados fixos.
create or replace function public._baixar_json(p_url text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare r extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  select * into r from extensions.http((
    'GET', p_url,
    array[extensions.http_header('User-Agent', 'estrategia-bitcoin-beta/1.0'),
          extensions.http_header('Accept', 'application/json')],
    null, null)::extensions.http_request);
  if r.status <> 200 then
    raise exception 'http % em %', r.status, split_part(p_url, '?', 1);
  end if;
  return r.content::jsonb;
end $$;
revoke all on function public._baixar_json(text) from public, anon, authenticated;

-- Coin Metrics: junta as páginas de uma consulta diária de BTC. Devolve [{time, Métrica: "valor"}, ...].
create or replace function public._coinmetrics(p_metricas text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text := 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&frequency=1d'
                || '&start_time=2010-07-18&page_size=10000&metrics=' || p_metricas;
  j jsonb; v_out jsonb := '[]'::jsonb; n int := 0;
begin
  while v_url is not null and n < 5 loop
    j := public._baixar_json(v_url);
    v_out := v_out || coalesce(j->'data', '[]'::jsonb);
    v_url := j->>'next_page_url';
    n := n + 1;
  end loop;
  return v_out;
end $$;
revoke all on function public._coinmetrics(text) from public, anon, authenticated;

-- BGeometrics: [{d: "2026-12-01", unixTs: ..., <métrica>: valor}, ...] → {"2026-12-01": valor}
create or replace function public._bgeometrics(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb;
begin
  j := public._baixar_json('https://bitcoin-data.com/v1/' || p_endpoint);
  if jsonb_typeof(j) = 'object' then j := coalesce(j->'data', '[]'::jsonb); end if;
  return coalesce((
    select jsonb_object_agg(left(x->>'d', 10), v)
    from jsonb_array_elements(j) x
    cross join lateral (
      select e.value as v from jsonb_each(x) e
      where e.key not in ('d', 'unixTs', 'delayed', 'message') and jsonb_typeof(e.value) in ('number', 'string')
      limit 1) k
    where x ? 'd' and nullif(k.v #>> '{}', '') is not null), '{}'::jsonb);
end $$;
revoke all on function public._bgeometrics(text) from public, anon, authenticated;

-- Subsídio por bloco (BTC) na data, pelas datas dos halvings. Só usado se a Coin Metrics não der a emissão.
create or replace function public._subsidio_na_data(p_dia date)
returns numeric language sql immutable as $$
  select 50.0 / power(2, (p_dia >= date '2012-11-28')::int + (p_dia >= date '2016-07-09')::int
                        + (p_dia >= date '2020-05-11')::int + (p_dia >= date '2024-04-20')::int)
$$;

-- Grava o que veio das fontes. Separada da busca para poder ser testada com dados fixos.
create or replace function public._gravar_coleta_gratis(p_cm jsonb, p_extras jsonb, p_sth jsonb, p_lth jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r int; v_n int; v_ultimo date;
begin
  create temp table if not exists _cg (dia date primary key, preco numeric, cap numeric, mvrv_cm numeric,
    oferta numeric, hash numeric, dif numeric, blocos numeric, emissao numeric) on commit drop;
  truncate _cg;

  insert into _cg (dia, preco, cap, mvrv_cm, oferta, hash)
  select left(x->>'time', 10)::date, nullif(x->>'PriceUSD','')::numeric, nullif(x->>'CapMrktCurUSD','')::numeric,
         nullif(x->>'CapMVRVCur','')::numeric, nullif(x->>'SplyCur','')::numeric, nullif(x->>'HashRate','')::numeric
  from jsonb_array_elements(p_cm) x
  where x ? 'time' and left(x->>'time', 10)::date <= current_date
  on conflict (dia) do nothing;

  update _cg c set dif = nullif(e->>'DiffLast','')::numeric
  from jsonb_array_elements(coalesce(p_extras->'DiffLast', '[]'::jsonb)) e
  where left(e->>'time', 10)::date = c.dia;
  update _cg c set blocos = nullif(e->>'BlkCnt','')::numeric
  from jsonb_array_elements(coalesce(p_extras->'BlkCnt', '[]'::jsonb)) e
  where left(e->>'time', 10)::date = c.dia;
  update _cg c set emissao = nullif(e->>'IssTotNtv','')::numeric
  from jsonb_array_elements(coalesce(p_extras->'IssTotNtv', '[]'::jsonb)) e
  where left(e->>'time', 10)::date = c.dia;

  -- Valor e ciclo. Preço realizado = cap. de mercado / MVRV / oferta; o MVRV gravado é preço / preço realizado.
  with base as (
    select dia, round(preco, 2) as preco, oferta,
           round(cap / mvrv_cm, 2) as cap_real,
           round(cap / mvrv_cm / oferta, 2) as pr
    from _cg
    where preco > 0 and cap > 0 and mvrv_cm > 0 and oferta > 0 and oferta <= 21000000
  ), linhas as (
    select b.*, round(b.preco / b.pr, 4) as mvrv from base b where b.pr > 0
  )
  insert into public.richter_diario as r (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona, fonte,
                                          oferta_btc, cap_realizada, atualizado_em)
  select l.dia, l.preco, l.pr,
         nullif(p_sth->>to_char(l.dia, 'YYYY-MM-DD'), '')::numeric,
         nullif(p_lth->>to_char(l.dia, 'YYYY-MM-DD'), '')::numeric,
         l.mvrv,
         case when l.mvrv < 1 then 'acumulacao' when l.mvrv > 3 then 'euforia' else 'intermediaria' end,
         'coinmetrics-community', round(l.oferta, 8), l.cap_real, now()
  from linhas l
  on conflict (dia) do update set
    preco = excluded.preco, preco_realizado = excluded.preco_realizado,
    custo_curto = coalesce(excluded.custo_curto, r.custo_curto),
    custo_longo = coalesce(excluded.custo_longo, r.custo_longo),
    mvrv = excluded.mvrv, zona = excluded.zona, fonte = excluded.fonte,
    oferta_btc = excluded.oferta_btc, cap_realizada = excluded.cap_realizada, atualizado_em = now()
  where r.fonte <> 'no-proprio';
  get diagnostics v_r = row_count;

  -- Rede e mineração. Hashrate da Coin Metrics vem em TH/s; guarda em EH/s.
  insert into public.rede_diario as r (dia, blocos, hashrate_ehs, dificuldade, emissao_btc, preco, fonte, atualizado_em)
  select c.dia,
         case when c.blocos between 0 and 2000 then c.blocos::smallint end,
         round(c.hash / 1e6, 6),
         round(c.dif, 2),
         round(coalesce(c.emissao, coalesce(c.blocos, 144) * public._subsidio_na_data(c.dia)), 8),
         round(c.preco, 2), 'coinmetrics-community', now()
  from _cg c
  where c.hash > 0
  on conflict (dia) do update set
    blocos = excluded.blocos, hashrate_ehs = excluded.hashrate_ehs,
    dificuldade = coalesce(excluded.dificuldade, r.dificuldade), emissao_btc = excluded.emissao_btc,
    preco = excluded.preco, fonte = excluded.fonte, atualizado_em = now()
  where r.fonte <> 'no-proprio';
  get diagnostics v_n = row_count;

  select max(dia) into v_ultimo from public.richter_diario;
  return jsonb_build_object('richter', v_r, 'rede', v_n, 'ultimo_dia', v_ultimo,
                            'com_dificuldade', (select count(*) from _cg where dif is not null),
                            'com_sth', (select count(*) from jsonb_object_keys(coalesce(p_sth, '{}'::jsonb))));
end $$;
revoke all on function public._gravar_coleta_gratis(jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- A coleta do dia. Cada fonte extra que falhar vira aviso; só a Coin Metrics principal é obrigatória.
create or replace function public.coletar_gratis()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cm jsonb; v_extras jsonb := '{}'::jsonb; v_sth jsonb := '{}'::jsonb; v_lth jsonb := '{}'::jsonb;
  v_avisos text[] := '{}'; v_res jsonb; m text;
begin
  begin
    v_cm := public._coinmetrics('PriceUSD,CapMVRVCur,CapMrktCurUSD,SplyCur,HashRate');
  exception when others then
    insert into public.coleta_log (ok, resultado) values (false, jsonb_build_object('erro', 'coinmetrics: ' || sqlerrm));
    return jsonb_build_object('ok', false, 'erro', 'coinmetrics: ' || sqlerrm);
  end;

  -- Métricas que podem não estar no plano aberto: uma por vez, para uma recusa não derrubar as outras.
  foreach m in array array['DiffLast', 'BlkCnt', 'IssTotNtv'] loop
    begin
      v_extras := v_extras || jsonb_build_object(m, public._coinmetrics(m));
    exception when others then
      v_avisos := v_avisos || (m || ': ' || sqlerrm);
    end;
  end loop;

  begin v_sth := public._bgeometrics('sth-realized-price');
  exception when others then v_avisos := v_avisos || ('sth: ' || sqlerrm); end;
  begin v_lth := public._bgeometrics('lth-realized-price');
  exception when others then v_avisos := v_avisos || ('lth: ' || sqlerrm); end;

  v_res := public._gravar_coleta_gratis(v_cm, v_extras, v_sth, v_lth)
           || jsonb_build_object('ok', true, 'avisos', to_jsonb(v_avisos));
  insert into public.coleta_log (ok, resultado) values (true, v_res);
  delete from public.coleta_log where rodado_em < now() - interval '90 days';
  return v_res;
end $$;
revoke all on function public.coletar_gratis() from public, anon, authenticated;

-- Todo dia às 04:20 UTC (01:20 em Brasília), depois que a Coin Metrics fecha o dia anterior.
select cron.schedule('eb-coleta-gratis', '20 4 * * *', 'select public.coletar_gratis()');

-- As séries dizem de onde veio o último dado, para a página citar a fonte (a licença CC BY-NC pede atribuição).
create or replace function public.serie_indicadores(p_dias integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fonte', (select fonte from public.richter_diario order by dia desc limit 1),
    'faixas', jsonb_build_array('<1d','1d-1s','1s-1m','1m-3m','3m-6m','6m-1a','1a-2a','2a-3a','3a-5a','5a-7a','7a-10a','>10a'),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_array(dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, oferta_lucro,
               case when ondas is null then null else
                 (select jsonb_agg(coalesce((ondas->>f)::numeric, 0) order by i)
                  from unnest(array['<1d','1d-1s','1s-1m','1m-3m','3m-6m','6m-1a','1a-2a','2a-3a','3a-5a','5a-7a','7a-10a','>10a'])
                       with ordinality as t(f, i)) end, oferta_btc) order by dia)
      from public.richter_diario
      where p_dias is null or p_dias <= 0 or dia > current_date - least(p_dias, 10000)), '[]'::jsonb)
  );
end $$;

create or replace function public.serie_rede(p_dias integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fonte', (select fonte from public.rede_diario order by dia desc limit 1),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_array(dia, hashrate_ehs, dificuldade, blocos, emissao_btc, preco) order by dia)
      from public.rede_diario
      where p_dias is null or p_dias <= 0 or dia > current_date - least(p_dias, 10000)), '[]'::jsonb));
end $$;
