-- Testes da venda no site. Roda tudo e desfaz no fim. Saída esperada: ERRO "TESTES_OK n".
do $$
declare a uuid := gen_random_uuid(); ess uuid; pro uuid; r jsonb; ped uuid; ped2 uuid; v timestamptz; n int := 0;
begin
  insert into auth.users (id, email, instance_id, aud, role) values (a, 'teste-venda@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  select id into ess from public.produtos where slug = 'eb-essencial'; select id into pro from public.produtos where slug = 'eb-inteligencia';
  perform set_config('role','anon',true); perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if public.produto_venda('eb-essencial') is not null then raise exception 'V1 fechado apareceu'; end if; n:=n+1;
  begin perform public.admin_vendas(); raise exception 'V2'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('role','postgres',true); update public.produtos set publicado = true where id in (ess, pro);
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  if (public.produto_venda('eb-inteligencia')->>'parcelas_max')::int <> 12 then raise exception 'V3'; end if; n:=n+1;
  begin perform public.admin_vendas(); raise exception 'V4'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.admin_textos_liberados(gen_random_uuid()); raise exception 'V4b'; exception when insufficient_privilege then n:=n+1; end;
  r := public.criar_pedido(ess,'CREDIT_CARD',12); ped := (r->>'pedido_id')::uuid; if (r->>'valor_centavos')::int <> 120000 or (r->>'parcelas')::int <> 12 then raise exception 'V5 %', r; end if; n:=n+1;
  begin perform public.criar_pedido(ess,'CREDIT_CARD',13); raise exception 'V6'; exception when invalid_parameter_value then n:=n+1; end;
  perform set_config('role','service_role',true); perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  r := public.registrar_evento_pagamento('asaas','v1','PAYMENT_CONFIRMED','liberar','pay_a',ped::text,10000); if r->>'resultado' <> 'acesso_liberado' then raise exception 'V7 %', r; end if; n:=n+1;
  -- 12ª parcela recebida depois do fim do acesso: não renova
  perform set_config('role','postgres',true); update public.acessos set expira_em = now() - interval '5 days' where user_id = a and produto_id = ess;
  perform set_config('role','service_role',true);
  r := public.registrar_evento_pagamento('asaas','v2','PAYMENT_RECEIVED','liberar','pay_l',ped::text,10000); if r->>'resultado' <> 'ja_liberado' then raise exception 'V8 %', r; end if; n:=n+1;
  perform set_config('role','postgres',true); select expira_em into v from public.acessos where user_id = a and produto_id = ess; if v > now() then raise exception 'V9 parcela renovou'; end if; n:=n+1;
  -- renovação de verdade: pedido novo renova
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  if public.e_pro() then raise exception 'V10 Essencial virou Pro'; end if; n:=n+1;
  ped2 := (public.criar_pedido(ess,'PIX')->>'pedido_id')::uuid;
  perform set_config('role','service_role',true); perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  perform public.registrar_evento_pagamento('asaas','v3','PAYMENT_RECEIVED','liberar','pay_b',ped2::text,120000);
  perform set_config('role','postgres',true); select expira_em into v from public.acessos where user_id = a and produto_id = ess; if v < now() + interval '364 days' then raise exception 'V11'; end if; n:=n+1;
  perform set_config('role','service_role',true);
  r := public.registrar_evento_pagamento('asaas','v4','PAYMENT_REFUNDED','revogar','pay_a',ped::text,10000); if r->>'resultado' <> 'estornado_com_outro_pago' then raise exception 'V12 %', r; end if; n:=n+1;
  r := public.registrar_evento_pagamento('asaas','v5','PAYMENT_RECEIVED','liberar','pay_c',ped::text,10000); if r->>'resultado' <> 'pedido_estornado' then raise exception 'V13 %', r; end if; n:=n+1;
  r := public.registrar_evento_pagamento('asaas','v6','PAYMENT_REFUNDED','revogar','pay_b',ped2::text,120000); if r->>'resultado' <> 'acesso_revogado' then raise exception 'V14 %', r; end if; n:=n+1;
  -- admin vê e marca
  perform set_config('role','postgres',true); update public.profiles set papel = 'admin' where id = a;
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  perform public.admin_textos_liberados(ped); r := public.admin_vendas(); if jsonb_array_length(r) < 2 or not exists (select 1 from jsonb_array_elements(r) x where x->>'id' = ped::text and x->>'textos_liberados_em' is not null) then raise exception 'V15 %', r; end if; n:=n+1;
  raise exception 'TESTES_OK %', n;
end $$;
