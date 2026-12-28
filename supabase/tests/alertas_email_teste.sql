-- Testes dos alertas por e-mail e do convite do Telegram. Roda tudo e desfaz no fim. Saída esperada: ERRO "TESTES_OK n".
-- Rode com o canal desligado ou num banco de teste: o convite chama a função alertas.
do $$
declare p uuid := gen_random_uuid(); e uuid := gen_random_uuid(); g uuid := gen_random_uuid(); r jsonb; n int := 0; l1 text;
begin
  insert into auth.users (id, email, instance_id, aud, role) values
    (p, 'pro-t@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (e, 'essencial-t@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (g, 'gratis-t@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  insert into public.acessos (user_id, produto_id, origem) select p, id, 'cortesia' from public.produtos where slug = 'eb-inteligencia';
  insert into public.acessos (user_id, produto_id, origem) select e, id, 'cortesia' from public.produtos where slug = 'eb-essencial';
  insert into public.acessos (user_id, produto_id, origem) select p, id, 'cortesia' from public.produtos where slug = 'eb-essencial';

  -- fechamento: zona + curto no mesmo dia; dia sem novidade; dado velho; nunca duas vezes
  insert into public.richter_diario (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona, atualizado_em) values
    ('2030-01-01', 49000, 49500, 57000, 46400, 0.99, 'acumulacao', '2030-01-02 00:20+00'),
    ('2030-01-02', 49800, 49480, 57000, 46400, 1.01, 'intermediaria', '2030-01-03 00:20+00'),
    ('2030-01-03', 49900, 49470, 57000, 46400, 1.01, 'intermediaria', '2030-01-04 00:20+00'),
    ('2030-01-04', 45000, 49460, 57000, 46400, 0.91, 'acumulacao', '2030-01-05 00:20+00'),
    ('2030-01-05', 47000, 49460, 57000, 46400, 0.95, 'acumulacao', '2030-01-06 00:20+00'),
    ('2030-01-06', 151000, 50000, 57000, 46400, 3.02, 'euforia', '2030-01-06 04:50+00');
  perform set_config('role', 'service_role', true);
  r := public.fechamento_diario('2030-01-02');
  if r->>'situacao' <> 'novo' or r->>'assunto' <> 'Escala de Richter: a zona mudou para Intermediária' then raise exception 'E1 %', r; end if; n:=n+1;
  if r->'linhas'->>0 <> 'No fechamento de 02/01, às 21h de Brasília, o preço estava em US$ 49.800.'
     or r->'linhas'->>1 <> 'A Escala de Richter mudou de zona: de Acumulação para Intermediária.'
     or r->'linhas'->>2 not like 'O preço fechou acima do preço realizado (US$ 49.480)%' or jsonb_array_length(r->'linhas') <> 4 then raise exception 'E2 %', r->'linhas'; end if; n:=n+1;
  r := public.fechamento_diario('2030-01-02'); if r->>'situacao' <> 'ja_feito' then raise exception 'E3 duas vezes %', r; end if; n:=n+1;
  r := public.fechamento_diario('2030-01-03'); if r->>'situacao' <> 'sem_novidade' then raise exception 'E4 %', r; end if; n:=n+1;
  r := public.fechamento_diario('2030-01-04');   -- zona e longo prazo juntos
  if r->>'titulo' <> 'A zona mudou para Acumulação' or jsonb_array_length(r->'linhas') <> 5 then raise exception 'E5 %', r; end if; n:=n+1;
  r := public.fechamento_diario('2030-01-05'); if r->>'assunto' <> 'O bitcoin fechou acima do custo de longo prazo' then raise exception 'E6 %', r; end if; n:=n+1;
  r := public.fechamento_diario('2030-01-06'); if r->>'situacao' <> 'sem_dado' then raise exception 'E7 usou dado do meio do dia %', r; end if; n:=n+1;
  if exists (select 1 from public.alertas_fechamento where dia = '2030-01-06') then raise exception 'E8 gastou o dia sem dado'; end if; n:=n+1;
  perform set_config('role', 'postgres', true);
  update public.richter_diario set atualizado_em = '2030-01-07 00:20+00' where dia = '2030-01-06';
  update public.richter_diario set preco = 140000 where dia = '2030-01-05';   -- véspera entre o preço realizado e 3 vezes ele
  perform set_config('role', 'service_role', true);
  r := public.fechamento_diario('2030-01-06');
  if r->'linhas'->>2 <> 'O preço fechou acima de três vezes o preço realizado (US$ 150.000).' then raise exception 'E9 %', r; end if; n:=n+1;
  if r::text ~* '(compre|venda|alvo|previs)' then raise exception 'E10 texto recomenda'; end if; n:=n+1;

  -- quem recebe
  r := public.destinatarios_fechamento(); if not r ? 'essencial-t@exemplo.com' or r ? 'pro-t@exemplo.com' or r ? 'gratis-t@exemplo.com' then raise exception 'E11 %', r; end if; n:=n+1;
  select x into r from jsonb_array_elements(public.destinatarios_alerta('zona')) x where x->>'email' = 'pro-t@exemplo.com'; if not (r->>'email_ok')::boolean then raise exception 'E12'; end if; n:=n+1;
  if exists (select 1 from jsonb_array_elements(public.destinatarios_alerta('zona')) x where x->>'email' in ('essencial-t@exemplo.com','gratis-t@exemplo.com')) then raise exception 'E13 Essencial na hora'; end if; n:=n+1;
  select x into r from jsonb_array_elements(public.destinatarios_alerta('boletim')) x where x->>'email' = 'pro-t@exemplo.com'; if (r->>'email_ok')::boolean then raise exception 'E14 boletim sem pedir'; end if; n:=n+1;

  -- Minha conta
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  if public.meus_alertas()->>'plano' is not null then raise exception 'E15 grátis'; end if; n:=n+1;
  begin perform public.meu_convite_telegram(); raise exception 'E16'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.fechamento_diario('2030-01-09'); raise exception 'E17'; exception when insufficient_privilege then n:=n+1; end;
  begin perform 1 from public.telegram_convites; raise exception 'E18'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  r := public.meus_alertas(); if r->>'plano' <> 'essencial' or r ? 'convite' or r ? 'telegram_ligado' then raise exception 'E19 %', r; end if; n:=n+1;
  begin perform public.meu_convite_telegram(); raise exception 'E20 Essencial no Telegram'; exception when insufficient_privilege then n:=n+1; end;
  r := public.salvar_alertas('{"email": false, "papel": true, "x": 1}'); if (r->>'email')::boolean then raise exception 'E21'; end if; n:=n+1;
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  r := public.salvar_alertas('{"email": true, "email_boletim": true}');
  if r->>'plano' <> 'pro' or not (r->>'email_boletim')::boolean or (r->>'email_pre')::boolean then raise exception 'E22 %', r; end if; n:=n+1;
  perform set_config('role', 'postgres', true);
  if (select alertas ? 'papel' from public.profiles where id = e) then raise exception 'E23 gravou chave estranha'; end if; n:=n+1;
  if public.destinatarios_fechamento() ? 'essencial-t@exemplo.com' then raise exception 'E24 desligou e recebe'; end if; n:=n+1;
  select x into r from jsonb_array_elements(public.destinatarios_alerta('boletim')) x where x->>'email' = 'pro-t@exemplo.com'; if not (r->>'email_ok')::boolean then raise exception 'E25'; end if; n:=n+1;

  -- convite do Telegram: um por pessoa, o mesmo até pedir outro, no máximo 3
  delete from public.alertas_config where chave = 'tg_chat_id';
  perform set_config('role', 'authenticated', true);
  begin perform public.meu_convite_telegram(); raise exception 'E26 sem canal'; exception when invalid_parameter_value then n:=n+1; end;
  perform set_config('role', 'postgres', true); insert into public.alertas_config (chave, valor) values ('tg_chat_id', '-1001');
  perform set_config('role', 'authenticated', true);
  l1 := public.meu_convite_telegram()->>'convite'; if l1 !~ '^https://t.me/' then raise exception 'E27 %', l1; end if; n:=n+1;
  if public.meu_convite_telegram()->>'convite' <> l1 then raise exception 'E28 trocou sem pedir'; end if; n:=n+1;
  r := public.meu_convite_telegram(true); if r->>'convite' = l1 or (r->>'convites_restantes')::int <> 1 then raise exception 'E29 %', r; end if; n:=n+1;
  perform public.meu_convite_telegram(true);
  begin perform public.meu_convite_telegram(true); raise exception 'E30 quarto convite'; exception when invalid_parameter_value then n:=n+1; end;

  -- Essencial na plataforma: Painel Richter com 12 meses no máximo, sem pré-alerta e sem o alerta do dia; o grátis não abre
  perform set_config('role', 'postgres', true);
  insert into public.richter_diario (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona) select current_date - k, 100, 90, 95, 80, 1.11, 'intermediaria' from generate_series(0, 800, 100) k on conflict (dia) do nothing;
  insert into public.alertas_disparos (tipo, nivel, texto, disparado_em) values ('zona', 'mvrv_1', 'T-agora', now()), ('zona', 'mvrv_1', 'T-antes', now() - interval '3 days'), ('pre_alerta', 'mvrv_1', 'T-pre', now() - interval '3 days');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  begin perform public.painel_richter(30); raise exception 'E31 grátis abriu o painel'; exception when insufficient_privilege then n:=n+1; end;
  if (public.meu_perfil()->>'essencial')::boolean then raise exception 'E32'; end if; n:=n+1;
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  if not (public.meu_perfil()->>'essencial')::boolean or (public.meu_perfil()->>'pro')::boolean then raise exception 'E33'; end if; n:=n+1;
  r := public.painel_richter(0);
  if exists (select 1 from jsonb_array_elements(r->'serie') s where (s->>0)::date <= current_date - 365) or jsonb_array_length(r->'serie') < 4 then raise exception 'E34 passou de 12 meses'; end if; n:=n+1;
  if r->'alertas' @> '[{"texto":"T-agora"}]' or r->'alertas' @> '[{"texto":"T-pre"}]' or not r->'alertas' @> '[{"texto":"T-antes"}]' then raise exception 'E35 alertas do Essencial %', r->'alertas'; end if; n:=n+1;
  begin perform public.serie_indicadores(0); raise exception 'E36 Essencial abriu a série do Pro'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  r := public.painel_richter(0); if not r->'alertas' @> '[{"texto":"T-agora"}]' or not exists (select 1 from jsonb_array_elements(r->'serie') s where (s->>0)::date < current_date - 700) then raise exception 'E37 Pro perdeu dado'; end if; n:=n+1;

  raise exception 'TESTES_OK %', n;
end $$;
