-- Telegram pessoal e receptor do bot (28/12/2026).
-- 1. telegram_chats: todo canal ou grupo em que o bot entrou (quem grava é a função telegram, pelo webhook).
--    Ligar o canal do Pro passa a usar esta lista, com a escolha explícita do chat: qualquer pessoa pode pôr o bot
--    num canal dela, então o sistema nunca liga sozinho quando há mais de um.
-- 2. Conversa direta com o bot: cada conta liga o próprio Telegram com um código de uso único (30 minutos).
--    O bot só escreve para quem apertou "Começar" com o código da própria conta.

create table if not exists public.telegram_chats (
  chat_id       bigint primary key,
  tipo          text not null check (tipo in ('channel','group','supergroup')),
  titulo        text not null default '',
  situacao      text not null default 'desconhecida',   -- administrator, member, left, kicked…
  visto_em      timestamptz not null default now()
);
alter table public.telegram_chats enable row level security;
revoke all on table public.telegram_chats from anon, authenticated;
comment on table public.telegram_chats is 'Canais e grupos em que o bot do EB entrou. Só para achar e conferir o canal do Pro.';

alter table public.profiles add column if not exists telegram_chat_id bigint;
create unique index if not exists profiles_telegram_uq on public.profiles (telegram_chat_id) where telegram_chat_id is not null;
comment on column public.profiles.telegram_chat_id is 'Conversa direta com o bot, ligada pela própria pessoa. Vazio = Telegram pessoal desligado.';

create table if not exists public.telegram_codigos (
  codigo     text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  expira_em  timestamptz not null,
  criado_em  timestamptz not null default now()
);
create index if not exists telegram_codigos_user_idx on public.telegram_codigos (user_id);
alter table public.telegram_codigos enable row level security;
revoke all on table public.telegram_codigos from anon, authenticated;

-- Segredo do webhook: sorteado aqui, guardado só no vault. O Telegram devolve no cabeçalho a cada chamada.
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'telegram_webhook') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'telegram_webhook', 'Segredo do webhook do bot do Telegram');
  end if;
end $$;

create or replace function public.telegram_webhook_segredo()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'telegram_webhook';
$$;
create or replace function public.telegram_webhook_confere(p_token text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_webhook'), false);
$$;

create or replace function public.telegram_chat_visto(p_chat_id bigint, p_tipo text, p_titulo text, p_situacao text default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.telegram_chats (chat_id, tipo, titulo, situacao)
  values (p_chat_id, p_tipo, left(coalesce(p_titulo, ''), 200), coalesce(p_situacao, 'desconhecida'))
  on conflict (chat_id) do update set tipo = excluded.tipo, titulo = excluded.titulo,
    situacao = coalesce(p_situacao, telegram_chats.situacao), visto_em = now();
$$;

create or replace function public.telegram_chats_vistos()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', chat_id::text, 'tipo', tipo, 'titulo', titulo, 'situacao', situacao) order by visto_em desc), '[]'::jsonb)
  from public.telegram_chats;
$$;

-- Link "t.me/<bot>?start=<código>" da conta logada
create or replace function public.meu_codigo_telegram()
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_uid uuid := auth.uid(); v_cod text; v_bot text;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select valor into v_bot from public.alertas_config where chave = 'tg_bot';
  if v_bot is null then raise exception 'telegram_desligado' using errcode = '22023'; end if;
  delete from public.telegram_codigos where user_id = v_uid or expira_em < now();
  v_cod := encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.telegram_codigos (codigo, user_id, expira_em) values (v_cod, v_uid, now() + interval '30 minutes');
  return jsonb_build_object('link', format('https://t.me/%s?start=%s', v_bot, v_cod), 'bot', v_bot);
end $$;

create or replace function public.desligar_meu_telegram()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  update public.profiles set telegram_chat_id = null, updated_at = now() where id = auth.uid();
  delete from public.telegram_codigos where user_id = auth.uid();
end $$;

-- Chamadas só pela função telegram (service_role)
create or replace function public.telegram_vincular(p_codigo text, p_chat_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid;
begin
  delete from public.telegram_codigos where codigo = p_codigo and expira_em > now() returning user_id into v_uid;
  if v_uid is null then return '{"ok":false}'::jsonb; end if;
  update public.profiles set telegram_chat_id = null where telegram_chat_id = p_chat_id and id <> v_uid;
  update public.profiles set telegram_chat_id = p_chat_id, updated_at = now() where id = v_uid;
  if not found then return '{"ok":false}'::jsonb; end if;
  return '{"ok":true}'::jsonb;
end $$;
create or replace function public.telegram_desvincular(p_chat_id bigint)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.profiles set telegram_chat_id = null, updated_at = now() where telegram_chat_id = p_chat_id;
  return found;
end $$;

revoke all on function public.telegram_webhook_segredo(), public.telegram_webhook_confere(text), public.telegram_chats_vistos(),
  public.telegram_chat_visto(bigint, text, text, text), public.telegram_vincular(text, bigint), public.telegram_desvincular(bigint)
  from public, anon, authenticated;
grant execute on function public.telegram_webhook_segredo(), public.telegram_webhook_confere(text), public.telegram_chats_vistos(),
  public.telegram_chat_visto(bigint, text, text, text), public.telegram_vincular(text, bigint), public.telegram_desvincular(bigint) to service_role;
revoke all on function public.meu_codigo_telegram(), public.desligar_meu_telegram() from public, anon;
grant execute on function public.meu_codigo_telegram(), public.desligar_meu_telegram() to authenticated;

-- _chamar_alertas aceita dados extras (por exemplo, o chat do canal). A versão de um argumento sai junto, para não haver duas.
drop function if exists public._chamar_alertas(text);
create or replace function public._chamar_alertas(p_modo text default 'alertas', p_extra jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_token text; r extensions.http_response; v_res jsonb;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'alertas_token';
  if v_token is null then raise exception 'sem_alertas_token'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '45');
  select * into r from extensions.http((
    'POST', 'https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/alertas',
    array[extensions.http_header('x-alertas-token', v_token)],
    'application/json', (coalesce(p_extra, '{}'::jsonb) || jsonb_build_object('modo', p_modo))::text)::extensions.http_request);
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
revoke all on function public._chamar_alertas(text, jsonb) from public, anon, authenticated;
