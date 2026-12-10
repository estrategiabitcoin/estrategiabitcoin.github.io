-- Testes do núcleo do EB Pro. Roda tudo e desfaz no fim (a exceção final faz o rollback).
-- Saída esperada: ERRO "TESTES_OK n" com o número de verificações.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  f uuid; c uuid; r jsonb; ped uuid; n int := 0; ok boolean; cnt int;
  procedure_ok text;
begin
  -- preparação (como dono)
  insert into auth.users (id, email, instance_id, aud, role) values
    (a, 'teste-a@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (b, 'teste-b@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  if (select count(*) from public.profiles where id in (a,b)) <> 2 then raise exception 'F1 perfil não criado'; end if; n:=n+1;
  update public.produtos set publicado = true where slug = 'pro-fundador' returning id into f;
  insert into public.richter_diario (dia, preco, preco_realizado, custo_curto, custo_longo, mvrv, zona)
    values (current_date, 90000, 45000, 95000, 30000, 2.0, 'intermediaria');
  insert into public.conteudos (slug, tipo, titulo, resumo, nivel, publicado) values ('teste-analise','analise','Análise teste','trecho','pro',true) returning id into c;
  insert into public.conteudos_corpo (conteudo_id, texto) values (c, 'corpo secreto');

  -- visitante
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.zona_hoje(); if r->>'zona' <> 'intermediaria' then raise exception 'F2 zona_hoje'; end if; n:=n+1;
  if r ? 'mvrv' or r ? 'preco' then raise exception 'F3 zona_hoje vaza nível'; end if; n:=n+1;
  begin perform count(*) from public.richter_diario; raise exception 'F4 anon leu richter'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.painel_richter(30); raise exception 'F5 anon chamou painel'; exception when insufficient_privilege then n:=n+1; end;
  r := public.conteudo_detalhe('teste-analise'); if (r->>'liberado')::boolean or r->>'texto' is not null then raise exception 'F6 anon leu corpo'; end if; n:=n+1;
  r := public.planos(); if jsonb_array_length(r) <> 1 then raise exception 'F7 planos %', r; end if; n:=n+1;
  perform public.entrar_lista_espera('Fulano@Exemplo.com', 'Fulano'); perform public.entrar_lista_espera('fulano@exemplo.com'); n:=n+1;
  begin perform public.entrar_lista_espera('sem-arroba'); raise exception 'F8 email inválido aceito'; exception when invalid_parameter_value then n:=n+1; end;
  begin perform count(*) from public.lista_espera; raise exception 'F9 anon leu lista'; exception when insufficient_privilege then n:=n+1; end;

  -- membro A sem Pro
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if public.e_pro() then raise exception 'F10 A Pro sem pagar'; end if; n:=n+1;
  select count(*) into cnt from public.richter_diario; if cnt <> 0 then raise exception 'F11 A leu richter sem Pro'; end if; n:=n+1;
  begin perform public.painel_richter(30); raise exception 'F12 painel sem Pro'; exception when insufficient_privilege then n:=n+1; end;
  select count(*) into cnt from public.conteudos_corpo; if cnt <> 0 then raise exception 'F13 corpo sem Pro'; end if; n:=n+1;
  begin update public.profiles set papel = 'admin' where id = a; raise exception 'F14 A virou admin'; exception when insufficient_privilege then n:=n+1; end;
  begin insert into public.acessos (user_id, produto_id, origem) values (a, f, 'cortesia'); raise exception 'F15 A se deu acesso'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.registrar_evento_pagamento('asaas','x','PAYMENT_CONFIRMED','liberar'); raise exception 'F16 A chamou webhook'; exception when insufficient_privilege then n:=n+1; end;
  r := public.criar_pedido(f, 'PIX'); ped := (r->>'pedido_id')::uuid; if ped is null or (r->>'valor_centavos')::int <> 19900 then raise exception 'F17 pedido %', r; end if; n:=n+1;
  r := public.atualizar_perfil('Membro A', true, '{"email": false, "admin": true}'); if (r->'alertas'->>'email')::boolean or r->'alertas' ? 'admin' then raise exception 'F18 alertas %', r; end if; n:=n+1;

  -- B não vê o pedido de A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into cnt from public.pedidos; if cnt <> 0 then raise exception 'F19 B viu pedido de A'; end if; n:=n+1;

  -- servidor: webhook libera, repete, estorna
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform public.registrar_cobranca(ped, 'asaas', 'cus_1', 'pay_1');
  r := public.registrar_evento_pagamento('asaas','evt_1','PAYMENT_CONFIRMED','liberar','pay_1', ped::text, 19900);
  if r->>'resultado' <> 'acesso_liberado' then raise exception 'F20 %', r; end if; n:=n+1;
  r := public.registrar_evento_pagamento('asaas','evt_1','PAYMENT_CONFIRMED','liberar','pay_1', ped::text, 19900);
  if r->>'resultado' <> 'duplicado' then raise exception 'F21 %', r; end if; n:=n+1;
  select (expira_em between now() + interval '364 days' and now() + interval '366 days') into ok from public.acessos where user_id = a and produto_id = f;
  if not ok then raise exception 'F22 prazo de 365 dias'; end if; n:=n+1;

  -- A agora é Pro
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if not public.e_pro() then raise exception 'F23 A não virou Pro'; end if; n:=n+1;
  r := public.painel_richter(30); if (r->'hoje'->>'mvrv')::numeric <> 2.0 or r->'hoje' ? 'fonte' then raise exception 'F24 painel %', r; end if; n:=n+1;
  r := public.conteudo_detalhe('teste-analise'); if r->>'texto' <> 'corpo secreto' then raise exception 'F25 corpo Pro'; end if; n:=n+1;
  r := public.minha_area(); if not (r->'perfil'->>'pro')::boolean or jsonb_array_length(r->'planos') <> 1 then raise exception 'F26 minha_area %', r; end if; n:=n+1;
  r := public.criar_pedido(f, 'PIX'); if not (r->>'ja_tem_acesso')::boolean then raise exception 'F27 recompra'; end if; n:=n+1;

  -- lote esgotado para B (vagas = 1, A já comprou)
  perform set_config('role', 'postgres', true);
  update public.produtos set vagas = 1 where id = f;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.criar_pedido(f, 'PIX'); raise exception 'F28 vendeu além do lote'; exception when invalid_parameter_value then n:=n+1; end;

  -- estorno revoga
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.registrar_evento_pagamento('asaas','evt_2','PAYMENT_REFUNDED','revogar','pay_1', ped::text, 19900);
  if r->>'resultado' <> 'acesso_revogado' then raise exception 'F29 %', r; end if; n:=n+1;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if public.e_pro() then raise exception 'F30 Pro depois do estorno'; end if; n:=n+1;

  raise exception 'TESTES_OK %', n;
end $$;
