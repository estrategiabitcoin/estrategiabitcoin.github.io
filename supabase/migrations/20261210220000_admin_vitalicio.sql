-- Admin do EB é Pro vitalício: não depende de plano, prazo nem beta.
create or replace function public._pro_ate(p_user uuid)
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when exists (select 1 from public.profiles where id = p_user and papel = 'admin') then 'infinity'::timestamptz
    else (select case when bool_or(a.expira_em is null) then 'infinity'::timestamptz else max(a.expira_em) end
          from public.acessos a join public.produtos p on p.id = a.produto_id
          where a.user_id = p_user and p.da_pro and a.status = 'ativo' and (a.expira_em is null or a.expira_em > now()))
  end;
$$;
