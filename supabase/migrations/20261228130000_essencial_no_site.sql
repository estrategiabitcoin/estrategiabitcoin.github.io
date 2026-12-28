-- EB Essencial como plano da plataforma, separado da newsletter paga do Substack (decisão do fundador em 28/12/2026).
-- 1. meu_perfil() diz se a pessoa tem o Essencial (o site mostra o selo e abre as ferramentas dele).
-- 2. painel_richter() abre para o Essencial com os últimos 12 meses. Ele não vê ali o pré-alerta nem os alertas do dia corrente:
--    o aviso na hora é do Pro, o do Essencial é o e-mail do fechamento.
-- 3. Nome de venda do Essencial sem os textos pagos.
-- Depende de _essencial_ate (20261228120000_alertas_email.sql).

create or replace function public.meu_perfil()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object('id', id, 'email', email, 'nome', nome, 'consent_eb', consent_eb, 'papel', papel,
                              'whatsapp_ligado', whatsapp_id is not null,
                              'whatsapp_final', case when whatsapp_id is null then null else right(whatsapp_id, 4) end,
                              'alertas', alertas,
                              'pro', public._pro_ate(id) is not null, 'pro_ate', public._pro_ate(id),
                              'essencial', public._essencial_ate(id) is not null,
                              'completo', nome is not null)
    from public.profiles where id = auth.uid()) end;
$$;

create or replace function public.painel_richter(p_dias integer default 365)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_pro boolean := public.e_pro(); v_dias integer := p_dias;
begin
  if not v_pro then
    if auth.uid() is null or public._essencial_ate(auth.uid()) is null then raise exception 'so_membros_pro' using errcode = '42501'; end if;
    v_dias := case when p_dias is null or p_dias <= 0 then 365 else least(p_dias, 365) end;
  end if;
  return jsonb_build_object(
    'hoje', (select to_jsonb(r) - 'fonte' - 'atualizado_em' from public.richter_diario r order by dia desc limit 1),
    'serie', coalesce((select jsonb_agg(jsonb_build_array(dia, preco, preco_realizado, custo_curto, custo_longo, mvrv) order by dia)
                       from public.richter_diario
                       where v_dias is null or v_dias <= 0 or dia > current_date - least(v_dias, 10000)), '[]'::jsonb),
    'alertas', coalesce((select jsonb_agg(jsonb_build_object('tipo', tipo, 'texto', texto, 'em', disparado_em) order by disparado_em desc)
                         from (select * from public.alertas_disparos
                               where tipo <> 'boletim' and (v_pro or (tipo <> 'pre_alerta' and disparado_em < (date_trunc('day', now() at time zone 'utc') at time zone 'utc')))
                               order by disparado_em desc limit 50) a), '[]'::jsonb)
  );
end $$;

update public.produtos set subtitulo = 'Painel Richter, alertas por e-mail e ferramentas · 1 ano', updated_at = now() where slug = 'eb-essencial';
