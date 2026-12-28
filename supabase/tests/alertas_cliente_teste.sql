-- Testes dos alertas à escolha do cliente. Rodar num banco com as migrações; termina em "TESTES_OK n" (exceção de propósito, desfaz tudo).
do $$
declare n int := 0; g uuid := gen_random_uuid(); e uuid := gen_random_uuid(); p uuid := gen_random_uuid(); j jsonb; v int; d date := date '2030-03-10'; r record; i int; cod text;
begin
  insert into auth.users(id, email) values (g, 'gratis@t.com'), (e, 'essencial@t.com'), (p, 'pro@t.com');
  insert into acessos(user_id, produto_id, origem) select e, id, 'cortesia' from produtos where slug = 'eb-essencial';
  insert into acessos(user_id, produto_id, origem) select p, id, 'cortesia' from produtos where da_pro limit 1;
  if _plano(g) <> 'gratis' or _plano(e) <> 'essencial' or _plano(p) <> 'pro' then raise exception 'planos: % % %', _plano(g), _plano(e), _plano(p); end if; n := n + 1;

  -- séries de teste: 1.500 dias, sempre com o dia seguinte já colhido (hoje de verdade entra em _alerta_ponto pelo padrão, então os alertas nascem com datas reais)
  truncate bitview_diario;
  insert into bitview_diario select 'preco', dd::date, 100 from generate_series(current_date - 1500, current_date, interval '1 day') dd;
  insert into bitview_diario select k, dd::date, x from (values ('mvrv', 1.2), ('mvrv_z', 0.5), ('sopr', 1.01), ('nupl', 0.2)) t(k, x), generate_series(current_date - 60, current_date, interval '1 day') dd;
  d := (now() at time zone 'utc')::date - 1;

  -- GRÁTIS: 1 alerta, só métrica grátis
  perform set_config('request.jwt.claims', json_build_object('sub', g)::text, true);
  j := criar_alerta('mvrv-abaixo-1');
  if j->>'plano' <> 'gratis' or (j->>'limite')::int <> 1 or (j->>'usados')::int <> 1 or not (j->'alertas'->0->>'valendo')::boolean then raise exception 'gratis: %', j; end if; n := n + 1;
  begin perform criar_alerta('mayer-abaixo-08'); raise exception 'passou do limite'; exception when others then if sqlerrm <> 'limite_do_plano' then raise; end if; end; n := n + 1;
  begin perform criar_alerta(null, 'mvrv_z', 'abaixo', 0); raise exception 'pro no gratis'; exception when others then if sqlerrm <> 'so_membros_pro' then raise; end if; end; n := n + 1;
  begin perform criar_alerta('mvrv-abaixo-1'); raise exception 'repetiu'; exception when others then if sqlerrm <> 'alerta_repetido' then raise; end if; end; n := n + 1;
  j := alertas_catalogo();
  if (select count(*) from jsonb_array_elements(j->'metricas') x where x->>'selo' = 'pro' and x->>'valor' is not null) > 0
     or (select count(*) from jsonb_array_elements(j->'modelos') x where x->>'selo' = 'pro' and x->>'ultima_vez' is not null) > 0 then raise exception 'catálogo vaza valor do Pro'; end if; n := n + 1;

  -- ESSENCIAL: 10; o que já é automático não gasta vaga
  perform set_config('request.jwt.claims', json_build_object('sub', e)::text, true);
  begin perform criar_alerta('mvrv-abaixo-1'); raise exception 'devia estar incluído'; exception when others then if sqlerrm <> 'ja_incluido' then raise; end if; end; n := n + 1;
  for i in 1..10 loop j := criar_alerta(null, 'preco', 'abaixo', 90 - i); end loop;
  if (j->>'usados')::int <> 10 then raise exception 'essencial: %', j->>'usados'; end if;
  begin perform criar_alerta(null, 'preco', 'abaixo', 50); raise exception 'passou de 10'; exception when others then if sqlerrm <> 'limite_do_plano' then raise; end if; end; n := n + 1;

  -- validação
  perform set_config('request.jwt.claims', json_build_object('sub', p)::text, true);
  begin perform criar_alerta(null, 'preco', 'maior', 1); raise exception 'x'; exception when others then if sqlerrm <> 'condicao_invalida' then raise; end if; end;
  begin perform criar_alerta(null, 'preco', 'acima', 'NaN'); raise exception 'x'; exception when others then if sqlerrm <> 'valor_invalido' then raise; end if; end;
  begin perform criar_alerta(null, 'preco', 'acima', 'Infinity'); raise exception 'x'; exception when others then if sqlerrm <> 'valor_invalido' then raise; end if; end;
  begin perform criar_alerta(null, 'nada', 'acima', 1); raise exception 'x'; exception when others then if sqlerrm <> 'metrica_invalida' then raise; end if; end; n := n + 1;

  -- PRO: métrica do Pro, uma vez só e cruza
  perform criar_alerta('z-abaixo-0', null, null, null, false);
  perform criar_alerta('sopr-cruza-1');
  j := criar_alerta(null, 'preco', 'acima', 110); n := n + 1;

  -- mesmo dia: nada dispara
  j := avaliar_alertas_cliente(d); if (j->>'avisos')::int <> 0 then raise exception 'disparou sem mudar: %', j; end if; n := n + 1;
  -- dia seguinte: MVRV cai a 0,95 (grátis), Z a -0,1 (pro), preço a 85 (essencial: 86 a 89), SOPR a 0,90 num dia (média de 7: 0,994)
  insert into bitview_diario select k, d + 2, x from (values ('preco', 85), ('mvrv', 0.95), ('mvrv_z', -0.1), ('sopr', 0.9), ('nupl', 0.2)) t(k, x);
  update bitview_diario b set v = t.x from (values ('preco', 85), ('mvrv', 0.95), ('mvrv_z', -0.1), ('sopr', 0.9)) t(k, x) where b.chave = t.k and b.dia = d + 1;
  j := avaliar_alertas_cliente(d + 1);
  if (j->>'avisos')::int <> 7 then raise exception 'esperava 7 (1 grátis, 4 essencial, 2 pro): %', j; end if; n := n + 1;
  select count(*) into v from alertas_cliente_avisos where user_id = e; if v <> 4 then raise exception 'essencial %', v; end if;
  select * into r from alertas_cliente_avisos where user_id = g;
  if r.titulo <> 'Zona de acumulação: MVRV abaixo de 1' or r.texto not like 'MVRV: 0,95 no fechamento de %, abaixo de 1. Antes estava em 1,20. O preço caiu%' then raise exception 'texto: % | %', r.titulo, r.texto; end if;
  select * into r from alertas_cliente_avisos where user_id = e order by id limit 1;
  if r.titulo not like 'Preço do bitcoin abaixo de US$ 8_' or r.texto not like 'Preço do bitcoin: US$ 85 no fechamento de %' then raise exception 'texto próprio: % | %', r.titulo, r.texto; end if; n := n + 1;
  -- "uma vez" desliga sozinho; "sempre" continua
  if (select ativo from alertas_cliente where user_id = p and metrica = 'mvrv_z') or not (select ativo from alertas_cliente where user_id = p and metrica = 'sopr') then raise exception 'uma vez'; end if; n := n + 1;
  -- avaliar de novo o mesmo dia não repete; continuar abaixo não repete
  j := avaliar_alertas_cliente(d + 1); if (j->>'avisos')::int <> 0 then raise exception 'repetiu no dia: %', j; end if;
  insert into bitview_diario select k, d + 3, x from (values ('preco', 85), ('mvrv', 0.9), ('mvrv_z', -0.2), ('sopr', 1.2)) t(k, x);
  update bitview_diario set v = 1.2 where chave = 'sopr' and dia = d + 2;
  j := avaliar_alertas_cliente(d + 2);
  if (j->>'avisos')::int <> 1 then raise exception 'esperava só o SOPR voltando acima: %', j; end if; n := n + 1;
  -- sobe e desce de novo: avisa de novo
  insert into bitview_diario select k, d + 4, x from (values ('preco', 85), ('mvrv', 1.1), ('sopr', 1.2)) t(k, x); update bitview_diario set v = 1.1 where chave = 'mvrv' and dia = d + 3;
  j := avaliar_alertas_cliente(d + 3); if (j->>'avisos')::int <> 0 then raise exception 'subir não avisa quem pediu abaixo: %', j; end if;
  insert into bitview_diario select k, d + 5, x from (values ('preco', 85), ('mvrv', 0.9), ('sopr', 1.2)) t(k, x); update bitview_diario set v = 0.9 where chave = 'mvrv' and dia = d + 4;
  j := avaliar_alertas_cliente(d + 4); if (j->>'avisos')::int <> 1 then raise exception 'não avisou o segundo cruzamento: %', j; end if; n := n + 1;
  -- sem o dia seguinte colhido, a métrica espera
  j := avaliar_alertas_cliente(d + 5); if (j->>'avisos')::int <> 0 or not j->'sem_dado' ? 'mvrv' then raise exception 'avaliou dia aberto: %', j; end if; n := n + 1;
  -- parado por muito tempo: não avisa de cruzamento velho
  update alertas_cliente set visto_ate = d - 60, lado = 'acima' where user_id = g;
  j := avaliar_alertas_cliente(d + 4); if (j->>'avisos')::int <> 0 or (select lado from alertas_cliente where user_id = g) <> 'abaixo' then raise exception 'aviso velho: %', j; end if; n := n + 1;

  -- plano vencido: Pro vira grátis; só o primeiro alerta permitido vale
  perform set_config('request.jwt.claims', json_build_object('sub', p)::text, true);
  perform mudar_alerta((select id from alertas_cliente where user_id = p and metrica = 'mvrv_z'), true);
  update acessos set status = 'revogado' where user_id = p;
  j := meus_alertas_cliente();
  if j->>'plano' <> 'gratis' or (select count(*) from jsonb_array_elements(j->'alertas') x where (x->>'valendo')::boolean) <> 1
     or (select (x->>'valendo')::boolean from jsonb_array_elements(j->'alertas') x where x->>'metrica' = 'mvrv_z') then raise exception 'plano vencido: %', j; end if; n := n + 1;
  update acessos set status = 'ativo' where user_id = p;

  -- desligar, religar, apagar; ninguém mexe no alerta do outro
  perform set_config('request.jwt.claims', json_build_object('sub', g)::text, true);
  select id into i from alertas_cliente where user_id = g;
  j := mudar_alerta(i, false); if (j->>'usados')::int <> 0 then raise exception 'desligar'; end if;
  j := criar_alerta('mayer-abaixo-08'); 
  begin perform mudar_alerta(i, true); raise exception 'religou acima do limite'; exception when others then if sqlerrm <> 'limite_do_plano' then raise; end if; end;
  begin perform mudar_alerta((select id from alertas_cliente where user_id = e limit 1), false); raise exception 'mexeu no do outro'; exception when others then if sqlerrm <> 'alerta_nao_encontrado' then raise; end if; end;
  perform apagar_alerta((select id from alertas_cliente where user_id = e limit 1)); select count(*) into v from alertas_cliente where user_id = e; if v <> 10 then raise exception 'apagou o do outro'; end if;
  j := apagar_alerta(i); if jsonb_array_length(j->'alertas') <> 1 then raise exception 'apagar'; end if; n := n + 1;

  -- envio: uma linha por pessoa, Pro primeiro; teto segura o grátis
  j := avisos_a_enviar();
  if jsonb_array_length(j) <> 3 or j->0->>'email' <> 'pro@t.com' or j->1->>'email' <> 'essencial@t.com' or j->2->>'email' <> 'gratis@t.com' then raise exception 'ordem: %', j; end if;
  if jsonb_array_length(j->1->'email_avisos') <> 4 or j->0->>'chat' is not null then raise exception 'avisos juntos: %', j; end if; n := n + 1;
  perform alertas_config_gravar('email_teto_dia', '2');
  j := avisos_a_enviar(); if not (j->2->>'adiado')::boolean or j->2->>'email' is not null or j->2->'email_avisos' <> 'null'::jsonb then raise exception 'teto: %', j->2; end if;
  perform avisos_enviados(array(select id from alertas_cliente_avisos where user_id = p), 'email');
  j := avisos_a_enviar(); if jsonb_array_length(j) <> 2 or j->0->>'email' <> 'essencial@t.com' or not (j->1->>'adiado')::boolean then raise exception 'teto conta o enviado: %', j; end if; n := n + 1;
  -- canais: sem e-mail e com Telegram ligado
  perform salvar_canais_alerta(false, null);
  j := avisos_a_enviar(); if jsonb_array_length(j) <> 1 then raise exception 'e-mail desligado: %', j; end if;
  perform alertas_config_gravar('tg_bot', 'b'); cod := split_part(meu_codigo_telegram()->>'link', 'start=', 2); perform telegram_vincular(cod, 777);
  j := avisos_a_enviar(); if (select count(*) from jsonb_array_elements(j) x where x->>'chat' = '777' and x->>'email' is null and jsonb_array_length(x->'telegram_avisos') = 2) <> 1 then raise exception 'telegram: %', j; end if;
  if not (meus_alertas_cliente()->'canais'->>'telegram_ligado')::boolean or (meus_alertas_cliente()->'canais'->>'email')::boolean then raise exception 'canais'; end if; n := n + 1;
  -- preferências dos alertas da Escala não mudam com as dos alertas próprios
  if (select alertas->>'meus_email' from profiles where id = g) <> 'false' or coalesce((select alertas->>'email' from profiles where id = g), 'true') <> 'true' then raise exception 'preferências misturadas'; end if; n := n + 1;

  -- formatos
  if _alerta_fmt('usd', 0, 48414.45) <> 'US$ 48.414' or _alerta_fmt('pct', 1, -0.04) <> '0,0%' or _alerta_fmt('pct', 1, -17.66) <> '−17,7%' or _alerta_fmt('usdmi', 0, -2363) <> '−US$ 2.363 milhões'
     or _alerta_fmt_limite('num', 0.8) <> '0,8' or _alerta_fmt_limite('num', 1) <> '1' or _alerta_fmt_limite('usd', 60000) <> 'US$ 60.000' or _alerta_fmt('brl', 2, 5.6779) <> 'R$ 5,68' then raise exception 'formatos'; end if; n := n + 1;
  -- permissões
  if has_function_privilege('anon', 'criar_alerta(text,text,text,double precision,boolean)', 'execute') or has_function_privilege('authenticated', 'avisos_a_enviar()', 'execute')
     or has_function_privilege('authenticated', '_alerta_serie(text,date,date)', 'execute') or not has_function_privilege('anon', 'alertas_catalogo()', 'execute') then raise exception 'permissões'; end if; n := n + 1;
  raise exception 'TESTES_OK %', n;
end $$;
