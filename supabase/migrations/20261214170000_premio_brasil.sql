-- Prêmio Brasil no EB Pro (14/12/2026).
-- O histórico diário desde 2020 é do EB Pro: sai do arquivo público do site e fica só aqui.
-- O site público mantém só os últimos 45 dias (prévia grátis) em ferramentas/painel_brasil.json;
-- esta coleta lê esses dias duas vezes por dia e guarda (o histórico cresce aqui, dia a dia).
-- A carga inicial (2020 até 13/12/2026) foi feita uma vez, a partir do arquivo que existia antes da mudança.

create table if not exists public.premio_brasil (
  dia date primary key,
  mb_brl numeric,          -- fechamento do BTC no Mercado Bitcoin, em R$
  global_usd numeric,      -- fechamento na Coinbase, em US$
  ptax numeric,            -- PTAX do dia (ou a última publicada)
  premio_pct numeric,      -- (mb_brl ÷ (global_usd × ptax) − 1) × 100
  atualizado_em timestamptz not null default now()
);
alter table public.premio_brasil enable row level security;
revoke all on public.premio_brasil from anon, authenticated;

create or replace function public.serie_premio()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '42501'; end if;
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object('cols', jsonb_build_array('d', 'mb_brl', 'global_usd', 'ptax', 'premio_pct'),
    'linhas', coalesce((select jsonb_agg(jsonb_build_array(to_char(dia, 'YYYY-MM-DD'), mb_brl, global_usd, ptax, premio_pct) order by dia) from public.premio_brasil), '[]'::jsonb));
end $$;
revoke all on function public.serie_premio() from public, anon;
grant execute on function public.serie_premio() to authenticated;

create or replace function public.coletar_premio()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; n int := 0;
begin
  begin
    j := public._baixar_json('https://estrategiabitcoin.github.io/ferramentas/painel_brasil.json?t=' || extract(epoch from now())::bigint);
  exception when others then
    insert into public.coleta_log (ok, resultado) values (false, jsonb_build_object('premio', sqlerrm));
    return jsonb_build_object('ok', false, 'erro', sqlerrm);
  end;
  insert into public.premio_brasil (dia, mb_brl, global_usd, ptax, premio_pct, atualizado_em)
  select (l->>0)::date, (l->>1)::numeric, (l->>2)::numeric, (l->>3)::numeric, (l->>4)::numeric, now()
    from jsonb_array_elements(j->'premio'->'linhas') l
   where (l->>0) ~ '^\d{4}-\d{2}-\d{2}$'
  on conflict (dia) do update set mb_brl = excluded.mb_brl, global_usd = excluded.global_usd, ptax = excluded.ptax,
                                   premio_pct = excluded.premio_pct, atualizado_em = now();
  get diagnostics n = row_count;
  insert into public.coleta_log (ok, resultado) values (true, jsonb_build_object('premio_dias', n));
  return jsonb_build_object('ok', true, 'dias', n);
end $$;
revoke all on function public.coletar_premio() from public, anon, authenticated;

select cron.schedule('eb-coleta-premio', '35 11,23 * * *', 'select public.coletar_premio()');
