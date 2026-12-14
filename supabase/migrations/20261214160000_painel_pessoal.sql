-- Painel pessoal do EB Pro (14/12/2026).
-- Cada membro Pro guarda a lista dos gráficos que quer ver na entrada da área de membros.
-- A tabela não tem política de leitura: só as funções abaixo (security definer) leem e gravam,
-- e só para o próprio usuário, e só se ele for Pro.
-- Item do painel: {"id": "<métrica do catálogo>", "cmp": "<métrica para comparar>" | null, "dias": 0 | 365 | 730 | 1461}

create table if not exists public.paineis_pro (
  usuario uuid primary key references auth.users(id) on delete cascade,
  itens jsonb not null default '[]'::jsonb,
  atualizado_em timestamptz not null default now(),
  constraint paineis_pro_itens_lista check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 24)
);
alter table public.paineis_pro enable row level security;
revoke all on public.paineis_pro from anon, authenticated;

create or replace function public.meu_painel()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '42501'; end if;
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return (select itens from public.paineis_pro where usuario = auth.uid());   -- null = ainda não montou (a página usa o painel padrão)
end $$;

create or replace function public.salvar_painel(p_itens jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_limpo jsonb;
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '42501'; end if;
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'painel_invalido' using errcode = '22023'; end if;
  if jsonb_array_length(p_itens) > 24 then raise exception 'painel_grande_demais' using errcode = '22023'; end if;
  -- guarda só os campos conhecidos, com tamanho limitado
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   left(i->>'id', 40),
           'cmp',  nullif(left(coalesce(i->>'cmp', ''), 40), ''),
           'dias', case when (i->>'dias') ~ '^\d{1,5}$' then (i->>'dias')::int else 1461 end)), '[]'::jsonb)
    into v_limpo
    from jsonb_array_elements(p_itens) i
   where jsonb_typeof(i) = 'object' and coalesce(i->>'id', '') ~ '^[a-z0-9-]{1,40}$';
  insert into public.paineis_pro (usuario, itens, atualizado_em) values (auth.uid(), v_limpo, now())
    on conflict (usuario) do update set itens = excluded.itens, atualizado_em = now();
  return v_limpo;
end $$;

revoke all on function public.meu_painel() from public, anon;
revoke all on function public.salvar_painel(jsonb) from public, anon;
grant execute on function public.meu_painel() to authenticated;
grant execute on function public.salvar_painel(jsonb) to authenticated;
