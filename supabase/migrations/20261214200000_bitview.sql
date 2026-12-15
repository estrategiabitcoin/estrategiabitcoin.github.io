-- Fonte on-chain do EB: Bitview (bitview.space), instância grátis do Bitcoin Research Kit.
-- Dado e gráficos em CC BY 4.0, uso comercial liberado com crédito "Bitview (bitview.space)" (bitview.space/terms).
-- Substitui a Coin Metrics Community (CC BY-NC) e a BGeometrics (uso pessoal) no richter_diario e no rede_diario,
-- e guarda as séries novas do lote 1 (SOPR, CDD, liveliness, oferta de curto e longo prazo, pools, bandas, URPD).
-- Índice day1 do Bitview: 0 = 2009-01-01.

create table if not exists public.bitview_mapa (
  chave    text primary key,
  serie    text not null,
  nivel    smallint not null,          -- 0 aberto, 2 conta grátis, 3 EB Pro, 9 uso interno (não sai no RPC)
  zero_ok  boolean not null default false,
  escala   double precision not null default 1,
  casas    smallint not null default 4
);
alter table public.bitview_mapa enable row level security;
revoke all on public.bitview_mapa from anon, authenticated;

create table if not exists public.bitview_diario (
  chave text not null,
  dia   date not null,
  v     double precision not null,
  primary key (chave, dia)
);
alter table public.bitview_diario enable row level security;
revoke all on public.bitview_diario from anon, authenticated;

create table if not exists public.bitview_urpd (
  coorte text not null,            -- all, sth, lth
  faixa  integer not null,         -- início da faixa de preço em US$ (faixas de US$ 2.000)
  btc    double precision not null,
  dia    date not null,
  fecha  double precision,
  primary key (coorte, faixa)
);
alter table public.bitview_urpd enable row level security;
revoke all on public.bitview_urpd from anon, authenticated;

insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('preco',       'price_close',                      0, false, 1,     2),
  ('realizado',   'realized_price',                   0, false, 1,     2),
  ('mvrv',        'mvrv',                             0, false, 1,     4),
  ('nupl',        'nupl',                             0, true,  1,     4),
  ('sopr',        'sopr_24h',                         0, false, 1,     4),
  ('puell',       'puell_multiple',                   0, false, 1,     4),
  ('hashrate',    'hashrate',                         0, false, 1e-18, 3),
  ('dificuldade', 'difficulty',                       0, false, 1e-12, 4),
  ('enderecos',   'funded_address_count',             0, false, 1,     0),
  ('novos',       'new_address_count_sum_24h',        0, true,  1,     0),
  ('tx',          'tx_count_sum_24h',                 0, true,  1,     0),
  ('pool_foundry','pool_foundryusa_block_share_1m',   0, true,  1,     2),
  ('pool_antpool','pool_antpool_block_share_1m',      0, true,  1,     2),
  ('pool_f2pool', 'pool_f2pool_block_share_1m',       0, true,  1,     2),
  ('pool_viabtc', 'pool_viabtc_block_share_1m',       0, true,  1,     2),
  ('pool_spider', 'pool_spiderpool_block_share_1m',   0, true,  1,     2),
  ('pool_mara',   'pool_marapool_block_share_1m',     0, true,  1,     2),
  ('pool_luxor',  'pool_luxor_block_share_1m',        0, true,  1,     2),
  ('pool_secpool','pool_secpool_block_share_1m',      0, true,  1,     2),
  ('pool_ocean',  'pool_ocean_block_share_1m',        0, true,  1,     2),
  ('pool_braiins','pool_braiinspool_block_share_1m',  0, true,  1,     2),
  ('sth_sopr',    'sth_sopr_24h',                     2, false, 1,     4),
  ('lth_sopr',    'lth_sopr_24h',                     2, false, 1,     4),
  ('cdd',         'coindays_destroyed_sum_24h',       2, true,  1e-6,  4),
  ('lth_cdd',     'lth_coindays_destroyed_sum_24h',   2, true,  1e-6,  4),
  ('vida',        'liveliness',                       2, false, 1,     5),
  ('lth_oferta',  'lth_supply',                       2, false, 1e-6,  4),
  ('sth_oferta',  'sth_supply',                       2, false, 1e-6,  4),
  ('sth_rp',      'sth_realized_price',               3, false, 1,     2),
  ('lth_rp',      'lth_realized_price',               3, false, 1,     2),
  ('lucro',       'supply_in_profit_share',           3, true,  1,     3),
  ('sth_lucro',   'sth_supply_in_profit_share',       3, true,  1,     3),
  ('lth_lucro',   'lth_supply_in_profit_share',       3, true,  1,     3),
  ('mvrv_z',      'mvrv_z',                           3, true,  1,     4),
  ('rp_p5',       'realized_price_rarity_p5',         3, false, 1,     2),
  ('rp_p50',      'realized_price_rarity_median',     3, false, 1,     2),
  ('rp_p95',      'realized_price_rarity_p95',        3, false, 1,     2),
  ('tmm',         'true_market_mean',                 3, false, 1,     2),
  ('cvdd',        'cvdd',                             3, false, 1,     2),
  ('oferta',      'circulating_supply',               9, false, 1,     8),
  ('cap_real',    'realized_cap',                     9, false, 1,     2),
  ('blocos',      'block_count_sum_24h',              9, true,  1,     0),
  ('emissao',     'subsidy_sum_24h',                  9, true,  1,     8)
on conflict (chave) do update set serie = excluded.serie, nivel = excluded.nivel, zero_ok = excluded.zero_ok,
  escala = excluded.escala, casas = excluded.casas;

-- Uma série do Bitview no índice diário, a partir de p_inicio (negativo = últimos dias; 0 = todo o histórico)
create or replace function public._bitview(p_serie text, p_inicio integer)
returns table (dia date, v double precision)
language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb;
begin
  j := public._baixar_json('https://bitview.space/api/series/' || p_serie || '/day1?start=' || p_inicio);
  return query
    select (date '2009-01-01' + ((j->>'start')::int + (t.o - 1)::int))::date, (t.x #>> '{}')::double precision
    from jsonb_array_elements(j->'data') with ordinality as t(x, o)
    where jsonb_typeof(t.x) = 'number';
end $$;
revoke all on function public._bitview(text, integer) from public, anon, authenticated;

-- Ondas HODL: as 24 faixas de idade do Bitview somadas nas 12 faixas do EB
create or replace function public._bitview_ondas(p_inicio integer)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare b record; n int;
begin
  create temp table if not exists _ondas (dia date, faixa text, v double precision) on commit drop;
  truncate _ondas;
  for b in select * from (values
    ('under_1h','<1d'),('1h_to_1d','<1d'),('1d_to_1w','1d-1s'),('1w_to_1m','1s-1m'),('1m_to_2m','1m-3m'),('2m_to_3m','1m-3m'),
    ('3m_to_4m','3m-6m'),('4m_to_5m','3m-6m'),('5m_to_6m','3m-6m'),('6m_to_9m','6m-1a'),('9m_to_1y','6m-1a'),
    ('1y_to_18m','1a-2a'),('18m_to_2y','1a-2a'),('2y_to_3y','2a-3a'),('3y_to_4y','3a-5a'),('4y_to_5y','3a-5a'),
    ('5y_to_6y','5a-7a'),('6y_to_7y','5a-7a'),('7y_to_8y','7a-10a'),('8y_to_10y','7a-10a'),
    ('10y_to_12y','>10a'),('12y_to_15y','>10a'),('over_15y','>10a')) as t(banda, faixa)
  loop
    insert into _ondas select x.dia, b.faixa, x.v from public._bitview('age_' || b.banda || '_supply_share', p_inicio) x
    where x.dia >= date '2010-07-18';
  end loop;
  update public.richter_diario r set ondas = o.j
  from (select dia, jsonb_object_agg(faixa, round(s::numeric, 3)) j
        from (select dia, faixa, sum(v) s from _ondas group by dia, faixa) z group by dia) o
  where r.dia = o.dia and r.fonte <> 'no-proprio';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public._bitview_ondas(integer) from public, anon, authenticated;

-- URPD: quanto bitcoin foi comprado em cada faixa de US$ 2.000, para todos, curto e longo prazo
create or replace function public._bitview_urpd()
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; j jsonb; n int := 0;
begin
  foreach c in array array['all','sth','lth'] loop
    j := public._baixar_json('https://bitview.space/api/urpd/' || c);
    delete from public.bitview_urpd where coorte = c;
    insert into public.bitview_urpd (coorte, faixa, btc, dia, fecha)
    select c, least(floor(p.x::double precision / 2000)::int * 2000, 250000), sum(s.x::double precision),
           (j->>'date')::date, (j->>'close')::double precision
    from jsonb_array_elements_text(j->'buckets'->'price') with ordinality as p(x, i)
    join jsonb_array_elements_text(j->'buckets'->'supply') with ordinality as s(x, i) using (i)
    where p.x::double precision > 0
    group by 1, 2, 4, 5;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public._bitview_urpd() from public, anon, authenticated;

-- Coleta: p_dias = últimos dias (0 = todo o histórico); p_chaves = só algumas séries (carga inicial em partes)
create or replace function public.coletar_bitview(p_dias integer default 20, p_chaves text[] default null, p_extras boolean default true)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m record; v_ini int := case when coalesce(p_dias, 0) <= 0 then 0 else -p_dias end;
        v_ok int := 0; v_avisos text[] := '{}'; v_r int := 0; v_n int := 0; v_o int := 0; v_u int := 0; v_res jsonb;
        v_desde date := case when coalesce(p_dias, 0) <= 0 then date '2009-01-03' else current_date - p_dias - 1 end;
begin
  perform set_config('statement_timeout', '0', true);
  for m in select * from public.bitview_mapa where p_chaves is null or chave = any(p_chaves) order by chave loop
    begin
      insert into public.bitview_diario (chave, dia, v)
      select m.chave, x.dia, round((x.v * m.escala)::numeric, m.casas)::double precision
      from public._bitview(m.serie, v_ini) x
      where x.dia >= date '2009-01-03' and x.dia <= current_date and (m.zero_ok or x.v <> 0)
      on conflict (chave, dia) do update set v = excluded.v;
      v_ok := v_ok + 1;
    exception when others then
      v_avisos := v_avisos || (m.chave || ': ' || sqlerrm);
    end;
  end loop;

  if p_extras then
    -- Níveis da Escala, preço realizado, MVRV e oferta em lucro passam a vir do Bitview
    with p as (
      select dia,
        max(v) filter (where chave = 'preco') preco, max(v) filter (where chave = 'realizado') pr,
        max(v) filter (where chave = 'sth_rp') sth, max(v) filter (where chave = 'lth_rp') lth,
        max(v) filter (where chave = 'mvrv') mvrv, max(v) filter (where chave = 'lucro') lucro,
        max(v) filter (where chave = 'oferta') oferta, max(v) filter (where chave = 'cap_real') cap
      from public.bitview_diario
      where dia >= greatest(v_desde, date '2010-07-18')
        and chave in ('preco','realizado','sth_rp','lth_rp','mvrv','lucro','oferta','cap_real')
      group by dia
    )
    insert into public.richter_diario as r (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona, fonte,
                                            oferta_btc, cap_realizada, oferta_lucro, atualizado_em)
    select dia, round(preco::numeric, 2), round(pr::numeric, 2), round(sth::numeric, 2), round(lth::numeric, 2),
           round(mvrv::numeric, 4),
           case when mvrv < 1 then 'acumulacao' when mvrv > 3 then 'euforia' else 'intermediaria' end,
           'bitview', round(oferta::numeric, 8), round(cap::numeric, 2), round(lucro::numeric, 3), now()
    from p where preco > 0 and pr > 0 and mvrv > 0
    on conflict (dia) do update set
      preco = excluded.preco, preco_realizado = excluded.preco_realizado,
      custo_curto = coalesce(excluded.custo_curto, r.custo_curto), custo_longo = coalesce(excluded.custo_longo, r.custo_longo),
      mvrv = excluded.mvrv, zona = excluded.zona, fonte = 'bitview',
      oferta_btc = coalesce(excluded.oferta_btc, r.oferta_btc), cap_realizada = coalesce(excluded.cap_realizada, r.cap_realizada),
      oferta_lucro = coalesce(excluded.oferta_lucro, r.oferta_lucro), atualizado_em = now()
    where r.fonte <> 'no-proprio';
    get diagnostics v_r = row_count;

    -- Rede: hashrate (EH/s), dificuldade, blocos e emissão do Bitview
    with p as (
      select dia,
        max(v) filter (where chave = 'hashrate') hash, max(v) filter (where chave = 'dificuldade') dif,
        max(v) filter (where chave = 'blocos') blocos, max(v) filter (where chave = 'emissao') emissao,
        max(v) filter (where chave = 'preco') preco
      from public.bitview_diario
      where dia >= greatest(v_desde, date '2010-07-18') and chave in ('hashrate','dificuldade','blocos','emissao','preco')
      group by dia
    )
    insert into public.rede_diario as r (dia, blocos, hashrate_ehs, dificuldade, emissao_btc, preco, fonte, atualizado_em)
    select dia, case when blocos between 0 and 2000 then blocos::smallint end, round(hash::numeric, 6),
           round((dif * 1e12)::numeric, 2), round(emissao::numeric, 8), round(preco::numeric, 2), 'bitview', now()
    from p where hash > 0
    on conflict (dia) do update set
      blocos = coalesce(excluded.blocos, r.blocos), hashrate_ehs = excluded.hashrate_ehs,
      dificuldade = coalesce(excluded.dificuldade, r.dificuldade), emissao_btc = coalesce(excluded.emissao_btc, r.emissao_btc),
      preco = coalesce(excluded.preco, r.preco), fonte = 'bitview', atualizado_em = now()
    where r.fonte <> 'no-proprio';
    get diagnostics v_n = row_count;

    begin v_o := public._bitview_ondas(v_ini);
    exception when others then v_avisos := v_avisos || ('ondas: ' || sqlerrm); end;
    begin v_u := public._bitview_urpd();
    exception when others then v_avisos := v_avisos || ('urpd: ' || sqlerrm); end;
  end if;

  v_res := jsonb_build_object('ok', true, 'fonte', 'bitview', 'series', v_ok, 'richter', v_r, 'rede', v_n,
                              'ondas', v_o, 'urpd', v_u, 'avisos', to_jsonb(v_avisos));
  insert into public.coleta_log (ok, resultado) values (true, v_res);
  return v_res;
end $$;
revoke all on function public.coletar_bitview(integer, text[], boolean) from public, anon, authenticated;

-- A coleta antiga (Coin Metrics e BGeometrics) não sobrescreve mais o que veio do Bitview
do $$
declare d text;
begin
  d := pg_get_functiondef('public._gravar_coleta_gratis(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
  d := replace(d, $x$where r.fonte <> 'no-proprio';
  get diagnostics v_r$x$, $x$where r.fonte not in ('no-proprio', 'bitview');
  get diagnostics v_r$x$);
  d := replace(d, $x$where r.fonte <> 'no-proprio';
  get diagnostics v_n$x$, $x$where r.fonte not in ('no-proprio', 'bitview');
  get diagnostics v_n$x$);
  if position($x$'bitview'$x$ in d) = 0 then raise exception 'troca do filtro não aplicada'; end if;
  execute d;
end $$;

-- Séries do Bitview para a plataforma.
-- Aberto e conta grátis (níveis 0 e 2): semanal (domingos) no histórico e diário nos últimos 400 dias.
-- EB Pro (nível 3 junto): diário nos últimos 4 anos e semanal antes disso.
create or replace function public.serie_bitview()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_pro boolean := public.e_pro(); v_max int; v_diario int; v_ch text[];
begin
  v_max := case when v_pro then 3 else 2 end;
  v_diario := case when v_pro then 1461 else 400 end;
  select array_agg(chave order by chave) into v_ch from public.bitview_mapa where nivel <= v_max;
  return jsonb_build_object(
    'fonte', 'Bitview (bitview.space), CC BY 4.0',
    'pro', v_pro,
    'chaves', to_jsonb(v_ch),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_array(dia) || vals order by dia) from (
        select d.dia, (select jsonb_agg(b.v order by k.o)
                       from unnest(v_ch) with ordinality k(chave, o)
                       left join public.bitview_diario b on b.chave = k.chave and b.dia = d.dia) vals
        from (select distinct dia from public.bitview_diario
              where dia >= date '2010-07-18'
                and (dia > current_date - v_diario or extract(isodow from dia) = 7)) d
      ) z), '[]'::jsonb)
  );
end $$;
revoke all on function public.serie_bitview() from public;
grant execute on function public.serie_bitview() to anon, authenticated;

-- URPD (mapa de custo): só EB Pro
create or replace function public.urpd()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fonte', 'Bitview (bitview.space), CC BY 4.0',
    'dia', (select max(dia) from public.bitview_urpd),
    'preco', (select max(fecha) from public.bitview_urpd where coorte = 'all'),
    'faixas', coalesce((
      select jsonb_agg(jsonb_build_array(faixa,
               round(coalesce(max(btc) filter (where coorte = 'sth'), 0)::numeric, 1),
               round(coalesce(max(btc) filter (where coorte = 'lth'), 0)::numeric, 1),
               round(coalesce(max(btc) filter (where coorte = 'all'), 0)::numeric, 1)) order by faixa)
      from public.bitview_urpd group by faixa), '[]'::jsonb));
end $$;
revoke all on function public.urpd() from public, anon;
grant execute on function public.urpd() to authenticated;

select cron.unschedule('eb-coleta-bitview') where exists (select 1 from cron.job where jobname = 'eb-coleta-bitview');
select cron.schedule('eb-coleta-bitview', '50 4 * * *', 'select public.coletar_bitview(20)');
