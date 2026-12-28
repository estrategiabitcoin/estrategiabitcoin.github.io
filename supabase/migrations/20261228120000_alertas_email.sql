-- Alertas por e-mail (decisão do fundador em 28/12/2026): o Essencial recebe um e-mail no fechamento do dia;
-- o Pro escolhe entre Telegram, e-mail ou os dois. NADA sai antes de a função alertas ligar o canal
-- (modos "email_ligar" e "telegram_ligar"), que grava email_ligado / tg_chat_id em alertas_config.
-- 1. Pré-alerta só quando o preço ENTRA na faixa de 5% do nível; volta a valer depois de se afastar mais de 7%.
--    (Antes repetia a cada 24 h: 87 avisos em 2026, pelo fechamento diário; agora seriam 13.)
-- 2. Pré-alerta e boletim também por e-mail, só para o Pro que pedir (email_pre e email_boletim, desligados de início).
-- 3. Fechamento do dia (alertas_fechamento, fechamento_diario): compara o fechamento de ontem com o de anteontem.
-- 4. Minha conta: meus_alertas(), salvar_alertas() e meu_convite_telegram() (convite de uso único por cliente;
--    sai canal_alertas(), que mostrava o mesmo convite para todos).
-- 5. Agendamento do fechamento: o dia fecha às 21h de Brasília (0h UTC); tenta às 21h20, 21h50, 22h20 e 22h50, envia uma vez só.

alter table public.alertas_estado add column if not exists pre_armado boolean not null default true;
comment on column public.alertas_estado.pre_armado is 'true = o próximo preço a até 5% do nível dispara o pré-alerta. Desliga ao disparar ou cruzar; religa quando a distância passa de 7%.';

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
      if v_dist > 0.07 and not e.pre_armado then
        update public.alertas_estado set pre_armado = true, atualizado_em = p_agora where nivel = n.nivel;
      end if;
      if v_dist <= 0.05 and e.pre_armado
         and (e.ultimo_disparo is null or p_agora - e.ultimo_disparo >= interval '24 hours') then
        v_txt := format('O preço, %s, está %s%% %s %s (%s). Zona: %s. Conteúdo educativo, não é recomendação.',
                        public._fmt_dolar(p_preco), replace(to_char(v_dist * 100, 'FM990.0'), '.', ','), v_lado, n.nome_de,
                        public._fmt_dolar(n.valor), public._zona_nome(v_zona));
        insert into public.alertas_disparos (tipo, nivel, direcao, preco, valor_nivel, zona, texto, disparado_em, canais)
        values ('pre_alerta', n.nivel, v_lado, p_preco, n.valor, v_zona, v_txt, p_agora, '{telegram,whatsapp,email}') returning id into v_id;
        update public.alertas_estado set ultimo_pre = p_agora, pre_armado = false, atualizado_em = p_agora where nivel = n.nivel;
        v_novos := v_novos || jsonb_build_object('id', v_id, 'tipo', 'pre_alerta', 'texto', v_txt, 'canais', jsonb_build_array('telegram', 'whatsapp', 'email'));
      end if;
      continue;
    end if;

    if e.candidato is distinct from v_lado then
      update public.alertas_estado set candidato = v_lado, candidato_desde = p_agora, atualizado_em = p_agora where nivel = n.nivel;
      continue;
    end if;
    if p_agora - e.candidato_desde < interval '1 hour' then continue; end if;

    update public.alertas_estado set lado = v_lado, candidato = null, candidato_desde = null, pre_armado = false, atualizado_em = p_agora where nivel = n.nivel;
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
  values ('boletim', p_preco, public._zona(p_preco, d.preco_realizado), v_txt, p_agora, '{telegram,whatsapp,email}') returning id into v_id;
  return jsonb_build_array(jsonb_build_object('id', v_id, 'tipo', 'boletim', 'texto', v_txt, 'canais', jsonb_build_array('telegram', 'whatsapp', 'email')));
end $function$;

-- Quem recebe cada alerta na hora (só Pro). E-mail: cruzamentos ligados de início; pré-alerta e boletim só para quem pedir.
create or replace function public.destinatarios_alerta(p_tipo text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', pr.email, 'whatsapp_id', pr.whatsapp_id,
           'email_ok', case p_tipo when 'pre_alerta' then coalesce((pr.alertas->>'email_pre')::boolean, false)
                                   when 'boletim' then coalesce((pr.alertas->>'email_boletim')::boolean, false)
                                   else coalesce((pr.alertas->>'email')::boolean, true) end,
           'whatsapp_ok', pr.whatsapp_id is not null and coalesce((pr.alertas->>'whatsapp')::boolean, true)
                          and case p_tipo when 'pre_alerta' then coalesce((pr.alertas->>'pre_alerta')::boolean, true)
                                          when 'boletim' then coalesce((pr.alertas->>'boletim')::boolean, true) else true end)), '[]'::jsonb)
  from public.profiles pr
  where public._pro_ate(pr.id) is not null;
$$;

-- ---------- Essencial: e-mail do fechamento do dia ----------
create or replace function public._essencial_ate(p_user uuid)
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(a.expira_em is null) then 'infinity'::timestamptz else max(a.expira_em) end
  from public.acessos a join public.produtos p on p.id = a.produto_id
  where a.user_id = p_user and p.slug = 'eb-essencial' and a.status = 'ativo' and (a.expira_em is null or a.expira_em > now());
$$;

create table if not exists public.alertas_fechamento (
  dia        date primary key,          -- dia UTC que fechou (termina às 21h de Brasília)
  eventos    text[] not null default '{}',
  assunto    text,
  titulo     text,
  linhas     jsonb,
  enviados   integer not null default 0,
  criado_em  timestamptz not null default now()
);
alter table public.alertas_fechamento enable row level security;
revoke all on table public.alertas_fechamento from anon, authenticated;
comment on table public.alertas_fechamento is 'E-mail do Essencial: uma linha por dia avaliado (mesmo sem novidade), para nunca avaliar nem enviar duas vezes.';

create or replace function public.fechamento_diario(p_dia date default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_dia date := coalesce(p_dia, (now() at time zone 'utc')::date - 1);
  h public.richter_diario; a public.richter_diario;
  v_ev text[] := '{}'; v_linhas jsonb := '[]'::jsonb; v_assunto text; v_titulo text; v_lado text;
begin
  if exists (select 1 from public.alertas_fechamento where dia = v_dia) then return jsonb_build_object('situacao', 'ja_feito', 'dia', v_dia); end if;
  select * into h from public.richter_diario where dia = v_dia;
  select * into a from public.richter_diario where dia = v_dia - 1;
  -- só vale o dado colhido depois do fim do dia; sem ele, espera a próxima tentativa
  if h.dia is null or a.dia is null or h.atualizado_em < ((v_dia + 1)::timestamp at time zone 'utc')
     or h.preco is null or h.preco_realizado is null or a.preco is null or a.preco_realizado is null then
    return jsonb_build_object('situacao', 'sem_dado', 'dia', v_dia);
  end if;

  if public._zona(h.preco, h.preco_realizado) is distinct from public._zona(a.preco, a.preco_realizado) then
    v_ev := v_ev || 'zona'::text;
    v_linhas := v_linhas || to_jsonb(format('A Escala de Richter mudou de zona: de %s para %s.',
      public._zona_nome(public._zona(a.preco, a.preco_realizado)), public._zona_nome(public._zona(h.preco, h.preco_realizado))));
    if (h.preco >= h.preco_realizado) <> (a.preco >= a.preco_realizado) then
      v_linhas := v_linhas || to_jsonb(format('O preço fechou %s do preço realizado (%s), o custo médio de todas as moedas da rede.',
        case when h.preco >= h.preco_realizado then 'acima' else 'abaixo' end, public._fmt_dolar(h.preco_realizado)));
    else
      v_linhas := v_linhas || to_jsonb(format('O preço fechou %s de três vezes o preço realizado (%s).',
        case when h.preco > h.preco_realizado * 3 then 'acima' else 'abaixo' end, public._fmt_dolar(h.preco_realizado * 3)));
    end if;
  end if;
  if h.custo_curto > 0 and a.custo_curto > 0 and (h.preco >= h.custo_curto) <> (a.preco >= a.custo_curto) then
    v_ev := v_ev || 'custo_curto'::text;
    v_linhas := v_linhas || to_jsonb(format('O preço fechou %s do custo médio dos holders de curto prazo (%s).',
      case when h.preco >= h.custo_curto then 'acima' else 'abaixo' end, public._fmt_dolar(h.custo_curto)));
  end if;
  if h.custo_longo > 0 and a.custo_longo > 0 and (h.preco >= h.custo_longo) <> (a.preco >= a.custo_longo) then
    v_ev := v_ev || 'custo_longo'::text;
    v_linhas := v_linhas || to_jsonb(format('O preço fechou %s do custo médio dos holders de longo prazo (%s).',
      case when h.preco >= h.custo_longo then 'acima' else 'abaixo' end, public._fmt_dolar(h.custo_longo)));
  end if;

  if cardinality(v_ev) = 0 then
    insert into public.alertas_fechamento (dia) values (v_dia);
    return jsonb_build_object('situacao', 'sem_novidade', 'dia', v_dia);
  end if;

  if 'zona' = any(v_ev) then
    v_titulo := 'A zona mudou para ' || public._zona_nome(public._zona(h.preco, h.preco_realizado));
    v_assunto := 'Escala de Richter: a zona mudou para ' || public._zona_nome(public._zona(h.preco, h.preco_realizado));
  elsif cardinality(v_ev) > 1 then
    v_titulo := 'O bitcoin cruzou dois níveis de custo'; v_assunto := v_titulo;
  else
    v_lado := case when v_ev[1] = 'custo_curto' then case when h.preco >= h.custo_curto then 'acima' else 'abaixo' end
                   else case when h.preco >= h.custo_longo then 'acima' else 'abaixo' end end;
    v_titulo := format('O bitcoin fechou %s do custo de %s prazo', v_lado, case when v_ev[1] = 'custo_curto' then 'curto' else 'longo' end);
    v_assunto := v_titulo;
  end if;
  v_linhas := jsonb_build_array(format('No fechamento de %s, às 21h de Brasília, o preço estava em %s.', to_char(v_dia, 'DD/MM'), public._fmt_dolar(h.preco)))
              || v_linhas || jsonb_build_array(format('Zona: %s · MVRV: %s', public._zona_nome(public._zona(h.preco, h.preco_realizado)),
                                               replace(to_char(h.preco / h.preco_realizado, 'FM990.00'), '.', ',')));
  insert into public.alertas_fechamento (dia, eventos, assunto, titulo, linhas) values (v_dia, v_ev, v_assunto, v_titulo, v_linhas);
  return jsonb_build_object('situacao', 'novo', 'dia', v_dia, 'assunto', v_assunto, 'titulo', v_titulo, 'linhas', v_linhas);
end $$;

-- Quem recebe o fechamento: Essencial ativo que não desligou o e-mail. O Pro já foi avisado na hora.
create or replace function public.destinatarios_fechamento()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(pr.email order by pr.created_at), '[]'::jsonb) from public.profiles pr
  where public._essencial_ate(pr.id) is not null and public._pro_ate(pr.id) is null and coalesce((pr.alertas->>'email')::boolean, true);
$$;

create or replace function public.registrar_fechamento(p_dia date, p_enviados integer)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.alertas_fechamento set enviados = p_enviados where dia = p_dia;
$$;

-- E-mail do fundador, para a mensagem de teste do modo "email_ligar"
create or replace function public.alertas_email_teste()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select email from public.profiles where papel = 'admin' order by created_at limit 1;
$$;

-- ---------- Minha conta ----------
create table if not exists public.telegram_convites (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  link       text not null,
  criado_em  timestamptz not null default now()
);
create index if not exists telegram_convites_user_idx on public.telegram_convites (user_id, id desc);
alter table public.telegram_convites enable row level security;
revoke all on table public.telegram_convites from anon, authenticated;
comment on table public.telegram_convites is 'Convites do canal do Telegram, um por pedido, cada um aceita uma pessoa só. Até 3 por cliente.';

create or replace function public.meus_alertas()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_al jsonb; v_plano text; v_n integer;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  v_plano := case when public._pro_ate(v_uid) is not null then 'pro' when public._essencial_ate(v_uid) is not null then 'essencial' end;
  if v_plano is null then return jsonb_build_object('plano', null); end if;
  select alertas into v_al from public.profiles where id = v_uid;
  v_al := coalesce(v_al, '{}'::jsonb);
  if v_plano = 'essencial' then
    return jsonb_build_object('plano', v_plano, 'email', coalesce((v_al->>'email')::boolean, true),
      'email_ligado', exists (select 1 from public.alertas_config where chave = 'email_ligado' and valor = 'sim'));
  end if;
  select count(*) into v_n from public.telegram_convites where user_id = v_uid;
  return jsonb_build_object('plano', v_plano, 'email', coalesce((v_al->>'email')::boolean, true),
    'email_pre', coalesce((v_al->>'email_pre')::boolean, false), 'email_boletim', coalesce((v_al->>'email_boletim')::boolean, false),
    'email_ligado', exists (select 1 from public.alertas_config where chave = 'email_ligado' and valor = 'sim'),
    'telegram_ligado', exists (select 1 from public.alertas_config where chave = 'tg_chat_id'),
    'canal', (select valor from public.alertas_config where chave = 'tg_titulo'),
    'convite', (select link from public.telegram_convites where user_id = v_uid order by id desc limit 1),
    'convites_restantes', greatest(3 - v_n, 0));
end $$;

create or replace function public.salvar_alertas(p_alertas jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_al jsonb;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select coalesce(jsonb_object_agg(k, (p_alertas->>k)::boolean), '{}'::jsonb) into v_al
  from unnest(array['email','email_pre','email_boletim']) k where jsonb_typeof(p_alertas->k) = 'boolean';
  update public.profiles set alertas = coalesce(alertas, '{}'::jsonb) || v_al where id = v_uid;
  return public.meus_alertas();
end $$;

-- Convite do canal, criado na hora pelo bot, para uma pessoa só. p_novo = true pede outro (trocou de telefone, por exemplo).
create or replace function public.meu_convite_telegram(p_novo boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_uid uuid := auth.uid(); v_link text; v_n integer; v_token text; r extensions.http_response; v_res jsonb;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  if public._pro_ate(v_uid) is null then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  if not exists (select 1 from public.alertas_config where chave = 'tg_chat_id') then raise exception 'canal_desligado' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('convite:' || v_uid::text));   -- dois cliques seguidos não criam dois convites
  select count(*) into v_n from public.telegram_convites where user_id = v_uid;
  select link into v_link from public.telegram_convites where user_id = v_uid order by id desc limit 1;
  if v_link is not null and not coalesce(p_novo, false) then return public.meus_alertas(); end if;
  if v_n >= 3 then raise exception 'limite_convites' using errcode = '22023'; end if;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'alertas_token';
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '7');
  select * into r from extensions.http((
    'POST', 'https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/alertas',
    array[extensions.http_header('x-alertas-token', v_token)],
    'application/json', '{"modo":"convite"}')::extensions.http_request);
  begin v_res := r.content::jsonb; exception when others then v_res := null; end;
  v_link := v_res->>'link';
  if r.status <> 200 or v_link is null or v_link !~ '^https://t\.me/' then raise exception 'convite_indisponivel' using errcode = '22023'; end if;
  insert into public.telegram_convites (user_id, link) values (v_uid, v_link);
  return public.meus_alertas();
end $$;

drop function if exists public.canal_alertas();

-- ---------- Agendamento do fechamento ----------
create or replace function public._fechar_dia()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dia date := (now() at time zone 'utc')::date - 1;
begin
  if not exists (select 1 from public.alertas_config where chave = 'email_ligado' and valor = 'sim') then return '{"situacao":"email_desligado"}'::jsonb; end if;
  if exists (select 1 from public.alertas_fechamento where dia = v_dia) then return '{"situacao":"ja_feito"}'::jsonb; end if;
  perform public.coletar_bitview(3, array['preco','realizado','sth_rp','lth_rp','mvrv','lucro','oferta','cap_real'], true);
  return public._chamar_alertas('fechamento');
end $$;

revoke all on function public._essencial_ate(uuid), public.fechamento_diario(date), public.destinatarios_fechamento(),
  public.registrar_fechamento(date, integer), public.alertas_email_teste(), public._fechar_dia(), public.destinatarios_alerta(text),
  public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fechamento_diario(date), public.destinatarios_fechamento(), public.registrar_fechamento(date, integer),
  public.alertas_email_teste(), public.destinatarios_alerta(text),
  public.avaliar_alertas(numeric, timestamptz), public.boletim_diario(numeric, timestamptz) to service_role;
revoke all on function public.meus_alertas(), public.salvar_alertas(jsonb), public.meu_convite_telegram(boolean) from public, anon;
grant execute on function public.meus_alertas(), public.salvar_alertas(jsonb), public.meu_convite_telegram(boolean) to authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'eb-fechamento';
select cron.schedule('eb-fechamento', '20,50 0,1 * * *', $$select public._fechar_dia()$$);
