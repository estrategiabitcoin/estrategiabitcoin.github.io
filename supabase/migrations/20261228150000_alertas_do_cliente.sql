-- Alertas à escolha do cliente (decisão do fundador em 28/12/2026, 09h33): lista pronta para ligar, alerta próprio
-- (métrica + acima, abaixo ou cruza + valor + uma vez ou sempre) e limite por plano: Grátis 1, Essencial 10, Pro 100.
-- Regra única: um alerta por fechamento do dia (21h de Brasília), só quando o valor CRUZA o limite escolhido; ficar do mesmo
-- lado não repete aviso. As métricas do Pro só valem para quem tem o Pro (o mesmo selo da página de Gráficos).
-- Os alertas da Escala (zona e custos) seguem automáticos no Essencial e no Pro e não contam no limite.
-- Quem envia é a função alertas, modo "clientes": um e-mail por pessoa por dia, e a conversa direta no Telegram.
-- Depende de 20261228140000_telegram_pessoal.sql.

create table if not exists public.alertas_metricas (
  chave     text primary key,
  nome      text not null,
  selo      text not null check (selo in ('gratis','pro')),
  grupo     text not null,
  ordem     smallint not null,
  series    text[] not null,                    -- séries do bitview_diario de que depende
  media     smallint not null default 1,        -- média de N dias (métrica que balança muito)
  escala    double precision not null default 1,
  formato   text not null check (formato in ('num','pct','usd','brl','usdmi')),
  casas     smallint not null default 2,
  semanal   boolean not null default false,
  pagina    text not null,                      -- ?m= da página de Gráficos
  texto     text not null,
  ultimo_v  double precision,                   -- valor do último fechamento, para a página (atualizar_modelos_alerta)
  ultimo_dia date
);
create table if not exists public.alertas_modelos (
  slug      text primary key,
  ordem     smallint not null,
  metrica   text not null references public.alertas_metricas(chave) on update cascade,
  condicao  text not null check (condicao in ('acima','abaixo','cruza')),
  valor     double precision not null,
  titulo    text not null,
  texto     text not null,
  sinal     text not null check (sinal in ('fundo','topo','tendencia')),
  incluido  boolean not null default false,     -- já vem automático no Essencial e no Pro (Escala de Richter)
  vezes_5a  integer,
  ultima_vez date
);
create table if not exists public.alertas_cliente (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  metrica      text not null references public.alertas_metricas(chave) on update cascade,
  condicao     text not null check (condicao in ('acima','abaixo','cruza')),
  valor        double precision not null,
  recorrente   boolean not null default true,
  ativo        boolean not null default true,
  modelo       text references public.alertas_modelos(slug) on delete set null on update cascade,
  lado         text not null check (lado in ('acima','abaixo')),
  valor_visto  double precision not null,
  visto_ate    date not null,
  disparos     integer not null default 0,
  ultimo_em    date,
  criado_em    timestamptz not null default now(),
  unique (user_id, metrica, condicao, valor)
);
create index if not exists alertas_cliente_metrica_idx on public.alertas_cliente (metrica) where ativo;
create table if not exists public.alertas_cliente_avisos (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  alerta_id    bigint references public.alertas_cliente(id) on delete set null,
  dia          date not null,
  titulo       text not null,
  texto        text not null,
  pagina       text,
  criado_em    timestamptz not null default now(),
  email_em     timestamptz,
  telegram_em  timestamptz
);
create index if not exists alertas_cliente_avisos_user_idx on public.alertas_cliente_avisos (user_id, id desc);
create index if not exists alertas_cliente_avisos_novos_idx on public.alertas_cliente_avisos (criado_em desc);
alter table public.alertas_metricas enable row level security;
alter table public.alertas_modelos enable row level security;
alter table public.alertas_cliente enable row level security;
alter table public.alertas_cliente_avisos enable row level security;
revoke all on table public.alertas_metricas, public.alertas_modelos, public.alertas_cliente, public.alertas_cliente_avisos from anon, authenticated;
comment on table public.alertas_cliente is 'Alertas criados pelos clientes. lado/valor_visto/visto_ate = situação no último fechamento avaliado.';

insert into public.alertas_metricas (chave, nome, selo, grupo, ordem, series, media, escala, formato, casas, semanal, pagina, texto) values
  ('preco',       'Preço do bitcoin',                       'gratis','Preço e tendência', 10,'{preco}',            1,  1,'usd',  0,false,'velas',       'Preço de fechamento do dia, em dólar.'),
  ('preco_brl',   'Bitcoin em reais',                       'gratis','Preço e tendência', 20,'{preco,ptax}',       1,  1,'brl',  0,false,'btc-brl',     'Preço de fechamento em dólar vezes a PTAX de venda do Banco Central.'),
  ('queda',       'Queda desde a máxima histórica',         'gratis','Preço e tendência', 30,'{preco}',            1,  1,'pct',  1,false,'queda',       'Quanto o preço está abaixo do maior fechamento até hoje. 50% quer dizer metade da máxima.'),
  ('var30',       'Variação em 30 dias',                    'gratis','Preço e tendência', 40,'{preco}',            1,  1,'pct',  1,false,'retornos',    'Quanto o preço subiu ou caiu nos últimos 30 dias. Queda é número negativo.'),
  ('mayer',       'Múltiplo de Mayer',                      'gratis','Preço e tendência', 50,'{preco}',            1,  1,'num',  2,false,'mayer',       'Preço dividido pela média de 200 dias. Em 1, o preço está em cima da média.'),
  ('sobre_200s',  'Preço sobre a média de 200 semanas',     'gratis','Preço e tendência', 60,'{preco}',            1,  1,'num',  2,false,'mm200s',      'Preço dividido pela média de quatro anos. Em 1, o preço encostou nela.'),
  ('pi',          'Pi Cycle Top',                           'gratis','Preço e tendência', 70,'{preco}',            1,  1,'num',  2,false,'pi',          'Média de 111 dias dividida pelo dobro da média de 350 dias. O cruzamento é em 1.'),
  ('rsi',         'RSI semanal',                            'gratis','Preço e tendência', 80,'{preco}',            1,  1,'num',  0,true, 'rsi',         'Força relativa de 14 semanas. Muda uma vez por semana, no fechamento de domingo.'),
  ('mvrv',        'MVRV',                                   'gratis','Valor e lucro',    110,'{mvrv}',             1,  1,'num',  2,false,'mvrv',        'Preço dividido pelo custo médio da rede. Abaixo de 1: acumulação. Acima de 3: euforia.'),
  ('nupl',        'NUPL (lucro não realizado)',             'gratis','Valor e lucro',    120,'{nupl}',             1,100,'pct',  1,false,'nupl',        'Lucro ou prejuízo ainda não realizado, em % do valor de mercado.'),
  ('sopr',        'SOPR, média de 7 dias',                  'gratis','Valor e lucro',    130,'{sopr}',             7,  1,'num',  3,false,'sopr',        'Preço de venda dividido pelo de compra das moedas gastas. Abaixo de 1, quem vende sai no prejuízo.'),
  ('sth_sopr',    'SOPR de curto prazo, média de 7 dias',   'gratis','Valor e lucro',    140,'{sth_sopr}',         7,  1,'num',  3,false,'sopr-coortes','O SOPR de quem comprou há menos de 155 dias.'),
  ('lth_sopr',    'SOPR de longo prazo, média de 7 dias',   'gratis','Valor e lucro',    150,'{lth_sopr}',         7,  1,'num',  2,false,'sopr-coortes','O SOPR de quem segura há 155 dias ou mais.'),
  ('nrpl',        'Resultado líquido realizado, média de 30 dias','gratis','Valor e lucro',160,'{nrpl}',           30,  1,'usdmi',0,false,'nrpl',        'Lucro menos prejuízo realizado por dia, em milhões de dólares.'),
  ('nvt',         'NVT Signal',                             'gratis','Valor e lucro',    170,'{nvt_sinal}',        1,  1,'num',  1,false,'nvt',         'Valor da rede dividido pela média de 90 dias do volume transferido.'),
  ('puell',       'Puell Multiple, média de 7 dias',        'gratis','Mineração e câmbio',210,'{puell}',           7,  1,'num',  2,false,'puell',       'Receita diária dos mineradores contra a média do último ano.'),
  ('hash_ribbons','Hash Ribbons',                           'gratis','Mineração e câmbio',220,'{hashrate}',        1,  1,'num',  3,false,'hashrate',    'Média de 30 dias do hashrate dividida pela de 60. Abaixo de 1, os mineradores estão sob pressão.'),
  ('hashprice',   'Hash price, média de 7 dias',            'gratis','Mineração e câmbio',230,'{hashprice}',       7,  1,'usd',  1,false,'hashprice',   'Quanto um petahash por segundo rende por dia, em dólar.'),
  ('dolar',       'Dólar (PTAX)',                           'gratis','Mineração e câmbio',240,'{ptax}',            1,  1,'brl',  2,false,'dolar',       'Reais por dólar, PTAX de venda do Banco Central. Só em dia útil.'),
  ('mvrv_z',      'MVRV Z-Score',                           'pro',   'Só no EB Pro',     310,'{mvrv_z}',           1,  1,'num',  2,false,'zscore',      'Distância entre valor de mercado e valor realizado, em desvios-padrão.'),
  ('sth_mvrv',    'MVRV de curto prazo',                    'pro',   'Só no EB Pro',     320,'{sth_mvrv}',         1,  1,'num',  2,false,'sth-mvrv',    'Preço dividido pelo custo médio de quem comprou nos últimos 155 dias.'),
  ('lth_mvrv',    'MVRV de longo prazo',                    'pro',   'Só no EB Pro',     330,'{lth_mvrv}',         1,  1,'num',  2,false,'lth-mvrv',    'Preço dividido pelo custo médio de quem segura há 155 dias ou mais.'),
  ('lucro',       'Oferta em lucro',                        'pro',   'Só no EB Pro',     340,'{lucro}',            1,  1,'pct',  1,false,'lucro',       'Parte do bitcoin em circulação comprada abaixo do preço de hoje.'),
  ('lp_razao',    'Razão lucro/prejuízo, média de 30 dias', 'pro',   'Só no EB Pro',     350,'{lp_razao}',        30,  1,'num',  2,false,'lp-razao',    'Quantas vezes o lucro realizado supera o prejuízo realizado.'),
  ('reserve_risk','Reserve Risk',                           'pro',   'Só no EB Pro',     360,'{reserve_risk}',     1,  1,'num',  4,false,'reserve-risk','O preço contra a convicção dos holders de longo prazo.'),
  ('rhodl',       'RHODL Ratio',                            'pro',   'Só no EB Pro',     370,'{rhodl}',            1,  1,'num',  0,false,'rhodl',       'Valor realizado das moedas de 1 semana contra o das de 1 a 2 anos.')
on conflict (chave) do update set nome = excluded.nome, selo = excluded.selo, grupo = excluded.grupo, ordem = excluded.ordem, series = excluded.series,
  media = excluded.media, escala = excluded.escala, formato = excluded.formato, casas = excluded.casas, semanal = excluded.semanal, pagina = excluded.pagina, texto = excluded.texto;

insert into public.alertas_modelos (slug, ordem, metrica, condicao, valor, titulo, texto, sinal, incluido) values
  ('mvrv-abaixo-1',     10,'mvrv',        'abaixo', 1,   'Zona de acumulação: MVRV abaixo de 1',            'O preço caiu abaixo do custo médio da rede. É a zona de acumulação da Escala de Richter.', 'fundo', true),
  ('mm200s-abaixo',     20,'sobre_200s',  'abaixo', 1,   'Preço abaixo da média de 200 semanas',            'Nos fundos de ciclo, o preço encostou nessa média ou passou por baixo dela.', 'fundo', false),
  ('mayer-abaixo-08',   30,'mayer',       'abaixo', 0.8, 'Mayer abaixo de 0,8',                             'O preço ficou historicamente barato para a tendência de 200 dias.', 'fundo', false),
  ('nupl-abaixo-0',     40,'nupl',        'abaixo', 0,   'Capitulação: NUPL abaixo de zero',                'A rede inteira, somada, está no prejuízo.', 'fundo', false),
  ('rsi-abaixo-30',     50,'rsi',         'abaixo', 30,  'RSI semanal abaixo de 30',                        'A queda foi rápida demais para o ritmo recente. É raro no gráfico semanal.', 'fundo', false),
  ('puell-abaixo-05',   60,'puell',       'abaixo', 0.5, 'Mineradores espremidos: Puell abaixo de 0,5',     'A receita dos mineradores caiu à metade da média do ano, o que costuma aparecer perto de fundos.', 'fundo', false),
  ('lth-sopr-abaixo-1', 70,'lth_sopr',    'abaixo', 1,   'Longo prazo vendendo no prejuízo',                'Quem segura há mais de 155 dias passou a vender abaixo do que pagou. Costuma aparecer nas quedas longas.', 'fundo', false),
  ('queda-50',          80,'queda',       'acima',  50,  'Queda de 50% desde a máxima',                     'O preço ficou pela metade da máxima histórica.', 'fundo', false),
  ('hash-recupera',     90,'hash_ribbons','acima',  1,   'Hash Ribbons: mineradores se recuperando',        'O hashrate voltou a crescer depois de uma capitulação dos mineradores.', 'fundo', false),
  ('mvrv-acima-3',     110,'mvrv',        'acima',  3,   'Zona de euforia: MVRV acima de 3',                'O preço passou de três vezes o custo médio da rede. É a zona de euforia da Escala de Richter.', 'topo', true),
  ('pi-topo',          120,'pi',          'acima',  1,   'Pi Cycle Top: as médias cruzaram',                'A média de 111 dias passou o dobro da de 350. Marcou topos de ciclos passados com poucos dias de diferença.', 'topo', false),
  ('mayer-acima-24',   130,'mayer',       'acima',  2.4, 'Mayer acima de 2,4',                              'O preço ficou esticado para a tendência de 200 dias.', 'topo', false),
  ('nupl-acima-75',    140,'nupl',        'acima',  75,  'Euforia: NUPL acima de 75%',                      'Três quartos do valor de mercado são lucro ainda não realizado.', 'topo', false),
  ('rsi-acima-70',     150,'rsi',         'acima',  70,  'RSI semanal acima de 70',                         'A alta foi rápida demais para o ritmo recente.', 'topo', false),
  ('puell-acima-4',    160,'puell',       'acima',  4,   'Mineradores com receita folgada: Puell acima de 4','A receita dos mineradores passou de quatro vezes a média do ano.', 'topo', false),
  ('mm200d-cruza',     210,'mayer',       'cruza',  1,   'Preço cruza a média de 200 dias',                 'A média de 200 dias é a linha mais usada para separar tendência de alta e de baixa.', 'tendencia', false),
  ('sopr-cruza-1',     220,'sopr',        'cruza',  1,   'SOPR cruza 1',                                    'Muda o lado de quem vende: acima de 1 sai no lucro, abaixo sai no prejuízo.', 'tendencia', false),
  ('nrpl-cruza-0',     230,'nrpl',        'cruza',  0,   'Rede troca lucro por prejuízo',                   'O resultado realizado de 30 dias mudou de sinal.', 'tendencia', false),
  ('hash-capitula',    240,'hash_ribbons','abaixo', 1,   'Hash Ribbons: mineradores sob pressão',           'Máquinas estão sendo desligadas: a média de 30 dias do hashrate caiu abaixo da de 60.', 'tendencia', false),
  ('z-abaixo-0',       310,'mvrv_z',      'abaixo', 0,   'MVRV Z-Score abaixo de zero',                     'Marcou os fundos de ciclo.', 'fundo', false),
  ('lucro-abaixo-50',  320,'lucro',       'abaixo', 50,  'Menos da metade da oferta no lucro',              'A maior parte do bitcoin em circulação está no prejuízo.', 'fundo', false),
  ('lp-acima-1',       330,'lp_razao',    'acima',  1,   'Lucro volta a superar o prejuízo',                'O retorno para cima de 1 costuma confirmar a saída de um fundo.', 'fundo', false),
  ('z-acima-7',        340,'mvrv_z',      'acima',  7,   'MVRV Z-Score acima de 7',                         'Marcou topos de ciclos passados.', 'topo', false),
  ('sth-mvrv-acima-15',350,'sth_mvrv',    'acima',  1.5, 'Curto prazo com lucro alto: MVRV acima de 1,5',   'Quem comprou há pouco está com 50% de lucro na média e tende a realizar.', 'topo', false),
  ('lucro-acima-95',   360,'lucro',       'acima',  95,  'Quase toda a oferta no lucro',                    'Mais de 95% do bitcoin em circulação está no lucro: mercado aquecido.', 'topo', false)
on conflict (slug) do update set ordem = excluded.ordem, metrica = excluded.metrica, condicao = excluded.condicao, valor = excluded.valor,
  titulo = excluded.titulo, texto = excluded.texto, sinal = excluded.sinal, incluido = excluded.incluido;

-- ---------- Valores ----------
-- Série de uma métrica, um valor por dia (ou por semana, no RSI), de p_desde a p_ate.
create or replace function public._alerta_serie(p_chave text, p_desde date, p_ate date)
returns table (dia date, v double precision) language plpgsql stable security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare m public.alertas_metricas; v_ini date;
begin
  select * into m from public.alertas_metricas where chave = p_chave;
  if not found then return; end if;
  if p_chave = 'preco_brl' then
    return query select b.dia, b.v * d.v from public.bitview_diario b
      cross join lateral (select x.v from public.bitview_diario x where x.chave = 'ptax' and x.dia <= b.dia and x.dia > b.dia - 15 order by x.dia desc limit 1) d
      where b.chave = 'preco' and b.dia between p_desde and p_ate order by b.dia;
  elsif p_chave = 'dolar' then
    return query select b.dia, b.v from public.bitview_diario b where b.chave = 'ptax' and b.dia between p_desde and p_ate order by b.dia;
  elsif p_chave = 'rsi' then
    return query select b.dia, b.v from public.bitview_diario b where b.chave = 'ta_rsi' and b.dia between p_desde and p_ate order by b.dia;
  elsif p_chave = 'queda' then
    return query select t.dia, t.q from (select b.dia, (1 - b.v / max(b.v) over (order by b.dia)) * 100 q from public.bitview_diario b
      where b.chave = 'preco' and b.v > 0 and b.dia <= p_ate) t where t.dia >= p_desde order by t.dia;
  elsif p_chave = 'var30' then
    return query select b.dia, (b.v / a.v - 1) * 100 from public.bitview_diario b
      join public.bitview_diario a on a.chave = 'preco' and a.dia = b.dia - 30 and a.v > 0
      where b.chave = 'preco' and b.dia between p_desde and p_ate order by b.dia;
  elsif p_chave in ('mayer','sobre_200s','pi') then
    v_ini := p_desde - (case p_chave when 'mayer' then 200 when 'sobre_200s' then 1400 else 350 end);
    return query select t.dia, case p_chave when 'mayer' then t.p / t.m200 when 'sobre_200s' then t.p / t.m1400 else t.m111 / (2 * t.m350) end
      from (select b.dia, b.v p, avg(b.v) over (order by b.dia rows 199 preceding) m200, avg(b.v) over (order by b.dia rows 1399 preceding) m1400,
                   avg(b.v) over (order by b.dia rows 110 preceding) m111, avg(b.v) over (order by b.dia rows 349 preceding) m350, count(*) over (order by b.dia) n
            from public.bitview_diario b where b.chave = 'preco' and b.v > 0 and b.dia between v_ini and p_ate) t
      where t.dia >= p_desde and t.n >= (case p_chave when 'mayer' then 200 when 'sobre_200s' then 1400 else 350 end) order by t.dia;
  elsif p_chave = 'hash_ribbons' then
    return query select t.dia, t.m30 / nullif(t.m60, 0) from (select b.dia, avg(b.v) over (order by b.dia rows 29 preceding) m30, avg(b.v) over (order by b.dia rows 59 preceding) m60
      from public.bitview_diario b where b.chave = 'hashrate' and b.dia between p_desde - 62 and p_ate) t where t.dia >= p_desde order by t.dia;
  else
    return query select t.dia, t.x * m.escala from (select b.dia, avg(b.v) over (order by b.dia rows between (m.media - 1) preceding and current row) x
      from public.bitview_diario b where b.chave = m.series[1] and b.dia between p_desde - m.media - 5 and p_ate) t where t.dia >= p_desde order by t.dia;
  end if;
end $$;

create or replace function public._alerta_ponto(p_chave text, p_ate date default null)
returns table (dia date, v double precision) language sql stable security definer set search_path = public, pg_temp as $$
  select s.dia, s.v from public._alerta_serie(p_chave, coalesce(p_ate, (now() at time zone 'utc')::date - 1) - 14, coalesce(p_ate, (now() at time zone 'utc')::date - 1)) s
  where s.v is not null order by s.dia desc limit 1;
$$;

create or replace function public._alerta_fmt(p_formato text, p_casas integer, p_v double precision)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case when p_v is null then '–' else
    (case when round(p_v::numeric, p_casas) < 0 then '−' else '' end) ||
    (case p_formato when 'usd' then 'US$ ' when 'usdmi' then 'US$ ' when 'brl' then 'R$ ' else '' end) ||
    translate(to_char(abs(round(p_v::numeric, p_casas)), 'FM999,999,999,990' || case when p_casas > 0 then '.' || repeat('0', p_casas) else '' end), ',.', '.,') ||
    (case p_formato when 'pct' then '%' when 'usdmi' then ' milhões' else '' end) end;
$$;
-- O limite aparece como a pessoa escreveu: só as casas que ela usou ("1", "0,8", "60.000").
create or replace function public._alerta_fmt_limite(p_formato text, p_v double precision)
returns text language sql immutable set search_path = public, pg_temp as $$
  select public._alerta_fmt(p_formato, least(coalesce(scale(trim_scale(p_v::numeric)), 0), 6), p_v);
$$;

-- ---------- Planos ----------
create or replace function public._plano(p_user uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_user is null then null when public._pro_ate(p_user) is not null then 'pro'
              when public._essencial_ate(p_user) is not null then 'essencial' else 'gratis' end;
$$;
create or replace function public._limite_alertas(p_plano text)
returns integer language sql immutable set search_path = public, pg_temp as $$
  select case p_plano when 'pro' then 100 when 'essencial' then 10 else 1 end;
$$;
-- Alertas que valem hoje: ligados, com métrica do plano e dentro do limite (os mais antigos primeiro).
create or replace function public._alertas_valendo(p_user uuid default null)
returns table (id bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select t.id from (
    select a.id, row_number() over (partition by a.user_id order by a.id) n, public._limite_alertas(p.plano) lim
    from public.alertas_cliente a
    join public.alertas_metricas m on m.chave = a.metrica
    join (select u.user_id, public._plano(u.user_id) plano from (select distinct c.user_id from public.alertas_cliente c where c.ativo and (p_user is null or c.user_id = p_user)) u) p on p.user_id = a.user_id
    where a.ativo and (m.selo = 'gratis' or p.plano = 'pro')) t
  where t.n <= t.lim;
$$;

-- ---------- Avaliação, uma vez por fechamento ----------
create or replace function public.avaliar_alertas_cliente(p_ate date default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dia date := coalesce(p_ate, (now() at time zone 'utc')::date - 1);
        m record; a record; v_p record; v_lado text; v_n integer := 0; v_falta text[] := '{}'; v_tit text; v_txt text; v_mod public.alertas_modelos;
begin
  create temp table if not exists _valendo (id bigint primary key) on commit drop;
  truncate _valendo;
  insert into _valendo select v.id from public._alertas_valendo() v;
  for m in select mt.* from public.alertas_metricas mt where exists (select 1 from public.alertas_cliente c join _valendo v on v.id = c.id where c.metrica = mt.chave) order by mt.ordem loop
    -- só vale o valor colhido depois do fim do dia: a série já tem o dia seguinte. A PTAX não tem fim de semana e fica fora da conferência.
    if exists (select 1 from unnest(m.series) s where s <> 'ptax' and not exists (select 1 from public.bitview_diario b where b.chave = s and b.dia > v_dia)) then
      v_falta := v_falta || m.chave; continue;
    end if;
    select * into v_p from public._alerta_ponto(m.chave, v_dia);
    if v_p.dia is null then v_falta := v_falta || m.chave; continue; end if;
    for a in select c.* from public.alertas_cliente c join _valendo v on v.id = c.id where c.metrica = m.chave and c.visto_ate < v_p.dia for update of c loop
      v_lado := case when v_p.v >= a.valor then 'acima' else 'abaixo' end;
      -- alerta que ficou muito tempo parado (plano vencido, por exemplo): só atualiza a situação, sem avisar de um cruzamento antigo
      if v_lado <> a.lado and (a.condicao = 'cruza' or a.condicao = v_lado) and a.visto_ate >= v_p.dia - (case when m.semanal then 15 else 8 end) then
        select * into v_mod from public.alertas_modelos where slug = a.modelo;
        v_tit := coalesce(v_mod.titulo, format('%s %s de %s', m.nome, v_lado, public._alerta_fmt_limite(m.formato, a.valor)));
        v_txt := format('%s: %s no fechamento de %s, %s de %s. Antes estava em %s.%s', m.nome, public._alerta_fmt(m.formato, m.casas, v_p.v), to_char(v_p.dia, 'DD/MM'),
                        v_lado, public._alerta_fmt_limite(m.formato, a.valor), public._alerta_fmt(m.formato, m.casas, a.valor_visto), coalesce(' ' || v_mod.texto, ''));
        insert into public.alertas_cliente_avisos (user_id, alerta_id, dia, titulo, texto, pagina) values (a.user_id, a.id, v_p.dia, v_tit, v_txt, m.pagina);
        update public.alertas_cliente set disparos = disparos + 1, ultimo_em = v_p.dia, ativo = recorrente where id = a.id;
        v_n := v_n + 1;
      end if;
      update public.alertas_cliente set lado = v_lado, valor_visto = v_p.v, visto_ate = v_p.dia where id = a.id;
    end loop;
  end loop;
  return jsonb_build_object('dia', v_dia, 'avisos', v_n, 'sem_dado', to_jsonb(v_falta));
end $$;

-- Valor do dia de cada métrica e o histórico de cada alerta pronto (quantas vezes disparou em 5 anos e a última), para a página.
create or replace function public.atualizar_modelos_alerta(p_ate date default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dia date := coalesce(p_ate, (now() at time zone 'utc')::date - 1); r record;
begin
  update public.alertas_metricas m set ultimo_v = p.v, ultimo_dia = p.dia
  from (select x.chave, pt.dia, pt.v from public.alertas_metricas x cross join lateral public._alerta_ponto(x.chave, v_dia) pt) p where p.chave = m.chave;
  for r in select mo.slug, count(*) filter (where c.cruzou) n, max(c.dia) filter (where c.cruzou) ult
           from public.alertas_modelos mo
           cross join lateral (select s.dia, (s.v >= mo.valor) <> lag(s.v >= mo.valor) over (order by s.dia)
                                 and (mo.condicao = 'cruza' or (mo.condicao = 'acima') = (s.v >= mo.valor)) cruzou
                               from public._alerta_serie(mo.metrica, v_dia - 1826, v_dia) s where s.v is not null) c
           group by mo.slug loop
    update public.alertas_modelos set vezes_5a = r.n, ultima_vez = r.ult where slug = r.slug;
  end loop;
end $$;

-- ---------- Página /alertas/ ----------
create or replace function public.alertas_catalogo()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_plano text := public._plano(auth.uid()); v_pro boolean := coalesce(public._plano(auth.uid()) = 'pro', false);
begin
  return jsonb_build_object(
    'metricas', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'selo', selo, 'grupo', grupo, 'formato', formato, 'casas', casas, 'semanal', semanal,
        'pagina', pagina, 'texto', texto, 'valor', case when selo = 'gratis' or v_pro then ultimo_v end, 'dia', case when selo = 'gratis' or v_pro then ultimo_dia end) order by ordem) from public.alertas_metricas),
    -- a data do último disparo de um alerta do Pro conta algo da métrica fechada: só o Pro vê
    'modelos', (select jsonb_agg(jsonb_build_object('slug', mo.slug, 'metrica', mo.metrica, 'condicao', mo.condicao, 'valor', mo.valor, 'titulo', mo.titulo, 'texto', mo.texto,
        'sinal', mo.sinal, 'selo', me.selo, 'incluido', mo.incluido, 'vezes_5a', mo.vezes_5a, 'ultima_vez', case when me.selo = 'gratis' or v_pro then mo.ultima_vez end) order by mo.ordem)
        from public.alertas_modelos mo join public.alertas_metricas me on me.chave = mo.metrica));
end $$;

create or replace function public.meus_alertas_cliente()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_plano text; pr public.profiles;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  v_plano := public._plano(v_uid);
  select * into pr from public.profiles where id = v_uid;
  return jsonb_build_object('plano', v_plano, 'limite', public._limite_alertas(v_plano),
    'usados', (select count(*) from public.alertas_cliente where user_id = v_uid and ativo),
    'alertas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'metrica', a.metrica, 'condicao', a.condicao, 'valor', a.valor, 'recorrente', a.recorrente, 'ativo', a.ativo,
        'valendo', a.id in (select v.id from public._alertas_valendo(v_uid) v), 'modelo', a.modelo, 'disparos', a.disparos, 'ultimo_em', a.ultimo_em) order by a.id desc)
        from public.alertas_cliente a where a.user_id = v_uid), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('dia', t.dia, 'titulo', t.titulo, 'texto', t.texto, 'pagina', t.pagina) order by t.id desc)
        from (select * from public.alertas_cliente_avisos where user_id = v_uid order by id desc limit 10) t), '[]'::jsonb),
    'canais', jsonb_build_object('email', coalesce((pr.alertas->>'meus_email')::boolean, true), 'endereco', pr.email,
        'telegram', coalesce((pr.alertas->>'meus_telegram')::boolean, true), 'telegram_ligado', pr.telegram_chat_id is not null,
        'telegram_disponivel', exists (select 1 from public.alertas_config where chave = 'tg_bot')));
end $$;

create or replace function public.criar_alerta(p_modelo text default null, p_metrica text default null, p_condicao text default null, p_valor double precision default null, p_recorrente boolean default true)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_plano text; m public.alertas_metricas; mo public.alertas_modelos; v_p record; v_met text := p_metrica; v_con text := p_condicao; v_val double precision := p_valor;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('alertas:' || v_uid::text));   -- dois cliques seguidos não passam do limite
  v_plano := public._plano(v_uid);
  if p_modelo is not null then
    select * into mo from public.alertas_modelos where slug = p_modelo;
    if not found then raise exception 'modelo_invalido' using errcode = '22023'; end if;
    if mo.incluido and v_plano <> 'gratis' then raise exception 'ja_incluido' using errcode = '22023'; end if;
    v_met := mo.metrica; v_con := mo.condicao; v_val := mo.valor;
  end if;
  select * into m from public.alertas_metricas where chave = v_met;
  if not found then raise exception 'metrica_invalida' using errcode = '22023'; end if;
  if m.selo = 'pro' and v_plano <> 'pro' then raise exception 'so_membros_pro' using errcode = '42501'; end if;
  if v_con is null or v_con not in ('acima','abaixo','cruza') then raise exception 'condicao_invalida' using errcode = '22023'; end if;
  if v_val is null or v_val = 'NaN' or abs(v_val) > 1e9 then raise exception 'valor_invalido' using errcode = '22023'; end if;
  v_val := round(v_val::numeric, 6)::double precision;
  if exists (select 1 from public.alertas_cliente where user_id = v_uid and metrica = v_met and condicao = v_con and valor = v_val and ativo) then raise exception 'alerta_repetido' using errcode = '22023'; end if;
  if (select count(*) from public.alertas_cliente where user_id = v_uid and ativo) >= public._limite_alertas(v_plano) then raise exception 'limite_do_plano' using errcode = '22023'; end if;
  if (select count(*) from public.alertas_cliente where user_id = v_uid) >= 300 then raise exception 'muitos_alertas' using errcode = '22023'; end if;
  select * into v_p from public._alerta_ponto(v_met);
  if v_p.dia is null then raise exception 'sem_dado' using errcode = '22023'; end if;
  insert into public.alertas_cliente (user_id, metrica, condicao, valor, recorrente, modelo, lado, valor_visto, visto_ate)
  values (v_uid, v_met, v_con, v_val, coalesce(p_recorrente, true), mo.slug, case when v_p.v >= v_val then 'acima' else 'abaixo' end, v_p.v, v_p.dia)
  on conflict (user_id, metrica, condicao, valor) do update set ativo = true, recorrente = excluded.recorrente, modelo = coalesce(excluded.modelo, alertas_cliente.modelo),
    lado = excluded.lado, valor_visto = excluded.valor_visto, visto_ate = excluded.visto_ate;
  return public.meus_alertas_cliente();
end $$;

create or replace function public.mudar_alerta(p_id bigint, p_ativo boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); a public.alertas_cliente;
begin
  if v_uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select * into a from public.alertas_cliente where id = p_id and user_id = v_uid;
  if not found then raise exception 'alerta_nao_encontrado' using errcode = '22023'; end if;
  if p_ativo and not a.ativo then return public.criar_alerta(null, a.metrica, a.condicao, a.valor, a.recorrente); end if;
  if not p_ativo then update public.alertas_cliente set ativo = false where id = p_id and user_id = v_uid; end if;
  return public.meus_alertas_cliente();
end $$;

create or replace function public.apagar_alerta(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  delete from public.alertas_cliente where id = p_id and user_id = auth.uid();
  return public.meus_alertas_cliente();
end $$;

create or replace function public.salvar_canais_alerta(p_email boolean default null, p_telegram boolean default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  update public.profiles set alertas = coalesce(alertas, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('meus_email', p_email, 'meus_telegram', p_telegram)), updated_at = now() where id = auth.uid();
  return public.meus_alertas_cliente();
end $$;

-- ---------- Envio (só a função alertas, service_role) ----------
-- Uma linha por pessoa, com o que falta enviar das últimas 36 horas. O plano grátis do Resend manda 100 e-mails por dia, somados aos
-- links de login: email_teto_dia (padrão 60) segura os alertas do cliente, com o Pro e o Essencial na frente. O que passar fica para o dia seguinte.
create or replace function public.avisos_a_enviar()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_teto integer := coalesce((select valor::integer from public.alertas_config where chave = 'email_teto_dia' and valor ~ '^\d{1,6}$'), 60);
begin
  v_teto := greatest(0, v_teto - (select count(distinct user_id) from public.alertas_cliente_avisos where email_em > now() - interval '20 hours'))::integer;
  return coalesce((
    with p as (
      select a.user_id, pr.email, pr.telegram_chat_id chat, public._plano(a.user_id) plano,
             jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'pagina', a.pagina) order by a.id) filter (where a.email_em is null and coalesce((pr.alertas->>'meus_email')::boolean, true)) em,
             jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'pagina', a.pagina) order by a.id) filter (where a.telegram_em is null and pr.telegram_chat_id is not null and coalesce((pr.alertas->>'meus_telegram')::boolean, true)) tg,
             min(a.id) primeiro
      from public.alertas_cliente_avisos a join public.profiles pr on pr.id = a.user_id
      where a.criado_em > now() - interval '36 hours' and (a.email_em is null or a.telegram_em is null)
      group by a.user_id, pr.email, pr.telegram_chat_id, pr.alertas),
    q as (select p.*, count(*) filter (where em is not null) over (order by case plano when 'pro' then 1 when 'essencial' then 2 else 3 end, primeiro rows unbounded preceding) n from p)
    select jsonb_agg(jsonb_build_object('email', case when em is not null and n <= v_teto then email end, 'email_avisos', case when n <= v_teto then em end,
                                        'adiado', em is not null and n > v_teto, 'chat', case when tg is not null then chat::text end, 'telegram_avisos', tg) order by n, primeiro)
    from q where em is not null or tg is not null), '[]'::jsonb);
end $$;
create or replace function public.avisos_enviados(p_ids bigint[], p_canal text)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.alertas_cliente_avisos set email_em = case when p_canal = 'email' then now() else email_em end,
    telegram_em = case when p_canal = 'telegram' then now() else telegram_em end where id = any(p_ids);
$$;

-- ---------- Rotina do fechamento (pg_cron) ----------
create or replace function public._alertas_clientes()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dia date := (now() at time zone 'utc')::date - 1; v_series text[]; v_res jsonb; v_env jsonb;
begin
  if exists (select 1 from public.alertas_config where chave = 'clientes_dia' and valor = v_dia::text) then return '{"situacao":"ja_feito"}'::jsonb; end if;
  select array_agg(distinct s) into v_series from public.alertas_metricas m, unnest(m.series) s where s <> 'ptax';
  perform public.coletar_bitview(3, v_series, false);
  perform public.calcular_tecnicos();
  v_res := public.avaliar_alertas_cliente(v_dia);
  perform public.atualizar_modelos_alerta(v_dia);
  v_env := public._chamar_alertas('clientes');
  if v_res->'sem_dado' = '[]'::jsonb and coalesce((v_env->'resposta'->>'ok')::boolean, false) then perform public.alertas_config_gravar('clientes_dia', v_dia::text); end if;
  return v_res || jsonb_build_object('envio', v_env->'resposta');
end $$;

revoke all on function public._alerta_serie(text, date, date), public._alerta_ponto(text, date), public._alerta_fmt(text, integer, double precision), public._alerta_fmt_limite(text, double precision),
  public._plano(uuid), public._limite_alertas(text), public._alertas_valendo(uuid), public.avaliar_alertas_cliente(date), public.atualizar_modelos_alerta(date),
  public.avisos_a_enviar(), public.avisos_enviados(bigint[], text), public._alertas_clientes() from public, anon, authenticated;
grant execute on function public.avisos_a_enviar(), public.avisos_enviados(bigint[], text) to service_role;
revoke all on function public.alertas_catalogo() from public;
grant execute on function public.alertas_catalogo() to anon, authenticated;
revoke all on function public.meus_alertas_cliente(), public.criar_alerta(text, text, text, double precision, boolean), public.mudar_alerta(bigint, boolean),
  public.apagar_alerta(bigint), public.salvar_canais_alerta(boolean, boolean) from public, anon;
grant execute on function public.meus_alertas_cliente(), public.criar_alerta(text, text, text, double precision, boolean), public.mudar_alerta(bigint, boolean),
  public.apagar_alerta(bigint), public.salvar_canais_alerta(boolean, boolean) to authenticated;

select public.atualizar_modelos_alerta();
select cron.unschedule(jobid) from cron.job where jobname = 'eb-alertas-clientes';
select cron.schedule('eb-alertas-clientes', '25,55 0,1 * * *', $$select public._alertas_clientes()$$);
