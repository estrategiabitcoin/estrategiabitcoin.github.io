-- EB Pro fechado: só entra quem o fundador libera pelo e-mail (14/12/2026).
-- Pagamento automático (checkout + asaas-webhook) vem depois, como no ConstruExpert.
--
-- 1. Fecha o beta grátis: o botão "Ativar meu beta grátis" some (quem já entrou continua).
-- 2. Produto "pro-cortesia": acesso Pro dado à mão, sem preço e nunca publicado.
-- 3. Liberação por e-mail, mesmo de quem ainda não criou conta: fica pendente e vira
--    acesso no primeiro login.
-- 4. Funções só para admin: liberar, revogar e listar os membros.

update public.produtos set publicado = false where slug = 'pro-beta';

insert into public.produtos (slug, tipo, titulo, subtitulo, da_pro, gratuito, preco_centavos, prazo_acesso_dias, publicado, ordem)
values ('pro-cortesia', 'plano', 'EB Pro · acesso liberado pelo fundador', 'Teste fechado do EB Pro', true, true, 0, null, false, 90)
on conflict (slug) do nothing;

create table if not exists public.liberacoes (
  email         text primary key check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  expira_em     timestamptz,
  nota          text check (nota is null or char_length(nota) <= 200),
  liberado_por  uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
comment on table public.liberacoes is 'E-mails liberados pelo fundador que ainda não criaram conta. No primeiro login viram acesso (origem cortesia).';
alter table public.liberacoes enable row level security;   -- sem policy: só as funções abaixo leem e escrevem

-- Dá (ou renova) o acesso de cortesia a um usuário que já existe
create or replace function public._dar_cortesia(p_user uuid, p_expira timestamptz)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prod uuid;
begin
  select id into v_prod from public.produtos where slug = 'pro-cortesia';
  insert into public.acessos (user_id, produto_id, origem, status, expira_em)
  values (p_user, v_prod, 'cortesia', 'ativo', p_expira)
  on conflict (user_id, produto_id) do update
    set status = 'ativo', origem = 'cortesia', expira_em = excluded.expira_em,
        revogado_em = null, atualizado_em = now();
end $$;
revoke all on function public._dar_cortesia(uuid, timestamptz) from public, anon, authenticated;

-- Primeiro login de um e-mail liberado: a liberação pendente vira acesso
create or replace function public._aplicar_liberacao()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.liberacoes;
begin
  select * into l from public.liberacoes where email = lower(new.email);
  if found then
    perform public._dar_cortesia(new.id, l.expira_em);
    delete from public.liberacoes where email = l.email;
  end if;
  return new;
exception when others then
  return new;   -- nunca impede o cadastro
end $$;
drop trigger if exists ao_criar_perfil_liberar on public.profiles;
create trigger ao_criar_perfil_liberar after insert on public.profiles
  for each row execute function public._aplicar_liberacao();

-- Liberar: p_dias vazio = sem prazo
create or replace function public.admin_liberar_pro(p_email text, p_dias integer default null, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(p_email)); v_user uuid; v_exp timestamptz;
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido' using errcode = '22023'; end if;
  if p_dias is not null and (p_dias < 1 or p_dias > 3650) then raise exception 'prazo_invalido' using errcode = '22023'; end if;
  v_exp := case when p_dias is null then null else now() + make_interval(days => p_dias) end;
  select id into v_user from public.profiles where lower(email) = v_email;
  if v_user is not null then
    perform public._dar_cortesia(v_user, v_exp);
    return jsonb_build_object('email', v_email, 'situacao', 'liberado', 'expira_em', v_exp);
  end if;
  insert into public.liberacoes (email, expira_em, nota, liberado_por)
  values (v_email, v_exp, left(p_nota, 200), auth.uid())
  on conflict (email) do update set expira_em = excluded.expira_em, nota = excluded.nota,
                                     liberado_por = excluded.liberado_por, created_at = now();
  return jsonb_build_object('email', v_email, 'situacao', 'pendente', 'expira_em', v_exp);
end $$;

-- Revogar: tira o acesso de cortesia e a liberação pendente (acesso comprado não é tocado)
create or replace function public.admin_revogar_pro(p_email text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(p_email)); n integer := 0; m integer := 0;
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  update public.acessos a set status = 'revogado', revogado_em = now(), atualizado_em = now()
  from public.profiles p
  where p.id = a.user_id and lower(p.email) = v_email and a.origem in ('cortesia','gratis') and a.status = 'ativo'
    and p.id <> auth.uid();   -- o fundador não revoga o próprio acesso por engano
  get diagnostics n = row_count;
  delete from public.liberacoes where email = v_email;
  get diagnostics m = row_count;
  return jsonb_build_object('email', v_email, 'acessos_revogados', n, 'pendentes_apagados', m);
end $$;

-- Lista: quem tem acesso (de qualquer origem) e quem está liberado mas ainda não entrou
create or replace function public.admin_membros()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  return jsonb_build_object(
    'membros', coalesce((
      select jsonb_agg(jsonb_build_object('email', p.email, 'nome', p.nome, 'papel', p.papel, 'desde', p.created_at,
               'produto', pr.titulo, 'origem', a.origem, 'expira_em', a.expira_em)
             order by a.created_at desc)
      from public.acessos a join public.profiles p on p.id = a.user_id join public.produtos pr on pr.id = a.produto_id
      where pr.da_pro and a.status = 'ativo' and (a.expira_em is null or a.expira_em > now())), '[]'::jsonb),
    'pendentes', coalesce((
      select jsonb_agg(jsonb_build_object('email', l.email, 'expira_em', l.expira_em, 'nota', l.nota, 'desde', l.created_at)
             order by l.created_at desc) from public.liberacoes l), '[]'::jsonb),
    'lista_espera', (select count(*) from public.lista_espera)
  );
end $$;

revoke execute on function public.admin_liberar_pro(text, integer, text), public.admin_revogar_pro(text), public.admin_membros()
  from public, anon;
grant execute on function public.admin_liberar_pro(text, integer, text), public.admin_revogar_pro(text), public.admin_membros()
  to authenticated;
revoke all on function public._aplicar_liberacao() from public, anon, authenticated;
