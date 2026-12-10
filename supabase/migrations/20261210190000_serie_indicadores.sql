-- EB Pro: série histórica dos indicadores do nó para a página /membros/indicadores/ (estilo Glassnode).
-- Só membro Pro; sem download do dado bruto (a página desenha, não exporta).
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
                       with ordinality as t(f, i)) end) order by dia)
      from public.richter_diario
      where p_dias is null or p_dias <= 0 or dia > current_date - least(p_dias, 10000)), '[]'::jsonb)
  );
end $$;
revoke all on function public.serie_indicadores(integer) from public, anon;
grant execute on function public.serie_indicadores(integer) to authenticated;
