-- URPD (mapa de custo): a versão anterior aninhava max() dentro de jsonb_agg() e sempre falhava.
-- Primeiro soma por faixa, depois monta o JSON. Mesma permissão e mesmo formato de resposta. Aplicada em 29/12/2026.
create or replace function public.urpd()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fonte', 'Bitview (bitview.space), CC BY 4.0',
    'dia', (select max(dia) from public.bitview_urpd),
    'preco', (select max(fecha) from public.bitview_urpd where coorte = 'all'),
    'faixas', coalesce((
      select jsonb_agg(jsonb_build_array(f.faixa, f.sth, f.lth, f.todos) order by f.faixa)
      from (
        select faixa,
               round(coalesce(max(btc) filter (where coorte = 'sth'), 0)::numeric, 1) as sth,
               round(coalesce(max(btc) filter (where coorte = 'lth'), 0)::numeric, 1) as lth,
               round(coalesce(max(btc) filter (where coorte = 'all'), 0)::numeric, 1) as todos
        from public.bitview_urpd group by faixa
      ) f), '[]'::jsonb));
end $$;
