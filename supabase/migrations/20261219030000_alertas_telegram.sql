-- Alertas do EB Pro no Telegram (decisão do fundador em 19/12/2026: canal privado do Telegram primeiro; e-mail e WhatsApp depois).
-- 1. Onde o motor guarda o canal (alertas_config), só para a função alertas (service_role).
-- 2. Envio contado por canal (enviados_telegram) e registrar_envio_alerta com p_telegram.
-- 3. Textos dos alertas revistos ("está 1,2% acima do custo...", não "a 1,2% de o custo...") e o Telegram nos canais.
-- 4. canal_alertas(): o convite do canal para o membro Pro em Minha conta.
-- 5. _chamar_alertas(): o agendador chama a função alertas com o token do vault; pg_cron a cada 15 minutos e às 7h.
--    O token é sorteado aqui dentro do banco e fica só no vault ("alertas_token"); a função confere com alertas_token_confere.

alter table public.alertas_disparos add column if not exists enviados_telegram integer not null default 0;

create table if not exists public.alertas_config (
  chave         text primary key check (chave ~ '^[a-z0-9_]+$'),
  valor         text not null,
  atualizado_em timestamptz not null default now()
);
alter table public.alertas_config enable row level security;
revoke all on table public.alertas_config from anon, authenticated;
comment on table public.alertas_config is 'Canal dos alertas (tg_chat_id, tg_titulo, tg_convite). Gravado pela função alertas no modo telegram_ligar.';

create or replace function public.alertas_config()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb) from public.alertas_config;
$$;

create or replace function public.alertas_config_gravar(p_chave text, p_valor text)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.alertas_config (chave, valor) values (p_chave, p_valor)
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
$$;

drop function if exists public.registrar_envio_alerta(uuid, integer, integer);
create or replace function public.registrar_envio_alerta(p_id uuid, p_whatsapp integer, p_email integer, p_telegram integer default 0)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.alertas_disparos set enviados_whatsapp = p_whatsapp, enviados_email = p_email, enviados_telegram = p_telegram where id = p_id;
$$;

create or replace function public.avaliar_alertas(p_preco numeric, p_agora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $function$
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
      ('mvrv_1',      'zona',        d.preco_realizado,     'o preço realizado (MVRV 1)',               'do preço realizado (MVRV 1)'),
      ('mvrv_3',      'zona',        d.preco_realizado * 3, 'três vezes o preço realizado (MVRV 3)',    'de três vezes o preço realizado (MVRV 3)'),
      ('custo_curto', 'custo_curto', d.custo_curto,         'o custo médio dos holders de curto prazo', 'do custo médio dos holders de curto prazo'),
      ('custo_longo', 'custo_longo', d.custo_longo,         'o custo médio dos holders de longo prazo', 'do custo médio dos holders de longo prazo')
    ) t(nivel, tipo, valor, nome, nome_de)
    where valor is not null and valor > 0
  loop
    v_lado := case when p_preco >= n.valor then 'acima' else 'abaixo' end;
    select * into e from public.alertas_estado where nivel = n.nivel for update;

    if not found then
      insert into public.alertas_estado (nivel, lado, atualizado_em) values (n.nivel, v_lado, p_agora);
      continue;
    end if;

    if v_lado = e.lado then
      if e.candidato is not null then
        update public.alertas_estado set candidato = null, candidato_desde = null, atualizado_em = p_agora where nivel = n.nivel;
      end if;
      v_dist := abs(p_preco / n.valor - 1);
      if v_dist <= 0.05 and (e.ultimo_pre is null or p_agora - e.ultimo_pre >= interval '24 hours')
         and (e.ultimo_disparo is null or p_agora - e.ultimo_disparo >= interval '24 hours') then
        v_txt := format('O preço, %s, está %s%% %s %s (%s). Zona: %s. Conteúdo educativo, não é recomendação.',
                        public._fmt_dolar(p_preco), replace(to_char(v_dist * 100, 'FM990.0'), '.', ','), v_lado, n.nome_de,
                        public._fmt_dolar(n.valor), public._zona_nome(v_zona));
        insert into public.alertas_disparos (tipo, nivel, direcao, preco, valor_nivel, zona, texto, disparado_em, canais)
        values ('pre_alerta', n.nivel, v_lado, p_preco, n.valor, v_zona, v_txt, p_agora, '{telegram,whatsapp}') returning id into v_id;
        update public.alertas_estado set ultimo_pre = p_agora, atualizado_em = p_agora where nivel = n.nivel;
        v_novos := v_novos || jsonb_build_object('id', v_id, 'tipo', 'pre_alerta', 'texto', v_txt, 'canais', jsonb_build_array('telegram', 'whatsapp'));
      end if;
      continue;
    end if;

    if e.candidato is distinct from v_lado then
      update public.alertas_estado set candidato = v_lado, candidato_desde = p_agora, atualizado_em = p_agora where nivel = n.nivel;
      continue;
    end if;
    if p_agora - e.candidato_desde < interval '1 hour' then continue; end if;

    update public.alertas_estado set lado = v_lado, candidato = null, candidato_desde = null, atualizado_em = p_agora where nivel = n.nivel;
    if e.ultimo_disparo is not null and p_agora - e.ultimo_disparo < interval '24 hours' then continue; end if;

    v_txt := format('O preço cruzou para %s %s (%s) e está em %s às %s. %s Conteúdo educativo, não é recomendação.',
                    case when v_lado = 'acima' then 'cima' else 'baixo' end, n.nome, public._fmt_dolar(n.valor),
                    public._fmt_dolar(p_preco), v_hora,
                    case when n.tipo = 'zona' then 'A Escala de Richter mudou de zona: agora é ' || public._zona_nome(v_zona) || '.'
                         else 'Zona: ' || public._zona_nome(v_zona) || '.' end);
    insert into public.alertas_disparos (tipo, nivel, direcao, preco, valor_nivel, zona, texto, disparado_em, canais)
    values (n.tipo, n.nivel, v_lado, p_preco, n.valor, v_zona, v_txt, p_agora, '{telegram,whatsapp,email}') returning id into v_id;
    update public.alertas_estado set ultimo_disparo = p_agora where nivel = n.nivel;
    v_novos := v_novos || jsonb_build_object('id', v_id, 'tipo', n.tipo, 'texto', v_txt, 'canais', jsonb_build_array('telegram', 'whatsapp', 'email'));
  end loop;
  return v_novos;
end $function$;

create or replace function public.boletim_diario(p_preco numeric, p_agora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $function$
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
  values ('boletim', p_preco, public._zona(p_preco, d.preco_realizado), v_txt, p_agora, '{telegram,whatsapp}') returning id into v_id;
  return jsonb_build_array(jsonb_build_object('id', v_id, 'tipo', 'boletim', 'texto', v_txt, 'canais', jsonb_build_array('telegram', 'whatsapp')));
end $function$;

-- Token do agendador: sorteado no banco, guardado no vault, nunca sai dele.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'alertas_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'alertas_token', 'Token do agendador (pg_cron) para a função alertas');
  end if;
end $$;

create or replace function public.alertas_token_confere(p_token text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_token, '') <> '' and exists (select 1 from vault.decrypted_secrets where name = 'alertas_token' and decrypted_secret = p_token);
$$;

-- Convite do canal para o membro Pro (Minha conta). Quem não é Pro recebe só liberado:false.
create or replace function public.canal_alertas()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  if not public.e_pro() then return jsonb_build_object('liberado', false); end if;
  return jsonb_build_object('liberado', true,
    'canal', (select valor from public.alertas_config where chave = 'tg_titulo'),
    'link',  (select valor from public.alertas_config where chave = 'tg_convite'));
end $$;

-- O agendador chama a função alertas. Só registra no coleta_log quando há erro ou alerta enviado (não a cada 15 minutos).
create or replace function public._chamar_alertas(p_modo text default 'alertas')
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_token text; r extensions.http_response; v_res jsonb;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'alertas_token';
  if v_token is null then raise exception 'sem_alertas_token'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '45');
  select * into r from extensions.http((
    'POST', 'https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/alertas',
    array[extensions.http_header('x-alertas-token', v_token)],
    'application/json', jsonb_build_object('modo', p_modo)::text)::extensions.http_request);
  begin v_res := r.content::jsonb; exception when others then v_res := to_jsonb(left(coalesce(r.content, ''), 300)); end;
  if r.status <> 200 then
    insert into public.coleta_log (rodado_em, ok, resultado)
    values (now(), false, jsonb_build_object('tarefa', 'alertas', 'modo', p_modo, 'status', r.status, 'resposta', v_res));
  elsif jsonb_typeof(v_res->'alertas') = 'array' and jsonb_array_length(v_res->'alertas') > 0 or p_modo <> 'alertas' then
    insert into public.coleta_log (rodado_em, ok, resultado)
    values (now(), true, jsonb_build_object('tarefa', 'alertas', 'modo', p_modo, 'resposta', v_res));
  end if;
  return jsonb_build_object('status', r.status, 'resposta', v_res);
end $$;

revoke all on function public.alertas_config(), public.alertas_config_gravar(text, text), public.alertas_token_confere(text),
  public.registrar_envio_alerta(uuid, integer, integer, integer), public._chamar_alertas(text),
  public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz)
  from public, anon, authenticated;
grant execute on function public.alertas_config(), public.alertas_config_gravar(text, text), public.alertas_token_confere(text),
  public.registrar_envio_alerta(uuid, integer, integer, integer),
  public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz)
  to service_role;
revoke all on function public.canal_alertas() from public, anon;
grant execute on function public.canal_alertas() to authenticated;

-- Agendamento: a cada 15 minutos e o boletim às 7h de Brasília (10h UTC). Sem canal ligado, a função responde
-- "sem_canal" e não avalia nada; os jobs podem ficar ligados desde já.
select cron.unschedule(jobid) from cron.job where jobname in ('eb-alertas', 'eb-boletim');
select cron.schedule('eb-alertas', '*/15 * * * *', $$select public._chamar_alertas('alertas')$$);
select cron.schedule('eb-boletim', '0 10 * * *', $$select public._chamar_alertas('boletim')$$);
