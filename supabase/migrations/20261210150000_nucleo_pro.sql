-- Estratégia Bitcoin · núcleo do EB Pro (10/12/2026)
-- Cópia enxuta da escola do ConstruExpert (XCIX-XCIX/construexpert, migrations plataforma + prazo_acesso):
-- login por link mágico, produtos com prazo, acessos, pedidos e eventos de pagamento do Asaas.
-- Fica de fora o que é só do CE: profissões, patrocinadores, certificados, quiz, ranking, indicações.
-- Novo no EB: "dá Pro" por produto, lista de espera, conteúdos (análises, série, PDFs) e o dado do Painel Richter.
--
-- Regras de segurança (RLS), as mesmas do CE:
--   * visitante e membro só LEEM o que está publicado; o corpo de um conteúdo Pro só com acesso ativo;
--   * cada pessoa lê só o próprio perfil, acessos e pedidos;
--   * nada é gravado direto nas tabelas pelo site: toda escrita passa por funções (RPC);
--   * pagamentos, clientes do gateway e liberação por compra só pela chave service_role;
--   * o dado do Painel Richter (licenciado) só é lido por membro Pro ativo, e nunca vai para o repositório público.

-- =====================================================================
-- 1. Produtos (planos) e conteúdos
-- =====================================================================
create table if not exists public.produtos (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9-]+$'),
  tipo               text not null check (tipo in ('plano','curso','pdf')),
  titulo             text not null,
  subtitulo          text,
  descricao          text,
  da_pro             boolean not null default false,   -- o acesso ativo a este produto torna a pessoa membro Pro
  gratuito           boolean not null default false,
  preco_centavos     integer not null default 0 check (preco_centavos >= 0),
  parcelas_max       smallint not null default 1 check (parcelas_max between 1 and 12),
  prazo_acesso_dias  integer default 365 check (prazo_acesso_dias is null or prazo_acesso_dias between 1 and 3650),
  vagas              integer check (vagas is null or vagas > 0),    -- lote limitado (ex.: fundador, 100)
  venda_ate          timestamptz,                                    -- fim do lote
  oferta             jsonb not null default '{}'::jsonb,
  publicado          boolean not null default false,
  ordem              integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint produtos_preco_coerente check ((gratuito and preco_centavos = 0) or (not gratuito and preco_centavos > 0))
);
comment on column public.produtos.preco_centavos is 'Preço à vista no Pix, em centavos (R$ 199,00 = 19900).';
comment on column public.produtos.prazo_acesso_dias is 'Dias de acesso a partir da compra (padrão 365). Vazio = sem prazo.';
comment on column public.produtos.da_pro is 'Acesso ativo e no prazo a este produto libera o Painel Richter, os alertas e os conteúdos Pro.';

create table if not exists public.conteudos (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  tipo         text not null check (tipo in ('analise','serie','pdf','aula')),
  titulo       text not null,
  resumo       text,                 -- trecho aberto (aparece para todos)
  nivel        text not null default 'pro' check (nivel in ('aberto','pro')),
  publicado_em timestamptz not null default now(),
  publicado    boolean not null default false
);
comment on table public.conteudos is 'Textos de quarta e sexta, série paga, PDFs e aulas. Título e resumo são públicos; o corpo fica em conteudos_corpo.';

create table if not exists public.conteudos_corpo (
  conteudo_id     uuid primary key references public.conteudos(id) on delete cascade,
  texto           text,      -- parágrafos, "## título", "- item"
  video_embed_url text,
  arquivo_path    text,      -- caminho no bucket privado "conteudo"
  arquivo_nome    text
);
create index if not exists conteudos_data_idx on public.conteudos (publicado_em desc);

-- =====================================================================
-- 2. Pessoas e lista de espera
-- =====================================================================
create table if not exists public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  email                 text not null,
  nome                  text check (nome is null or char_length(nome) <= 120),
  consent_eb            boolean not null default false,   -- receber e-mails do Estratégia Bitcoin
  consent_atualizado_em timestamptz,
  telegram_chat_id      bigint unique,                    -- preenchido quando a pessoa liga o Telegram
  alertas               jsonb not null default '{"email": true, "telegram": true, "pre_alerta": true, "boletim": true}'::jsonb,
  origem                text,
  utm_source            text,
  utm_medium            text,
  utm_campaign          text,
  referrer              text,
  papel                 text not null default 'membro' check (papel in ('membro','admin')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists profiles_email_idx on public.profiles (lower(email));

create table if not exists public.lista_espera (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  nome         text check (nome is null or char_length(nome) <= 120),
  origem       text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  created_at   timestamptz not null default now()
);
create unique index if not exists lista_espera_email_idx on public.lista_espera (lower(email));

-- =====================================================================
-- 3. Acessos (com prazo, como no CE)
-- =====================================================================
create table if not exists public.acessos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  produto_id    uuid not null references public.produtos(id) on delete cascade,
  origem        text not null check (origem in ('gratis','compra','cortesia')),
  status        text not null default 'ativo' check (status in ('ativo','revogado')),
  pagamento_ref text,
  expira_em     timestamptz,
  created_at    timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  revogado_em   timestamptz,
  unique (user_id, produto_id)
);
create index if not exists acessos_produto_idx on public.acessos (produto_id, status);

-- =====================================================================
-- 4. Pagamentos (escritos só pelas funções do servidor)
-- =====================================================================
create table if not exists public.clientes_gateway (
  user_id     uuid not null references auth.users(id) on delete cascade,
  provedor    text not null,
  cliente_ref text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, provedor)
);
comment on table public.clientes_gateway is 'Id do cliente no gateway (ex.: cus_... do Asaas). CPF/CNPJ fica só no gateway.';

create table if not exists public.pedidos (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  produto_id         uuid not null references public.produtos(id),
  valor_centavos     integer not null check (valor_centavos > 0),
  forma              text not null check (forma in ('PIX','CREDIT_CARD')),
  parcelas           smallint not null default 1 check (parcelas between 1 and 12),
  provedor           text not null default 'asaas',
  cliente_ref        text,
  cobranca_ref       text,
  parcelamento_ref   text,
  link_pagamento     text,
  pix_payload        text,
  pix_expira_em      timestamptz,
  status             text not null default 'criado' check (status in ('criado','aguardando','pago','estornado','cancelado','erro')),
  nota_fiscal_status text not null default 'pendente' check (nota_fiscal_status in ('pendente','nao_aplicavel','emitida','erro')),
  created_at         timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
create index if not exists pedidos_user_idx on public.pedidos (user_id, created_at desc);
create index if not exists pedidos_cobranca_idx on public.pedidos (provedor, cobranca_ref);

create table if not exists public.pagamentos (
  id             uuid primary key default gen_random_uuid(),
  provedor       text not null,
  evento_id      text not null,
  evento         text not null,
  acao           text not null default 'nenhuma' check (acao in ('liberar','revogar','nenhuma')),
  cobranca_ref   text,
  pedido_id      uuid references public.pedidos(id),
  valor_centavos integer,
  payload        jsonb,
  processado     boolean not null default false,
  resultado      text,
  recebido_em    timestamptz not null default now(),
  processado_em  timestamptz,
  unique (provedor, evento_id)
);
comment on table public.pagamentos is 'Todo evento recebido do gateway (webhook). Idempotente por (provedor, evento_id).';

-- =====================================================================
-- 5. Painel Richter (dado licenciado) e alertas
-- =====================================================================
create table if not exists public.richter_diario (
  dia             date primary key,
  preco           numeric(14,2) not null,   -- US$
  preco_realizado numeric(14,2),
  custo_curto     numeric(14,2),            -- custo médio dos holders de curto prazo
  custo_longo     numeric(14,2),            -- custo médio dos holders de longo prazo
  mvrv            numeric(8,4),
  zona            text check (zona in ('acumulacao','intermediaria','euforia')),
  fonte           text not null default 'bgeometrics',
  atualizado_em   timestamptz not null default now()
);
comment on table public.richter_diario is 'Dado licenciado do Painel Richter. Só membro Pro lê (RLS). Nunca exportar para o repositório público.';

create table if not exists public.alertas_disparos (
  id         uuid primary key default gen_random_uuid(),
  tipo       text not null check (tipo in ('zona','custo_curto','custo_longo','pre_alerta','boletim')),
  nivel      text,                          -- qual nível cruzou (ex.: mvrv_1, custo_curto)
  direcao    text check (direcao in ('acima','abaixo')),
  preco      numeric(14,2),
  valor_nivel numeric(14,2),
  zona       text,
  texto      text not null,                 -- descreve, nunca recomenda
  disparado_em timestamptz not null default now(),
  enviados_telegram integer not null default 0,
  enviados_email    integer not null default 0
);
create index if not exists alertas_disparos_data_idx on public.alertas_disparos (disparado_em desc);

-- =====================================================================
-- 6. Funções auxiliares
-- =====================================================================
create or replace function public.tocar_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists produtos_updated on public.produtos;
create trigger produtos_updated before update on public.produtos for each row execute function public.tocar_updated_at();
drop trigger if exists profiles_updated on public.profiles;
create trigger profiles_updated before update on public.profiles for each row execute function public.tocar_updated_at();

-- Prazo do acesso comprado (igual ao CE): conta da liberação; parcelas não renovam o prazo.
create or replace function public._acesso_prazo()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dias integer;
begin
  if new.origem = 'compra' and new.status = 'ativo' then
    if tg_op = 'INSERT' or old.status is distinct from 'ativo' or old.origem is distinct from 'compra'
       or (old.expira_em is not null and old.expira_em <= now()) then
      select prazo_acesso_dias into v_dias from public.produtos where id = new.produto_id;
      new.expira_em := case when v_dias is null then null else now() + make_interval(days => v_dias) end;
    end if;
  end if;   -- cortesia: sem prazo, a não ser que o dono preencha expira_em
  return new;
end $$;
drop trigger if exists acessos_prazo on public.acessos;
create trigger acessos_prazo before insert or update on public.acessos
  for each row execute function public._acesso_prazo();

create or replace function public.tem_acesso(p_produto uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.acessos
    where user_id = auth.uid() and produto_id = p_produto and status = 'ativo'
      and (expira_em is null or expira_em > now())
  );
$$;

-- Membro Pro = acesso ativo e no prazo a qualquer produto que dá Pro.
create or replace function public._pro_ate(p_user uuid)
returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(a.expira_em is null) then 'infinity'::timestamptz else max(a.expira_em) end
  from public.acessos a join public.produtos p on p.id = a.produto_id
  where a.user_id = p_user and p.da_pro and a.status = 'ativo' and (a.expira_em is null or a.expira_em > now());
$$;

create or replace function public.e_pro()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and public._pro_ate(auth.uid()) is not null;
$$;

create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = auth.uid() and papel = 'admin');
$$;

create or replace function public.pode_ler_arquivo(p_path text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.conteudos_corpo b join public.conteudos c on c.id = b.conteudo_id
    where b.arquivo_path = p_path and c.publicado and (c.nivel = 'aberto' or public.e_pro())
  );
$$;

-- Novo usuário (link mágico): cria o perfil com os dados do cadastro (options.data).
create or replace function public.criar_perfil_novo_usuario()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, nome, consent_eb, consent_atualizado_em,
                               origem, utm_source, utm_medium, utm_campaign, referrer)
  values (
    new.id, lower(new.email),
    left(nullif(trim(coalesce(m->>'nome', (select nome from public.lista_espera where lower(email) = lower(new.email)), '')), ''), 120),
    coalesce((m->>'consent_eb')::boolean, false),
    case when m ? 'consent_eb' then now() end,
    left(m->>'origem', 60), left(m->>'utm_source', 120), left(m->>'utm_medium', 120),
    left(m->>'utm_campaign', 120), left(m->>'referrer', 300)
  )
  on conflict (id) do nothing;
  return new;
exception when others then
  insert into public.profiles (id, email) values (new.id, lower(new.email)) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- =====================================================================
-- 7. RLS
-- =====================================================================
alter table public.produtos         enable row level security;
alter table public.conteudos        enable row level security;
alter table public.conteudos_corpo  enable row level security;
alter table public.profiles         enable row level security;
alter table public.lista_espera     enable row level security;
alter table public.acessos          enable row level security;
alter table public.clientes_gateway enable row level security;
alter table public.pedidos          enable row level security;
alter table public.pagamentos       enable row level security;
alter table public.richter_diario   enable row level security;
alter table public.alertas_disparos enable row level security;

revoke all on public.produtos, public.conteudos, public.conteudos_corpo, public.profiles, public.lista_espera,
              public.acessos, public.clientes_gateway, public.pedidos, public.pagamentos,
              public.richter_diario, public.alertas_disparos
  from anon, authenticated;
grant select on public.produtos, public.conteudos to anon, authenticated;
grant select on public.conteudos_corpo, public.profiles, public.acessos, public.pedidos, public.richter_diario to authenticated;

create policy "catalogo: produtos publicados" on public.produtos for select to anon, authenticated using (publicado);
create policy "catalogo: conteudos publicados" on public.conteudos for select to anon, authenticated using (publicado);
create policy "corpo: aberto ou Pro" on public.conteudos_corpo for select to authenticated
  using (exists (select 1 from public.conteudos c where c.id = conteudo_id and c.publicado
                   and (c.nivel = 'aberto' or public.e_pro())));
create policy "perfil: o próprio" on public.profiles for select to authenticated using (id = auth.uid());
create policy "acessos: os próprios" on public.acessos for select to authenticated using (user_id = auth.uid());
create policy "pedidos: os próprios" on public.pedidos for select to authenticated using (user_id = auth.uid());
create policy "richter: só Pro" on public.richter_diario for select to authenticated using (public.e_pro());
-- lista_espera, clientes_gateway, pagamentos, alertas_disparos: sem política = ninguém de fora lê.

-- =====================================================================
-- 8. Funções chamadas pelo site (RPC). Todas devolvem jsonb.
-- =====================================================================

-- Lista de espera do /pro/ (aberta, sem login). Repetir o e-mail não duplica.
create or replace function public.entrar_lista_espera(p_email text, p_nome text default null, p_origem text default null,
  p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'email_invalido' using errcode = '22023';
  end if;
  insert into public.lista_espera (email, nome, origem, utm_source, utm_medium, utm_campaign)
  values (v_email, left(nullif(trim(coalesce(p_nome, '')), ''), 120), left(p_origem, 60),
          left(p_utm_source, 120), left(p_utm_medium, 120), left(p_utm_campaign, 120))
  on conflict (lower(email)) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._produto_card(p public.produtos)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'tipo', p.tipo, 'titulo', p.titulo, 'subtitulo', p.subtitulo,
    'da_pro', p.da_pro, 'gratuito', p.gratuito, 'preco_centavos', p.preco_centavos, 'parcelas_max', p.parcelas_max,
    'prazo_acesso_dias', p.prazo_acesso_dias, 'ordem', p.ordem, 'venda_ate', p.venda_ate, 'vagas', p.vagas,
    'vagas_restantes', case when p.vagas is null then null else greatest(0, p.vagas - (
        select count(*) from public.acessos a where a.produto_id = p.id and a.origem = 'compra')) end
  );
$$;

-- Planos à venda no /pro/ (só publicados, no prazo do lote e com vaga)
create or replace function public.planos()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public._produto_card(p) || jsonb_build_object('descricao', p.descricao, 'oferta', p.oferta)
                            order by p.ordem, p.preco_centavos), '[]'::jsonb)
  from public.produtos p
  where p.publicado and p.tipo = 'plano' and (p.venda_ate is null or p.venda_ate > now());
$$;

create or replace function public.meu_perfil()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object('id', id, 'email', email, 'nome', nome, 'consent_eb', consent_eb, 'papel', papel,
                              'telegram_ligado', telegram_chat_id is not null, 'alertas', alertas,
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
  -- só as chaves conhecidas, só booleanos
  if p_alertas is not null then
    select coalesce(jsonb_object_agg(k, (p_alertas->>k)::boolean), '{}'::jsonb) into v_al
    from unnest(array['email','telegram','pre_alerta','boletim']) k where jsonb_typeof(p_alertas->k) = 'boolean';
  end if;
  update public.profiles set
    nome = left(trim(p_nome), 120),
    consent_atualizado_em = case when consent_eb is distinct from coalesce(p_consent_eb, false) then now() else consent_atualizado_em end,
    consent_eb = coalesce(p_consent_eb, false),
    alertas = case when v_al is null then alertas else alertas || v_al end
  where id = v_uid;
  return public.meu_perfil();
end $$;

-- /membros/: perfil, situação do Pro, últimos conteúdos e pedidos em aberto
create or replace function public.minha_area()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  return jsonb_build_object(
    'perfil', public.meu_perfil(),
    'planos', coalesce((
      select jsonb_agg(public._produto_card(p) || jsonb_build_object('origem', ac.origem, 'expira_em', ac.expira_em,
               'expirado', (ac.expira_em is not null and ac.expira_em <= now())) order by ac.created_at desc)
      from public.acessos ac join public.produtos p on p.id = ac.produto_id
      where ac.user_id = v_uid and ac.status = 'ativo'), '[]'::jsonb),
    'conteudos', coalesce((
      select jsonb_agg(jsonb_build_object('slug', c.slug, 'tipo', c.tipo, 'titulo', c.titulo, 'resumo', c.resumo,
               'nivel', c.nivel, 'publicado_em', c.publicado_em) order by c.publicado_em desc)
      from (select * from public.conteudos where publicado order by publicado_em desc limit 30) c), '[]'::jsonb),
    'pedidos_abertos', coalesce((
      select jsonb_agg(jsonb_build_object('id', pe.id, 'produto', p.titulo, 'slug', p.slug, 'forma', pe.forma,
               'link', pe.link_pagamento, 'pix_payload', pe.pix_payload, 'criado_em', pe.created_at))
      from public.pedidos pe join public.produtos p on p.id = pe.produto_id
      where pe.user_id = v_uid and pe.status = 'aguardando'
        and not exists (select 1 from public.acessos ac where ac.user_id = v_uid and ac.produto_id = pe.produto_id
                          and ac.status = 'ativo' and (ac.expira_em is null or ac.expira_em > now()))), '[]'::jsonb)
  );
end $$;

-- Um conteúdo: título e resumo para todos; corpo só se aberto ou Pro
create or replace function public.conteudo_detalhe(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.conteudos; b public.conteudos_corpo; v_libera boolean;
begin
  select * into c from public.conteudos where slug = p_slug and publicado;
  if not found then return jsonb_build_object('erro', 'nao_encontrado'); end if;
  v_libera := c.nivel = 'aberto' or public.e_pro();
  if v_libera then select * into b from public.conteudos_corpo where conteudo_id = c.id; end if;
  return jsonb_build_object('slug', c.slug, 'tipo', c.tipo, 'titulo', c.titulo, 'resumo', c.resumo, 'nivel', c.nivel,
    'publicado_em', c.publicado_em, 'liberado', v_libera, 'logado', auth.uid() is not null,
    'texto', b.texto, 'video_embed_url', b.video_embed_url, 'arquivo_nome', b.arquivo_nome, 'tem_arquivo', b.arquivo_path is not null);
end $$;

-- Grátis: só a zona do dia (sem os níveis)
create or replace function public.zona_hoje()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('dia', dia, 'zona', zona) from public.richter_diario order by dia desc limit 1),
                  jsonb_build_object('dia', null, 'zona', null));
$$;

-- Pro: o painel completo (sem download; a licença proíbe redistribuir o dado bruto)
create or replace function public.painel_richter(p_dias integer default 365)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.e_pro() then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  return jsonb_build_object(
    'hoje', (select to_jsonb(r) - 'fonte' - 'atualizado_em' from public.richter_diario r order by dia desc limit 1),
    'serie', coalesce((select jsonb_agg(jsonb_build_array(dia, preco, preco_realizado, custo_curto, custo_longo, mvrv) order by dia)
                       from public.richter_diario
                       where p_dias is null or p_dias <= 0 or dia > current_date - least(p_dias, 10000)), '[]'::jsonb),
    'alertas', coalesce((select jsonb_agg(jsonb_build_object('tipo', tipo, 'texto', texto, 'em', disparado_em) order by disparado_em desc)
                         from (select * from public.alertas_disparos where tipo <> 'boletim' order by disparado_em desc limit 50) a), '[]'::jsonb)
  );
end $$;

-- Amostra pública: alertas dos últimos 30 dias, mostrados com 7 dias de atraso
create or replace function public.alertas_publicos()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('tipo', tipo, 'texto', texto, 'em', disparado_em) order by disparado_em desc), '[]'::jsonb)
  from public.alertas_disparos
  where tipo <> 'boletim' and disparado_em <= now() - interval '7 days' and disparado_em > now() - interval '37 days';
$$;

-- Pedido de compra (igual ao CE, mais a regra do lote: prazo e vagas)
create or replace function public.criar_pedido(p_produto uuid, p_forma text, p_parcelas integer default 1)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  p public.produtos;
  v_parc int := coalesce(p_parcelas, 1);
  v_id uuid;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select * into p from public.produtos where id = p_produto and publicado;
  if not found then raise exception 'produto_nao_encontrado' using errcode = 'P0002'; end if;
  if p.gratuito then raise exception 'produto_gratuito' using errcode = '22023'; end if;
  if public.tem_acesso(p.id) then return jsonb_build_object('ja_tem_acesso', true, 'produto', p.slug); end if;
  if p.venda_ate is not null and p.venda_ate <= now() then raise exception 'lote_encerrado' using errcode = '22023'; end if;
  if p.vagas is not null and (select count(*) from public.acessos a where a.produto_id = p.id and a.origem = 'compra') >= p.vagas then
    raise exception 'lote_esgotado' using errcode = '22023';
  end if;
  if p_forma not in ('PIX','CREDIT_CARD') then raise exception 'forma_invalida' using errcode = '22023'; end if;
  if p_forma = 'PIX' then v_parc := 1; end if;
  if v_parc < 1 or v_parc > p.parcelas_max then raise exception 'parcelas_invalidas' using errcode = '22023'; end if;
  insert into public.pedidos (user_id, produto_id, valor_centavos, forma, parcelas)
  values (v_uid, p.id, p.preco_centavos, p_forma, v_parc) returning id into v_id;
  return jsonb_build_object('pedido_id', v_id, 'produto_id', p.id, 'produto', p.titulo, 'slug', p.slug,
    'valor_centavos', p.preco_centavos, 'forma', p_forma, 'parcelas', v_parc,
    'email', (select email from public.profiles where id = v_uid),
    'nome', (select nome from public.profiles where id = v_uid),
    'whatsapp', null);
end $$;

-- ---------- Só para o servidor (service_role), iguais ao CE ----------
create or replace function public.obter_cliente_gateway(p_user uuid, p_provedor text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('cliente_ref', (select cliente_ref from public.clientes_gateway where user_id = p_user and provedor = p_provedor));
$$;

create or replace function public.salvar_cliente_gateway(p_user uuid, p_provedor text, p_cliente_ref text)
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  insert into public.clientes_gateway (user_id, provedor, cliente_ref) values (p_user, p_provedor, p_cliente_ref)
  on conflict (user_id, provedor) do update set cliente_ref = excluded.cliente_ref
  returning jsonb_build_object('ok', true);
$$;

create or replace function public.registrar_cobranca(
  p_pedido uuid, p_provedor text, p_cliente_ref text, p_cobranca_ref text, p_parcelamento_ref text default null,
  p_link text default null, p_pix_payload text default null, p_pix_expira_em timestamptz default null, p_erro boolean default false)
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  update public.pedidos set
    provedor = p_provedor, cliente_ref = p_cliente_ref, cobranca_ref = p_cobranca_ref, parcelamento_ref = p_parcelamento_ref,
    link_pagamento = p_link, pix_payload = p_pix_payload, pix_expira_em = p_pix_expira_em,
    status = case when p_erro then 'erro' else 'aguardando' end, atualizado_em = now()
  where id = p_pedido
  returning jsonb_build_object('ok', true, 'pedido_id', id, 'status', status);
$$;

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

  if p_referencia ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into v_ped from public.pedidos where id = p_referencia::uuid;
  end if;
  if v_ped.id is null and p_cobranca_ref is not null then
    select * into v_ped from public.pedidos where provedor = p_provedor and (cobranca_ref = p_cobranca_ref or parcelamento_ref = p_cobranca_ref)
    order by created_at desc limit 1;
  end if;

  if p_acao = 'nenhuma' then
    v_res := 'ignorado';
  elsif v_ped.id is null then
    v_res := 'pedido_nao_encontrado';
  elsif p_acao = 'liberar' then
    insert into public.acessos (user_id, produto_id, origem, status, pagamento_ref)
    values (v_ped.user_id, v_ped.produto_id, 'compra', 'ativo', coalesce(p_cobranca_ref, v_ped.cobranca_ref))
    on conflict (user_id, produto_id) do update
      set status = 'ativo', origem = 'compra', revogado_em = null, atualizado_em = now(),
          pagamento_ref = coalesce(excluded.pagamento_ref, public.acessos.pagamento_ref);
    update public.pedidos set status = 'pago', atualizado_em = now() where id = v_ped.id;
    v_res := 'acesso_liberado';
  elsif p_acao = 'revogar' then
    update public.acessos set status = 'revogado', revogado_em = now(), atualizado_em = now()
      where user_id = v_ped.user_id and produto_id = v_ped.produto_id and origem = 'compra';
    update public.pedidos set status = 'estornado', atualizado_em = now() where id = v_ped.id;
    v_res := 'acesso_revogado';
  end if;

  update public.pagamentos set processado = true, processado_em = now(), resultado = v_res, pedido_id = v_ped.id
  where id = v_ev.id;
  return jsonb_build_object('resultado', v_res, 'evento_id', p_evento_id, 'pedido_id', v_ped.id);
end $$;

-- =====================================================================
-- 9. Quem pode chamar cada função
-- =====================================================================
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.planos(), public.meu_perfil(), public.conteudo_detalhe(text), public.zona_hoje(),
                         public.alertas_publicos(), public.entrar_lista_espera(text, text, text, text, text, text)
  to anon, authenticated;
grant execute on function public.atualizar_perfil(text, boolean, jsonb), public.minha_area(),
                         public.painel_richter(integer), public.criar_pedido(uuid, text, integer)
  to authenticated;
grant execute on function public.tem_acesso(uuid), public.e_pro(), public.e_admin(), public.pode_ler_arquivo(text)
  to anon, authenticated;
grant execute on function public.obter_cliente_gateway(uuid, text), public.salvar_cliente_gateway(uuid, text, text),
                         public.registrar_cobranca(uuid, text, text, text, text, text, text, timestamptz, boolean),
                         public.registrar_evento_pagamento(text, text, text, text, text, text, integer, jsonb)
  to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- =====================================================================
-- 10. Storage privado para PDFs e materiais do Pro
-- =====================================================================
insert into storage.buckets (id, name, public) values ('conteudo', 'conteudo', false) on conflict (id) do nothing;
drop policy if exists "conteudo: aberto ou Pro" on storage.objects;
create policy "conteudo: aberto ou Pro" on storage.objects for select to authenticated
  using (bucket_id = 'conteudo' and public.pode_ler_arquivo(name));

-- =====================================================================
-- 11. Planos do plano de negócio (fora do ar até o fundador publicar)
-- =====================================================================
insert into public.produtos (slug, tipo, titulo, subtitulo, da_pro, preco_centavos, parcelas_max, prazo_acesso_dias, vagas, ordem, publicado)
values
  ('pro-fundador', 'plano', 'EB Pro · lote de fundador', '100 vagas, preço travado na renovação', true, 19900, 1, 365, 100, 1, false),
  ('pro-anual',    'plano', 'EB Pro · anual',            'Um ano de Pro, à vista',                 true, 24900, 1, 365, null, 2, false)
on conflict (slug) do nothing;
