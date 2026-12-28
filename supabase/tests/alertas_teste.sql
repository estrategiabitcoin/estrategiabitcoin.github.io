-- Testes do motor de alertas. Roda tudo e desfaz no fim. Saída esperada: ERRO "TESTES_OK n".
do $$
declare
  t0 timestamptz := '2027-02-01 12:00:00-03'; r jsonb; n int := 0; m uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  f uuid; tok text; cnt int;
begin
  insert into public.richter_diario (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona)
    values ('2027-02-01', 95000, 50000, 90000, 30000, 1.9, 'intermediaria');
  perform set_config('role', 'service_role', true);

  r := public.avaliar_alertas(95000, t0); if jsonb_array_length(r) <> 0 then raise exception 'A1 início disparou %', r; end if; n:=n+1;
  if (select count(*) from public.alertas_estado) <> 4 then raise exception 'A2 estados'; end if; n:=n+1;
  r := public.avaliar_alertas(88000, t0 + interval '10 min'); if jsonb_array_length(r) <> 0 then raise exception 'A3 cruzou sem esperar 1h %', r; end if; n:=n+1;
  r := public.avaliar_alertas(91000, t0 + interval '40 min');
  if jsonb_array_length(r) <> 1 or r->0->>'tipo' <> 'pre_alerta' then raise exception 'A4 pré-alerta %', r; end if; n:=n+1;
  if (r->0->'canais') <> '["telegram","whatsapp","email"]'::jsonb then raise exception 'A5 canais do pré-alerta'; end if; n:=n+1;
  r := public.avaliar_alertas(91500, t0 + interval '45 min'); if jsonb_array_length(r) <> 0 then raise exception 'A6 pré-alerta repetido %', r; end if; n:=n+1;
  r := public.avaliar_alertas(88000, t0 + interval '50 min'); if jsonb_array_length(r) <> 0 then raise exception 'A7'; end if; n:=n+1;
  r := public.avaliar_alertas(88500, t0 + interval '100 min'); if jsonb_array_length(r) <> 0 then raise exception 'A8 confirmou com 50 min'; end if; n:=n+1;
  r := public.avaliar_alertas(88000, t0 + interval '115 min');
  if jsonb_array_length(r) <> 1 or r->0->>'tipo' <> 'custo_curto' then raise exception 'A9 cruzamento %', r; end if; n:=n+1;
  if r->0->>'texto' not like 'O preço cruzou para baixo o custo médio dos holders de curto prazo (US$ 90.000) e está em US$ 88.000 às 13h55. Zona: Intermediária.%' then raise exception 'A10 texto: %', r->0->>'texto'; end if; n:=n+1;
  if r->0->>'texto' ~* '(compr|vend|alvo|previs)' then raise exception 'A11 texto recomenda'; end if; n:=n+1;
  r := public.avaliar_alertas(91000, t0 + interval '3 hours');
  r := public.avaliar_alertas(91000, t0 + interval '4 hours 5 min'); if jsonb_array_length(r) <> 0 then raise exception 'A12 disparou 2x em 24h %', r; end if; n:=n+1;
  if (select lado from public.alertas_estado where nivel = 'custo_curto') <> 'acima' then raise exception 'A13 lado não atualizou'; end if; n:=n+1;
  r := public.avaliar_alertas(85000, t0 + interval '30 hours');
  r := public.avaliar_alertas(85000, t0 + interval '31 hours 10 min');
  if jsonb_array_length(r) <> 1 or r->0->>'tipo' <> 'custo_curto' then raise exception 'A14 depois de 24h %', r; end if; n:=n+1;
  -- pré-alerta: não repete enquanto o preço fica na faixa; volta a valer depois de se afastar mais de 7%
  update public.alertas_estado set ultimo_disparo = null where nivel = 'custo_curto';
  r := public.avaliar_alertas(87000, t0 + interval '60 hours'); if jsonb_array_length(r) <> 0 then raise exception 'A14b pré-alerta logo depois de cruzar %', r; end if; n:=n+1;
  r := public.avaliar_alertas(82000, t0 + interval '61 hours');   -- 8,9% abaixo: rearma
  r := public.avaliar_alertas(87000, t0 + interval '62 hours'); if jsonb_array_length(r) <> 1 or r->0->>'tipo' <> 'pre_alerta' then raise exception 'A14c não rearmou %', r; end if; n:=n+1;
  r := public.avaliar_alertas(87000, t0 + interval '90 hours'); if jsonb_array_length(r) <> 0 then raise exception 'A14d repetiu na faixa depois de 24 h %', r; end if; n:=n+1;
  r := public.avaliar_alertas(85000, t0 + interval '91 hours'); r := public.avaliar_alertas(86500, t0 + interval '120 hours');
  if jsonb_array_length(r) <> 0 then raise exception 'A14e balanço entre 5%% e 7%% disparou %', r; end if; n:=n+1;
  -- mudança de zona: cai abaixo do preço realizado
  r := public.avaliar_alertas(49000, t0 + interval '140 hours');
  r := public.avaliar_alertas(49000, t0 + interval '141 hours 5 min');
  if not exists (select 1 from jsonb_array_elements(r) e where e->>'tipo' = 'zona' and e->>'texto' like '%mudou de zona: agora é Acumulação.%') then raise exception 'A15 zona %', r; end if; n:=n+1;
  begin perform public.avaliar_alertas(0); raise exception 'A16 preço zero'; exception when invalid_parameter_value then n:=n+1; end;

  r := public.boletim_diario(95000, t0 + interval '150 hours');
  if jsonb_array_length(r) <> 1 or r->0->>'texto' not like '%MVRV: 1,90 · Zona: Intermediária%Curto prazo: US$ 90.000 (5,6% acima)%' then raise exception 'A17 boletim %', r->0->>'texto'; end if; n:=n+1;
  r := public.boletim_diario(95000, t0 + interval '150 hours 30 min'); if jsonb_array_length(r) <> 0 then raise exception 'A18 boletim 2x no dia'; end if; n:=n+1;

  -- destinatários e WhatsApp
  perform set_config('role', 'postgres', true);
  insert into auth.users (id, email, instance_id, aud, role) values
    (m, 'pro@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (x, 'semPro@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  select id into f from public.produtos where slug = 'pro-fundador';
  insert into public.acessos (user_id, produto_id, origem) values (m, f, 'cortesia');
  update public.profiles set alertas = alertas || '{"pre_alerta": false}' where id = m;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  begin perform public.gerar_vinculo_whatsapp(); raise exception 'A19 sem Pro gerou código'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.avaliar_alertas(1); raise exception 'A20 membro chamou o motor'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  tok := public.gerar_vinculo_whatsapp()->>'codigo'; if tok !~ '^[0-9A-F]{10}$' then raise exception 'A21 código'; end if; n:=n+1;

  perform set_config('role', 'service_role', true);
  r := public.vincular_whatsapp('codigo-errado', '5551999990000'); if (r->>'ok')::boolean then raise exception 'A22 código errado'; end if; n:=n+1;
  r := public.vincular_whatsapp(lower(tok), '5551999990000'); if not (r->>'ok')::boolean then raise exception 'A23 vincular %', r; end if; n:=n+1;
  r := public.vincular_whatsapp(lower(tok), '5551999990000'); if (r->>'ok')::boolean then raise exception 'A24 código usado 2x'; end if; n:=n+1;
  r := public.destinatarios_alerta('custo_curto');
  if jsonb_array_length(r) <> 1 or r->0->>'email' <> 'pro@exemplo.com' or not (r->0->>'whatsapp_ok')::boolean or not (r->0->>'email_ok')::boolean then raise exception 'A25 %', r; end if; n:=n+1;
  r := public.destinatarios_alerta('pre_alerta');
  if (r->0->>'whatsapp_ok')::boolean or (r->0->>'email_ok')::boolean then raise exception 'A26 preferência de pré-alerta %', r; end if; n:=n+1;
  r := public.destinatarios_alerta('boletim'); if (r->0->>'email_ok')::boolean then raise exception 'A27 boletim por e-mail'; end if; n:=n+1;
  perform public.desvincular_whatsapp('5551999990000');
  r := public.destinatarios_alerta('custo_curto'); if (r->0->>'whatsapp_ok')::boolean then raise exception 'A28 PARAR'; end if; n:=n+1;
  r := public.vincular_whatsapp('ABCDEF0123', '+55 51'); if (r->>'ok')::boolean or r->>'erro' <> 'numero_invalido' then raise exception 'A29 número inválido'; end if; n:=n+1;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  r := public.atualizar_perfil('Pro', true, '{"whatsapp": false, "telegram": true, "x": 1}');
  if (r->'alertas'->>'whatsapp')::boolean or r->'alertas' ? 'telegram' or r ? 'telegram_ligado' then raise exception 'A30 preferências %', r; end if; n:=n+1;
  begin perform public.vincular_whatsapp('ABCDEF0123', '5551999990000'); raise exception 'A31 membro chamou vincular';
  exception when insufficient_privilege then n:=n+1; end;

  raise exception 'TESTES_OK %', n;
end $$;
