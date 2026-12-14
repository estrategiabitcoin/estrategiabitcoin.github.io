-- Contas grátis da plataforma (cadastro em /cadastro/, origem "conta-gratis:<perfil>[:sem-novidades]" na lista_espera).
-- Só o admin lê, para importar no Substack como cortesia (os textos pagos da newsletter são um benefício da conta grátis).
create or replace function public.admin_contas_gratis()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'email', l.email,
      'nome', l.nome,
      'perfil', split_part(l.origem, ':', 2),
      'novidades', l.origem not like '%:sem-novidades',
      'criado_em', l.created_at,
      'utm', nullif(concat_ws(' / ', l.utm_source, l.utm_medium, l.utm_campaign), '')
    ) order by l.created_at desc)
    from public.lista_espera l
    where l.origem like 'conta-gratis%'
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_contas_gratis() from public, anon;
grant execute on function public.admin_contas_gratis() to authenticated;
