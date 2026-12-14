-- Carta mensal do EB Pro (14/12/2026).
-- Um resumo do mês em linguagem de cliente final, que a assessoria ou gestora assinante imprime com a própria marca
-- em /membros/carta/. A carta é um conteúdo do tipo 'carta' (tabela conteudos + conteudos_corpo).
-- Rascunho (publicado = false) só o admin vê; o fundador publica pela própria página.

alter table public.conteudos drop constraint if exists conteudos_tipo_check;
alter table public.conteudos add constraint conteudos_tipo_check check (tipo in ('analise','serie','pdf','aula','carta'));

create or replace function public.cartas()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '42501'; end if;
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'titulo', c.titulo, 'resumo', c.resumo,
            'publicado_em', c.publicado_em, 'publicado', c.publicado, 'texto', b.texto) order by c.publicado_em desc)
     from public.conteudos c left join public.conteudos_corpo b on b.conteudo_id = c.id
    where c.tipo = 'carta' and (c.publicado or public.e_admin())), '[]'::jsonb);
end $$;
revoke all on function public.cartas() from public, anon;
grant execute on function public.cartas() to authenticated;

create or replace function public.admin_publicar_carta(p_slug text, p_publicar boolean default true)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  update public.conteudos set publicado = p_publicar, publicado_em = case when p_publicar then now() else publicado_em end
   where slug = p_slug and tipo = 'carta';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'carta_nao_encontrada' using errcode = 'P0002'; end if;
  return jsonb_build_object('slug', p_slug, 'publicado', p_publicar);
end $$;
revoke all on function public.admin_publicar_carta(text, boolean) from public, anon;
grant execute on function public.admin_publicar_carta(text, boolean) to authenticated;
