-- EB Pro · motor de alertas Richter (10/12/2026). Regras fixas do plano "EB Pro na rua":
--   * mudança de zona: o preço cruza o preço realizado (MVRV 1) ou 3 vezes ele (MVRV 3);
--   * custo do curto prazo e custo do longo prazo: o preço cruza o custo médio de cada grupo;
--   * pré-alerta: o preço chega a 5% de um dos níveis (só WhatsApp);
--   * o cruzamento só conta depois de 1 hora do lado novo; cada nível dispara no máximo 1 vez a cada 24 horas;
--   * o texto descreve, nunca recomenda.
-- Os níveis vêm da última linha de richter_diario (calculados 1 vez por dia). O preço ao vivo chega pela
-- função "alertas" (Edge Function, a cada 10 minutos), que chama avaliar_alertas e depois envia.
-- Canais: WhatsApp (Cloud API da Meta, modelo de mensagem aprovado) e e-mail. O Telegram ficou de fora (decisão de 10/12).

create table if not exists public.alertas_estado (
  nivel           text primary key,             -- mvrv_1, mvrv_3, custo_curto, custo_longo
  lado            text not null check (lado in ('acima','abaixo')),
  candidato       text check (candidato in ('acima','abaixo')),
  candidato_desde timestamptz,
  ultimo_disparo  timestamptz,
  ultimo_pre      timestamptz,
  atualizado_em   timestamptz not null default now()
);
alter table public.alertas_estado enable row level security;
revoke all on public.alertas_estado from anon, authenticated;

alter table public.alertas_disparos add column if not exists canais text[] not null default '{whatsapp,email}';
alter table public.alertas_disparos add column if not exists enviados_whatsapp integer not null default 0;
alter table public.alertas_disparos drop column if exists enviados_telegram;

-- WhatsApp no perfil: o número só é gravado quando a própria pessoa manda a mensagem de ativação
-- (prova que o número é dela e já é o consentimento para receber os alertas).
alter table public.profiles add column if not exists whatsapp_id text unique check (whatsapp_id is null or whatsapp_id ~ '^[0-9]{8,15}$');
alter table public.profiles add column if not exists whatsapp_ligado_em timestamptz;
alter table public.profiles alter column alertas set default '{"email": true, "whatsapp": true, "pre_alerta": true, "boletim": true}'::jsonb;
update public.profiles set alertas = (alertas - 'telegram') || jsonb_build_object('whatsapp', coalesce((alertas->>'telegram')::boolean, true))
  where alertas ? 'telegram';

create table if not exists public.whatsapp_vinculos (
  codigo     text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  expira_em  timestamptz not null default now() + interval '30 minutes'
);
alter table public.whatsapp_vinculos enable row level security;
revoke all on public.whatsapp_vinculos from anon, authenticated;

-- Zona pelo MVRV (preço / preço realizado)
create or replace function public._zona(p_preco numeric, p_realizado numeric)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case when p_realizado is null or p_realizado <= 0 then null
              when p_preco / p_realizado < 1 then 'acumulacao'
              when p_preco / p_realizado > 3 then 'euforia'
              else 'intermediaria' end;
$$;

create or replace function public._zona_nome(p text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case p when 'acumulacao' then 'Acumulação' when 'intermediaria' then 'Intermediária' when 'euforia' then 'Euforia' else '–' end;
$$;

create or replace function public._fmt_dolar(v numeric)
returns text language sql immutable set search_path = public, pg_temp as $$
  select 'US$ ' || replace(to_char(round(v), 'FM999G999G999'), ',', '.');
$$;

-- Avalia o preço ao vivo contra os níveis do dia. Devolve os alertas novos (já gravados em alertas_disparos).
create or replace function public.avaliar_alertas(p_preco numeric, p_agora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.richter_diario;
  n record;
  e public.alertas_estado;
  v_lado text; v_zona text; v_hora text; v_txt text; v_dist numeric;
  v_novos jsonb := '[]'::jsonb;
  v_id uuid;
begin
  if p_preco is null or p_preco <= 0 then raise exception 'preco_invalido' using errcode = '22023'; end if;
  select * into d from public.richter_diario order by dia desc limit 1;
  if not found or d.preco_realizado is null then return v_novos; end if;
  v_zona := public._zona(p_preco, d.preco_realizado);
  v_hora := to_char(p_agora at time zone 'America/Sao_Paulo', 'HH24"h"MI');

  for n in
    select * from (values
      ('mvrv_1',      'zona',        d.preco_realizado,     'o preço realizado (MVRV 1)'),
      ('mvrv_3',      'zona',        d.preco_realizado * 3, 'três vezes o preço realizado (MVRV 3)'),
      ('custo_curto', 'custo_curto', d.custo_curto,         'o custo médio dos holders de curto prazo'),
      ('custo_longo', 'custo_longo', d.custo_longo,         'o custo médio dos holders de longo prazo')
    ) t(nivel, tipo, valor, nome)
    where valor is not null and valor > 0
  loop
    v_lado := case when p_preco >= n.valor then 'acima' else 'abaixo' end;
    select * into e from public.alertas_estado where nivel = n.nivel for update;

    if not found then
      insert into public.alertas_estado (nivel, lado, atualizado_em) values (n.nivel, v_lado, p_agora);
      continue;
    end if;

    if v_lado = e.lado then
      -- voltou (ou ficou) do mesmo lado: cancela candidato a cruzamento
      if e.candidato is not null then
        update public.alertas_estado set candidato = null, candidato_desde = null, atualizado_em = p_agora where nivel = n.nivel;
      end if;
      -- pré-alerta: a até 5% do nível, no máximo 1 a cada 24 h, e nunca junto de um cruzamento recente
      v_dist := abs(p_preco / n.valor - 1);
      if v_dist <= 0.05 and (e.ultimo_pre is null or p_agora - e.ultimo_pre >= interval '24 hours')
         and (e.ultimo_disparo is null or p_agora - e.ultimo_disparo >= interval '24 hours') then
        v_txt := format('O preço (%s) está a %s%% de %s (%s), %s dele. Zona: %s. Conteúdo educativo, não é recomendação.',
                        public._fmt_dolar(p_preco), replace(to_char(v_dist * 100, 'FM990.0'), '.', ','), n.nome,
                        public._fmt_dolar(n.valor), case when v_lado = 'acima' then 'acima' else 'abaixo' end,
                        public._zona_nome(v_zona));
        insert into public.alertas_disparos (tipo, nivel, direcao, preco, valor_nivel, zona, texto, disparado_em, canais)
        values ('pre_alerta', n.nivel, v_lado, p_preco, n.valor, v_zona, v_txt, p_agora, '{whatsapp}') returning id into v_id;
        update public.alertas_estado set ultimo_pre = p_agora, atualizado_em = p_agora where nivel = n.nivel;
        v_novos := v_novos || jsonb_build_object('id', v_id, 'tipo', 'pre_alerta', 'texto', v_txt, 'canais', jsonb_build_array('whatsapp'));
      end if;
      continue;
    end if;

    -- do outro lado: precisa ficar 1 hora para valer
    if e.candidato is distinct from v_lado then
      update public.alertas_estado set candidato = v_lado, candidato_desde = p_agora, atualizado_em = p_agora where nivel = n.nivel;
      continue;
    end if;
    if p_agora - e.candidato_desde < interval '1 hour' then continue; end if;

    -- cruzamento confirmado
    update public.alertas_estado set lado = v_lado, candidato = null, candidato_desde = null, atualizado_em = p_agora where nivel = n.nivel;
    if e.ultimo_disparo is not null and p_agora - e.ultimo_disparo < interval '24 hours' then continue; end if;

    v_txt := format('O preço cruzou %s (%s) para %s às %s e está em %s. Zona: %s. Conteúdo educativo, não é recomendação.',
                    n.nome, public._fmt_dolar(n.valor), case when v_lado = 'acima' then 'cima' else 'baixo' end,
                    v_hora, public._fmt_dolar(p_preco), public._zona_nome(v_zona));
    insert into public.alertas_disparos (tipo, nivel, direcao, preco, valor_nivel, zona, texto, disparado_em)
    values (n.tipo, n.nivel, v_lado, p_preco, n.valor, v_zona, v_txt, p_agora) returning id into v_id;
    update public.alertas_estado set ultimo_disparo = p_agora where nivel = n.nivel;
    v_novos := v_novos || jsonb_build_object('id', v_id, 'tipo', n.tipo, 'texto', v_txt, 'canais', jsonb_build_array('whatsapp','email'));
  end loop;
  return v_novos;
end $$;

create or replace function public._dist(p_preco numeric, p_nivel numeric)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case when p_nivel is null or p_nivel <= 0 then '–'
    else replace(to_char(abs(p_preco / p_nivel - 1) * 100, 'FM990.0'), '.', ',') || '% ' ||
         case when p_preco >= p_nivel then 'acima' else 'abaixo' end end;
$$;

-- Boletim das 7h (só WhatsApp): zona, MVRV e distância até cada nível.
create or replace function public.boletim_diario(p_preco numeric, p_agora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.richter_diario; v_txt text; v_id uuid;
begin
  select * into d from public.richter_diario order by dia desc limit 1;
  if not found or d.preco_realizado is null then return '[]'::jsonb; end if;
  if exists (select 1 from public.alertas_disparos where tipo = 'boletim'
             and (disparado_em at time zone 'America/Sao_Paulo')::date = (p_agora at time zone 'America/Sao_Paulo')::date) then
    return '[]'::jsonb;
  end if;
  v_txt := format(E'Bom dia. Boletim Richter de %s.\nPreço: %s · MVRV: %s · Zona: %s\nPreço realizado: %s (%s)\nCurto prazo: %s (%s)\nLongo prazo: %s (%s)\nConteúdo educativo, não é recomendação.',
    to_char(p_agora at time zone 'America/Sao_Paulo', 'DD/MM'), public._fmt_dolar(p_preco),
    replace(to_char(p_preco / d.preco_realizado, 'FM990.00'), '.', ','),
    public._zona_nome(public._zona(p_preco, d.preco_realizado)),
    public._fmt_dolar(d.preco_realizado), public._dist(p_preco, d.preco_realizado),
    coalesce(public._fmt_dolar(d.custo_curto), '–'), public._dist(p_preco, d.custo_curto),
    coalesce(public._fmt_dolar(d.custo_longo), '–'), public._dist(p_preco, d.custo_longo));
  insert into public.alertas_disparos (tipo, preco, zona, texto, disparado_em, canais)
  values ('boletim', p_preco, public._zona(p_preco, d.preco_realizado), v_txt, p_agora, '{whatsapp}') returning id into v_id;
  return jsonb_build_array(jsonb_build_object('id', v_id, 'tipo', 'boletim', 'texto', v_txt, 'canais', jsonb_build_array('whatsapp')));
end $$;


-- Quem recebe: membros Pro ativos, conforme as preferências. Só o servidor chama.
create or replace function public.destinatarios_alerta(p_tipo text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', pr.email, 'whatsapp_id', pr.whatsapp_id,
           'email_ok', coalesce((pr.alertas->>'email')::boolean, true) and p_tipo not in ('pre_alerta','boletim'),
           'whatsapp_ok', pr.whatsapp_id is not null and coalesce((pr.alertas->>'whatsapp')::boolean, true)
                          and case p_tipo when 'pre_alerta' then coalesce((pr.alertas->>'pre_alerta')::boolean, true)
                                          when 'boletim' then coalesce((pr.alertas->>'boletim')::boolean, true) else true end)), '[]'::jsonb)
  from public.profiles pr
  where public._pro_ate(pr.id) is not null;
$$;

create or replace function public.registrar_envio_alerta(p_id uuid, p_whatsapp integer, p_email integer)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.alertas_disparos set enviados_whatsapp = p_whatsapp, enviados_email = p_email where id = p_id;
$$;

-- WhatsApp: o membro Pro gera um código de 30 minutos e abre wa.me/<número do EB>?text=ATIVAR <código>.
create or replace function public.gerar_vinculo_whatsapp()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cod text;
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  delete from public.whatsapp_vinculos where user_id = auth.uid() or expira_em < now();
  v_cod := upper(encode(extensions.gen_random_bytes(5), 'hex'));
  insert into public.whatsapp_vinculos (codigo, user_id) values (v_cod, auth.uid());
  return jsonb_build_object('codigo', v_cod);
end $$;

-- Chamado pelo webhook (servidor) quando chega "ATIVAR <código>" de um número.
create or replace function public.vincular_whatsapp(p_codigo text, p_wa_id text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid;
begin
  if p_wa_id is null or p_wa_id !~ '^[0-9]{8,15}$' then return jsonb_build_object('ok', false, 'erro', 'numero_invalido'); end if;
  delete from public.whatsapp_vinculos where codigo = upper(trim(p_codigo)) and expira_em > now() returning user_id into v_user;
  if v_user is null then return jsonb_build_object('ok', false, 'erro', 'codigo_invalido'); end if;
  update public.profiles set whatsapp_id = null, whatsapp_ligado_em = null where whatsapp_id = p_wa_id and id <> v_user;
  update public.profiles set whatsapp_id = p_wa_id, whatsapp_ligado_em = now() where id = v_user;
  return jsonb_build_object('ok', true, 'pro', public._pro_ate(v_user) is not null);
end $$;

-- "PARAR" no WhatsApp desliga aquele número.
create or replace function public.desvincular_whatsapp(p_wa_id text)
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  update public.profiles set whatsapp_id = null, whatsapp_ligado_em = null where whatsapp_id = p_wa_id
  returning jsonb_build_object('ok', true);
$$;

-- Perfil: troca "telegram" por "whatsapp" nas preferências e no que o site vê.
create or replace function public.meu_perfil()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object('id', id, 'email', email, 'nome', nome, 'consent_eb', consent_eb, 'papel', papel,
                              'whatsapp_ligado', whatsapp_id is not null,
                              'whatsapp_final', case when whatsapp_id is null then null else right(whatsapp_id, 4) end,
                              'alertas', alertas,
                              'pro', public._pro_ate(id) is not null, 'pro_ate', public._pro_ate(id),
                              'completo', nome is not null)
    from public.profiles where id = auth.uid()) end;
$$;

create or replace function public.atualizar_perfil(p_nome text, p_consent_eb boolean default false, p_alertas jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_al jsonb;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  if nullif(trim(p_nome), '') is null then raise exception 'nome_obrigatorio' using errcode = '22023'; end if;
  if p_alertas is not null then
    select coalesce(jsonb_object_agg(k, (p_alertas->>k)::boolean), '{}'::jsonb) into v_al
    from unnest(array['email','whatsapp','pre_alerta','boletim']) k where jsonb_typeof(p_alertas->k) = 'boolean';
  end if;
  update public.profiles set
    nome = left(trim(p_nome), 120),
    consent_atualizado_em = case when consent_eb is distinct from coalesce(p_consent_eb, false) then now() else consent_atualizado_em end,
    consent_eb = coalesce(p_consent_eb, false),
    alertas = case when v_al is null then alertas else alertas || v_al end
  where id = v_uid;
  return public.meu_perfil();
end $$;

alter table public.profiles drop column if exists telegram_chat_id;

revoke execute on function public._zona(numeric, numeric), public._zona_nome(text), public._fmt_dolar(numeric), public._dist(numeric, numeric),
  public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz),
  public.destinatarios_alerta(text), public.registrar_envio_alerta(uuid, integer, integer),
  public.gerar_vinculo_whatsapp(), public.vincular_whatsapp(text, text), public.desvincular_whatsapp(text)
  from public, anon, authenticated;
grant execute on function public.gerar_vinculo_whatsapp() to authenticated;
grant execute on function public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz),
  public.destinatarios_alerta(text), public.registrar_envio_alerta(uuid, integer, integer),
  public.vincular_whatsapp(text, text), public.desvincular_whatsapp(text)
  to service_role;
