-- Textos do Substack no site (/textos/): os gratuitos abertos, os pagos só para quem tem plano, e o ebook.
-- O corpo NUNCA vai para o repositório (que é público): entra pelo /membros/admin/, com o .zip exportado do Substack.
-- As tabelas não têm permissão nenhuma para o site; tudo passa pelas funções abaixo.
create table if not exists public.textos (
  slug         text primary key check (slug ~ '^[a-z0-9-]+$' and char_length(slug) <= 200),
  titulo       text not null check (char_length(titulo) between 1 and 300),
  subtitulo    text check (char_length(subtitulo) <= 600),
  nivel        text not null default 'pago' check (nivel in ('aberto','pago')),
  publicado_em timestamptz not null,
  palavras     integer not null default 0 check (palavras >= 0),
  publicado    boolean not null default false,
  atualizado_em timestamptz not null default now()
);
create index if not exists textos_data_idx on public.textos (publicado_em desc);
create table if not exists public.textos_corpo (
  slug text primary key references public.textos(slug) on delete cascade,
  html text not null
);
comment on table public.textos is 'Textos do Substack. Título e subtítulo dos publicados são públicos; o corpo fica em textos_corpo.';
alter table public.textos       enable row level security;
alter table public.textos_corpo enable row level security;
revoke all on public.textos, public.textos_corpo from public, anon, authenticated;

-- A regra de quem lê os textos pagos mora só aqui.
create or replace function public._le_textos_pagos(p_user uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_user is not null and (public._pro_ate(p_user) is not null or public._essencial_ate(p_user) is not null
    or exists (select 1 from public.profiles where id = p_user and papel = 'admin'));
$$;

create or replace function public.textos_lista()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('le_pagos', public._le_textos_pagos(auth.uid()), 'textos', coalesce((
    select jsonb_agg(jsonb_build_object('slug', slug, 'titulo', titulo, 'subtitulo', subtitulo, 'nivel', nivel,
             'publicado_em', publicado_em, 'palavras', palavras) order by publicado_em desc, slug)
    from public.textos where publicado), '[]'::jsonb));
$$;

create or replace function public.texto_ler(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.textos; v_libera boolean; v_html text;
begin
  select * into t from public.textos where slug = p_slug and publicado;
  if not found then return jsonb_build_object('erro', 'nao_encontrado'); end if;
  v_libera := t.nivel = 'aberto' or public._le_textos_pagos(auth.uid());
  if v_libera then select html into v_html from public.textos_corpo where slug = p_slug; end if;
  return jsonb_build_object('slug', t.slug, 'titulo', t.titulo, 'subtitulo', t.subtitulo, 'nivel', t.nivel,
    'publicado_em', t.publicado_em, 'palavras', t.palavras, 'liberado', v_libera, 'logado', auth.uid() is not null, 'html', v_html);
end $$;

-- Ebook: os textos pagos, do mais antigo ao mais novo (p_ano vazio = todos os anos). Só para quem lê os pagos.
create or replace function public.textos_ebook(p_ano integer default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public._le_textos_pagos(auth.uid()) then raise exception 'sem_acesso' using errcode = '42501'; end if;
  return jsonb_build_object('email', (select email from public.profiles where id = auth.uid()), 'textos', coalesce((
    select jsonb_agg(jsonb_build_object('slug', t.slug, 'titulo', t.titulo, 'subtitulo', t.subtitulo,
             'publicado_em', t.publicado_em, 'html', c.html) order by t.publicado_em, t.slug)
    from public.textos t join public.textos_corpo c on c.slug = t.slug
    where t.publicado and t.nivel = 'pago'
      and (p_ano is null or extract(year from t.publicado_em at time zone 'America/Sao_Paulo') = p_ano)), '[]'::jsonb));
end $$;

-- Admin: importa em lotes. Texto novo entra como rascunho; reimportar atualiza e não muda o que já está publicado.
create or replace function public.admin_importar_textos(p_textos jsonb)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare x jsonb; n integer := 0;
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  if jsonb_typeof(p_textos) is distinct from 'array' or jsonb_array_length(p_textos) > 50 then
    raise exception 'lote_invalido' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(p_textos) loop
    if coalesce(x->>'html', '') = '' then raise exception 'texto_vazio' using errcode = '22023'; end if;
    insert into public.textos as t (slug, titulo, subtitulo, nivel, publicado_em, palavras)
    values (x->>'slug', x->>'titulo', nullif(x->>'subtitulo', ''),
            case when x->>'nivel' = 'aberto' then 'aberto' else 'pago' end,   -- na dúvida, pago
            (x->>'publicado_em')::timestamptz, coalesce((x->>'palavras')::integer, 0))
    on conflict (slug) do update set titulo = excluded.titulo, subtitulo = excluded.subtitulo, nivel = excluded.nivel,
      publicado_em = excluded.publicado_em, palavras = excluded.palavras, atualizado_em = now();
    insert into public.textos_corpo (slug, html) values (x->>'slug', x->>'html')
    on conflict (slug) do update set html = excluded.html;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.admin_textos()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t) order by t.publicado_em desc, t.slug) from public.textos t), '[]'::jsonb);
end $$;

create or replace function public.admin_publicar_textos(p_slugs text[], p_publicar boolean)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  update public.textos set publicado = coalesce(p_publicar, false), atualizado_em = now() where slug = any(p_slugs);
  get diagnostics n = row_count; return n;
end $$;

revoke all on function public._le_textos_pagos(uuid), public.textos_lista(), public.texto_ler(text), public.textos_ebook(integer),
  public.admin_importar_textos(jsonb), public.admin_textos(), public.admin_publicar_textos(text[], boolean) from public, anon, authenticated;
grant execute on function public.textos_lista(), public.texto_ler(text) to anon, authenticated;
grant execute on function public.textos_ebook(integer), public.admin_importar_textos(jsonb), public.admin_textos(),
  public.admin_publicar_textos(text[], boolean) to authenticated;
