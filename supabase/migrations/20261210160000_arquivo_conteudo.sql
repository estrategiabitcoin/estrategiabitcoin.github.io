-- EB Pro · caminho do arquivo de um conteúdo, só para quem pode baixar (aberto ou Pro).
-- O site usa o caminho para pedir a URL assinada de 60 s ao Storage, que confere de novo (pode_ler_arquivo).
create or replace function public.arquivo_do_conteudo(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_path text;
begin
  select b.arquivo_path into v_path
  from public.conteudos c join public.conteudos_corpo b on b.conteudo_id = c.id
  where c.slug = p_slug and c.publicado and (c.nivel = 'aberto' or public.e_pro());
  if v_path is null then raise exception 'sem_acesso' using errcode = '42501'; end if;
  return jsonb_build_object('path', v_path);
end $$;
revoke execute on function public.arquivo_do_conteudo(text) from public, anon;
grant execute on function public.arquivo_do_conteudo(text) to authenticated;
