-- EB Pro: dado próprio (nó Bitcoin do EB) e beta grátis.
-- 1. richter_diario ganha os indicadores que o nó calcula (oferta, cap. realizada, oferta em lucro, ondas HODL).
-- 2. ingerir_richter: única porta de entrada do dado diário; só a função "ingerir" (service_role) chama.
-- 3. Beta grátis: produto "pro-beta" (dá Pro, sem preço, vagas limitadas) e entrar_beta() para quem está logado.
-- Nada aqui toca o projeto do CE.

-- =====================================================================
-- 1. Indicadores do nó próprio
-- =====================================================================
alter table public.richter_diario
  add column if not exists altura        integer,
  add column if not exists oferta_btc    numeric(16,8),
  add column if not exists cap_realizada numeric(20,2),
  add column if not exists oferta_lucro  numeric(5,2),
  add column if not exists ondas         jsonb;
alter table public.richter_diario alter column fonte set default 'no-proprio';
comment on table public.richter_diario is
  'Painel Richter, um dia por linha. Dado calculado pelo nó do EB (fonte no-proprio). Só membro Pro lê (RLS); sem download do dado bruto.';
comment on column public.richter_diario.ondas is 'Ondas HODL: % da oferta por idade da última movimentação (<1d ... >10a).';

create or replace function public.ingerir_richter(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_dia date;
  v_preco numeric; v_pr numeric; v_mvrv numeric; v_zona text; v_oferta numeric; v_lucro numeric;
  v_anterior text;
begin
  begin
    v_dia    := (p->>'dia')::date;
    v_preco  := (p->>'preco')::numeric;
    v_pr     := (p->>'preco_realizado')::numeric;
    v_mvrv   := (p->>'mvrv')::numeric;
    v_oferta := (p->>'oferta_btc')::numeric;
    v_lucro  := (p->>'oferta_lucro')::numeric;
  exception when others then
    raise exception 'dado_invalido: campo com formato errado' using errcode = '22023';
  end;
  v_zona := p->>'zona';
  if v_dia is null or v_dia > current_date + 1 or v_dia < date '2009-01-03' then
    raise exception 'dado_invalido: dia' using errcode = '22023'; end if;
  if v_preco is null or v_preco <= 0 or v_pr is null or v_pr <= 0 then
    raise exception 'dado_invalido: preço' using errcode = '22023'; end if;
  if v_mvrv is null or abs(v_mvrv - v_preco / v_pr) > 0.01 then
    raise exception 'dado_invalido: mvrv não bate com preço / preço realizado' using errcode = '22023'; end if;
  if v_zona is distinct from (case when v_mvrv < 1 then 'acumulacao' when v_mvrv > 3 then 'euforia' else 'intermediaria' end) then
    raise exception 'dado_invalido: zona' using errcode = '22023'; end if;
  if v_oferta is not null and (v_oferta <= 0 or v_oferta > 21000000) then
    raise exception 'dado_invalido: oferta' using errcode = '22023'; end if;
  if v_lucro is not null and (v_lucro < 0 or v_lucro > 100) then
    raise exception 'dado_invalido: oferta em lucro' using errcode = '22023'; end if;
  if p ? 'ondas' and jsonb_typeof(p->'ondas') <> 'object' then
    raise exception 'dado_invalido: ondas' using errcode = '22023'; end if;

  select zona into v_anterior from public.richter_diario where dia < v_dia order by dia desc limit 1;

  insert into public.richter_diario as r (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona, fonte,
                                          altura, oferta_btc, cap_realizada, oferta_lucro, ondas, atualizado_em)
  values (v_dia, v_preco, v_pr, (p->>'custo_curto')::numeric, (p->>'custo_longo')::numeric, v_mvrv, v_zona,
          coalesce(nullif(p->>'fonte', ''), 'no-proprio'), (p->>'altura')::integer, v_oferta,
          (p->>'cap_realizada')::numeric, v_lucro, p->'ondas', now())
  on conflict (dia) do update set
    preco = excluded.preco, preco_realizado = excluded.preco_realizado, custo_curto = excluded.custo_curto,
    custo_longo = excluded.custo_longo, mvrv = excluded.mvrv, zona = excluded.zona, fonte = excluded.fonte,
    altura = excluded.altura, oferta_btc = excluded.oferta_btc, cap_realizada = excluded.cap_realizada,
    oferta_lucro = excluded.oferta_lucro, ondas = excluded.ondas, atualizado_em = now();

  return jsonb_build_object('ok', true, 'dia', v_dia, 'zona', v_zona, 'zona_anterior', v_anterior,
                            'mudou_zona', v_anterior is not null and v_anterior <> v_zona);
end $$;
revoke all on function public.ingerir_richter(jsonb) from public, anon, authenticated;
grant execute on function public.ingerir_richter(jsonb) to service_role;

-- =====================================================================
-- 2. Beta grátis
-- =====================================================================
-- Vagas contam compras e entradas grátis (o beta não tem compra).
create or replace function public._produto_card(p public.produtos)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'tipo', p.tipo, 'titulo', p.titulo, 'subtitulo', p.subtitulo,
    'da_pro', p.da_pro, 'gratuito', p.gratuito, 'preco_centavos', p.preco_centavos, 'parcelas_max', p.parcelas_max,
    'prazo_acesso_dias', p.prazo_acesso_dias, 'ordem', p.ordem, 'venda_ate', p.venda_ate, 'vagas', p.vagas,
    'vagas_restantes', case when p.vagas is null then null else greatest(0, p.vagas - (
        select count(*) from public.acessos a where a.produto_id = p.id and a.origem in ('compra','gratis'))) end
  );
$$;

-- Entrar no beta: precisa estar logado; o beta precisa estar publicado, aberto e com vaga.
-- O acesso vale até oferta.acesso_ate (data do lançamento pago) ou, sem ela, pelo prazo do produto.
create or replace function public.entrar_beta()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.produtos;
  a public.acessos;
  v_usadas int;
  v_ate timestamptz;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select * into p from public.produtos where slug = 'pro-beta' for update;
  if not found or not p.publicado or not p.gratuito then raise exception 'beta_fechado' using errcode = 'P0001'; end if;

  select * into a from public.acessos where user_id = v_uid and produto_id = p.id;
  if found then
    if a.status = 'revogado' then raise exception 'acesso_revogado' using errcode = '42501'; end if;
    return jsonb_build_object('ok', true, 'ja_estava', true, 'expira_em', a.expira_em);
  end if;

  if p.venda_ate is not null and p.venda_ate <= now() then raise exception 'beta_fechado' using errcode = 'P0001'; end if;
  select count(*) into v_usadas from public.acessos where produto_id = p.id and origem in ('compra','gratis');
  if p.vagas is not null and v_usadas >= p.vagas then raise exception 'beta_lotado' using errcode = 'P0001'; end if;

  v_ate := coalesce(nullif(p.oferta->>'acesso_ate', '')::timestamptz,
                    case when p.prazo_acesso_dias is null then null else now() + make_interval(days => p.prazo_acesso_dias) end);
  insert into public.acessos (user_id, produto_id, origem, expira_em) values (v_uid, p.id, 'gratis', v_ate);
  return jsonb_build_object('ok', true, 'ja_estava', false, 'expira_em', v_ate);
end $$;
revoke all on function public.entrar_beta() from public, anon;
grant execute on function public.entrar_beta() to authenticated;

insert into public.produtos (slug, tipo, titulo, subtitulo, descricao, da_pro, gratuito, preco_centavos, prazo_acesso_dias,
                             vagas, oferta, publicado, ordem)
values ('pro-beta', 'plano', 'EB Pro (beta grátis)', 'Painel Richter com dado do nó próprio do EB, alertas e conteúdos Pro',
        'Acesso grátis durante o beta, em troca de opinião. Vagas limitadas.', true, true, 0, null, 100,
        '{"acesso_ate": "2027-06-30T23:59:59-03:00"}'::jsonb, false, 0)
on conflict (slug) do nothing;
