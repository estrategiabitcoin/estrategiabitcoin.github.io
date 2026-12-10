-- EB Pro: rede e mineração (hashrate, dificuldade, emissão) e oferta na série dos indicadores.
-- Tudo calculado pelo nó do EB a partir dos cabeçalhos dos blocos; preço de fechamento da Bitstamp.
create table if not exists public.rede_diario (
  dia           date primary key,
  altura        integer,
  blocos        smallint check (blocos between 0 and 2000),
  hashrate_ehs  numeric(16,6) check (hashrate_ehs >= 0),   -- EH/s estimado pelo trabalho dos blocos do dia
  dificuldade   numeric(26,2),
  emissao_btc   numeric(14,8),                             -- subsídio dos blocos do dia
  preco         numeric(14,2),                             -- fechamento do dia, US$
  atualizado_em timestamptz not null default now()
);
comment on table public.rede_diario is 'Rede e mineração por dia, do nó do EB. Só membro Pro lê, pela função serie_rede.';
alter table public.rede_diario enable row level security;
revoke all on public.rede_diario from anon, authenticated;

-- Entrada em lote (o 1º envio traz o histórico inteiro, em lotes de até 2000 dias). Só a função "ingerir".
create or replace function public.ingerir_rede(p_linhas jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l jsonb; n int := 0; v_dia date;
begin
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 2000 then
    raise exception 'dado_invalido: lote' using errcode = '22023'; end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    begin
      v_dia := (l->>'dia')::date;
      if v_dia < date '2009-01-03' or v_dia > current_date then raise exception 'dia'; end if;
      insert into public.rede_diario (dia, altura, blocos, hashrate_ehs, dificuldade, emissao_btc, preco, atualizado_em)
      values (v_dia, (l->>'altura')::integer, (l->>'blocos')::smallint, (l->>'hashrate_ehs')::numeric,
              (l->>'dificuldade')::numeric, (l->>'emissao_btc')::numeric, nullif(l->>'preco', '')::numeric, now())
      on conflict (dia) do update set altura = excluded.altura, blocos = excluded.blocos, hashrate_ehs = excluded.hashrate_ehs,
        dificuldade = excluded.dificuldade, emissao_btc = excluded.emissao_btc, preco = excluded.preco, atualizado_em = now();
    exception when others then
      raise exception 'dado_invalido: linha %', coalesce(l->>'dia', '?') using errcode = '22023';
    end;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'linhas', n);
end $$;
revoke all on function public.ingerir_rede(jsonb) from public, anon, authenticated;
grant execute on function public.ingerir_rede(jsonb) to service_role;

-- Série para os gráficos de mineração e de ciclo de preço. Só membro Pro.
create or replace function public.serie_rede(p_dias integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object('serie', coalesce((
    select jsonb_agg(jsonb_build_array(dia, hashrate_ehs, dificuldade, blocos, emissao_btc, preco) order by dia)
    from public.rede_diario
    where p_dias is null or p_dias <= 0 or dia > current_date - least(p_dias, 10000)), '[]'::jsonb));
end $$;
revoke all on function public.serie_rede(integer) from public, anon;
grant execute on function public.serie_rede(integer) to authenticated;

-- Série dos indicadores ganha a oferta (posição 8), para o MVRV Z-Score.
create or replace function public.serie_indicadores(p_dias integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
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
