-- EB Inteligência (decisão do fundador em 14/12/2026): um produto só, R$ 10 mil por ano,
-- mesmo preço para todos, vendido por conversa. Sem o lote de R$ 199.
--
-- 1. Produto "eb-inteligencia" (R$ 10.000/ano, dá Pro), NÃO publicado: a venda é por conversa
--    e o acesso é liberado pelo fundador em /membros/admin/ até o pagamento ser automático.
-- 2. Pedidos de conversa vindos da página /pro/ (sem login), lidos só pelo admin.

insert into public.produtos (slug, tipo, titulo, subtitulo, da_pro, gratuito, preco_centavos, parcelas_max, prazo_acesso_dias, publicado, ordem)
values ('eb-inteligencia', 'plano', 'EB Inteligência', 'Plataforma, pesquisa e acesso ao analista · 1 ano', true, false, 1000000, 1, 365, false, 1)
on conflict (slug) do nothing;

create table if not exists public.pedidos_conversa (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (char_length(nome) between 2 and 120),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  telefone    text check (telefone is null or char_length(telefone) <= 40),
  empresa     text check (empresa is null or char_length(empresa) <= 160),
  perfil      text check (perfil is null or perfil in ('gestora','family_office','assessoria','empresa','pessoa_fisica','outro')),
  mensagem    text check (mensagem is null or char_length(mensagem) <= 1500),
  origem      text,
  utm_source  text,
  utm_medium  text,
  utm_campaign text,
  situacao    text not null default 'novo' check (situacao in ('novo','conversando','cliente','descartado')),
  created_at  timestamptz not null default now()
);
create index if not exists pedidos_conversa_data_idx on public.pedidos_conversa (created_at desc);
alter table public.pedidos_conversa enable row level security;   -- sem policy: só as funções abaixo

-- Página /pro/: qualquer visitante pede uma conversa. Limite simples contra repetição: 3 por e-mail por dia.
create or replace function public.pedir_conversa(p_nome text, p_email text, p_telefone text default null, p_empresa text default null,
  p_perfil text default null, p_mensagem text default null, p_origem text default null,
  p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(p_email)); n integer;
begin
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido' using errcode = '22023'; end if;
  if char_length(coalesce(trim(p_nome), '')) < 2 then raise exception 'nome_obrigatorio' using errcode = '22023'; end if;
  select count(*) into n from public.pedidos_conversa where email = v_email and created_at > now() - interval '1 day';
  if n >= 3 then return jsonb_build_object('ok', true); end if;
  insert into public.pedidos_conversa (nome, email, telefone, empresa, perfil, mensagem, origem, utm_source, utm_medium, utm_campaign)
  values (left(trim(p_nome), 120), v_email, left(nullif(trim(p_telefone), ''), 40), left(nullif(trim(p_empresa), ''), 160),
          case when p_perfil in ('gestora','family_office','assessoria','empresa','pessoa_fisica','outro') then p_perfil end,
          left(nullif(trim(p_mensagem), ''), 1500), left(p_origem, 60), left(p_utm_source, 120), left(p_utm_medium, 120), left(p_utm_campaign, 120));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_pedidos_conversa()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc)
                   from (select * from public.pedidos_conversa order by created_at desc limit 200) p), '[]'::jsonb);
end $$;

create or replace function public.admin_situacao_conversa(p_id uuid, p_situacao text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  update public.pedidos_conversa set situacao = p_situacao where id = p_id;
end $$;

revoke execute on function public.admin_pedidos_conversa(), public.admin_situacao_conversa(uuid, text) from public, anon;
grant execute on function public.admin_pedidos_conversa(), public.admin_situacao_conversa(uuid, text) to authenticated;
grant execute on function public.pedir_conversa(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
