-- Venda do EB no site (decisão do fundador em 22/12/2026): Asaas no CPF, botão de compra aberto para os dois planos,
-- Pix ou cartão em até 12x. NADA é publicado aqui: abrir a venda = publicado = true nos dois produtos.
--
-- 1. eb-pro (eb-inteligencia) com até 12x; novo eb-essencial (R$ 1.200/ano, não dá Pro); teste-compra (R$ 5).
-- 2. produto_venda(slug): o que a página /assinar/ mostra.
-- 3. registrar_evento_pagamento: cada pedido libera UMA vez. No cartão em 12x o Asaas avisa a cada parcela recebida,
--    e a última pode cair depois do fim do ano: antes, isso renovava o acesso de graça.
-- 4. Vendas para o fundador, com a marca de "textos liberados no Substack" (feito à mão).

update public.produtos set parcelas_max = 12 where slug = 'eb-inteligencia';

insert into public.produtos (slug, tipo, titulo, subtitulo, da_pro, gratuito, preco_centavos, parcelas_max, prazo_acesso_dias, publicado, ordem)
values
  ('eb-essencial', 'plano', 'EB Essencial', 'Todos os textos pagos da newsletter · 1 ano', false, false, 120000, 12, 365, false, 0),
  ('teste-compra', 'pdf', 'Compra teste', 'Só para conferir a cobrança', false, false, 500, 1, 1, false, 99)
on conflict (slug) do nothing;

alter table public.pedidos add column if not exists textos_liberados_em timestamptz;
comment on column public.pedidos.textos_liberados_em is 'Quando o fundador liberou os textos pagos deste cliente no Substack (feito à mão).';

create or replace function public.produto_venda(p_slug text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select public._produto_card(p) from public.produtos p
  where p.slug = p_slug and p.publicado and not p.gratuito and (p.venda_ate is null or p.venda_ate > now());
$$;
revoke execute on function public.produto_venda(text) from public;
grant execute on function public.produto_venda(text) to anon, authenticated;

create or replace function public.registrar_evento_pagamento(
  p_provedor text, p_evento_id text, p_evento text, p_acao text,
  p_cobranca_ref text default null, p_referencia text default null, p_valor_centavos integer default null, p_payload jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ev public.pagamentos;
  v_ped public.pedidos;
  v_res text;
begin
  if p_acao not in ('liberar','revogar','nenhuma') then raise exception 'acao_invalida' using errcode = '22023'; end if;

  insert into public.pagamentos (provedor, evento_id, evento, acao, cobranca_ref, valor_centavos, payload)
  values (p_provedor, p_evento_id, p_evento, p_acao, p_cobranca_ref, p_valor_centavos, p_payload)
  on conflict (provedor, evento_id) do nothing
  returning * into v_ev;

  if v_ev.id is null then
    select * into v_ev from public.pagamentos where provedor = p_provedor and evento_id = p_evento_id for update;
    if v_ev.processado then
      return jsonb_build_object('resultado', 'duplicado', 'evento_id', p_evento_id, 'anterior', v_ev.resultado);
    end if;
  end if;

  -- "for update": dois avisos do mesmo pedido ao mesmo tempo (parcelas) entram em fila
  if p_referencia ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into v_ped from public.pedidos where id = p_referencia::uuid for update;
  end if;
  if v_ped.id is null and p_cobranca_ref is not null then
    select * into v_ped from public.pedidos where provedor = p_provedor and (cobranca_ref = p_cobranca_ref or parcelamento_ref = p_cobranca_ref)
    order by created_at desc limit 1 for update;
  end if;

  if p_acao = 'nenhuma' then
    v_res := 'ignorado';
  elsif v_ped.id is null then
    v_res := 'pedido_nao_encontrado';
  elsif p_acao = 'liberar' and v_ped.status = 'pago' then
    v_res := 'ja_liberado';          -- outra parcela do mesmo pedido, ou CONFIRMED seguido de RECEIVED
  elsif p_acao = 'liberar' and v_ped.status = 'estornado' then
    v_res := 'pedido_estornado';     -- aviso atrasado de um pedido já devolvido: não reabre
  elsif p_acao = 'liberar' then
    insert into public.acessos (user_id, produto_id, origem, status, pagamento_ref)
    values (v_ped.user_id, v_ped.produto_id, 'compra', 'ativo', coalesce(p_cobranca_ref, v_ped.cobranca_ref))
    on conflict (user_id, produto_id) do update
      set status = 'ativo', origem = 'compra', revogado_em = null, atualizado_em = now(),
          pagamento_ref = coalesce(excluded.pagamento_ref, public.acessos.pagamento_ref);
    update public.pedidos set status = 'pago', atualizado_em = now() where id = v_ped.id;
    v_res := 'acesso_liberado';
  elsif p_acao = 'revogar' then
    update public.pedidos set status = 'estornado', atualizado_em = now() where id = v_ped.id;
    -- pagou duas vezes e uma foi devolvida: a outra continua valendo
    if exists (select 1 from public.pedidos o where o.user_id = v_ped.user_id and o.produto_id = v_ped.produto_id
                 and o.id <> v_ped.id and o.status = 'pago' and o.created_at > now() - interval '60 days') then
      v_res := 'estornado_com_outro_pago';
    else
      update public.acessos set status = 'revogado', revogado_em = now(), atualizado_em = now()
        where user_id = v_ped.user_id and produto_id = v_ped.produto_id and origem = 'compra';
      v_res := 'acesso_revogado';
    end if;
  end if;

  update public.pagamentos set processado = true, processado_em = now(), resultado = v_res, pedido_id = v_ped.id
  where id = v_ev.id;
  return jsonb_build_object('resultado', v_res, 'evento_id', p_evento_id, 'pedido_id', v_ped.id);
end $$;

create or replace function public.admin_vendas()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(v order by v->>'criado_em' desc) from (
    select jsonb_build_object('id', pe.id, 'criado_em', pe.created_at, 'email', pf.email, 'nome', pf.nome,
             'produto', p.titulo, 'slug', p.slug, 'valor_centavos', pe.valor_centavos, 'forma', pe.forma, 'parcelas', pe.parcelas,
             'status', pe.status, 'textos_liberados_em', pe.textos_liberados_em) v
    from public.pedidos pe join public.produtos p on p.id = pe.produto_id join public.profiles pf on pf.id = pe.user_id
    where pe.status in ('pago','aguardando','estornado')
    order by pe.created_at desc limit 200) t), '[]'::jsonb);
end $$;

create or replace function public.admin_textos_liberados(p_pedido uuid, p_feito boolean default true)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.e_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  update public.pedidos set textos_liberados_em = case when p_feito then now() end where id = p_pedido;
end $$;
revoke execute on function public.admin_vendas(), public.admin_textos_liberados(uuid, boolean) from public, anon;
grant execute on function public.admin_vendas(), public.admin_textos_liberados(uuid, boolean) to authenticated;
