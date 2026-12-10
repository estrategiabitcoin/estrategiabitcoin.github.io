-- Testes do dado próprio (ingerir_richter) e do beta grátis (entrar_beta). Desfaz tudo no fim.
-- Saída esperada: ERRO "TESTES_OK n".
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  r jsonb; n int := 0; cnt int;
  dia_ok jsonb := '{"dia":"2026-12-09","preco":90000,"preco_realizado":45000,"custo_curto":95000,"custo_longo":30000,
                    "mvrv":2.0,"zona":"intermediaria","oferta_btc":19950000.5,"cap_realizada":897772522500,
                    "oferta_lucro":81.5,"ondas":{"<1d":0.5,">10a":17.2},"altura":927000}';
begin
  insert into auth.users (id, email, instance_id, aud, role) values
    (a, 'beta-a@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (b, 'beta-b@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
    (x, 'beta-x@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');

  -- ingerir: só service_role
  perform set_config('role', 'service_role', true);
  r := public.ingerir_richter(dia_ok);
  if not (r->>'ok')::boolean or (r->>'mudou_zona')::boolean then raise exception 'I1 %', r; end if; n:=n+1;
  r := public.ingerir_richter(dia_ok || '{"preco":91000,"mvrv":2.0222}');   -- mesmo dia: atualiza
  select count(*) into cnt from public.richter_diario where dia = '2026-12-09' and preco = 91000 and fonte = 'no-proprio';
  if cnt <> 1 then raise exception 'I2 upsert'; end if; n:=n+1;
  r := public.ingerir_richter(dia_ok || '{"dia":"2026-12-10","preco":40000,"mvrv":0.8889,"zona":"acumulacao"}');
  if not (r->>'mudou_zona')::boolean or r->>'zona_anterior' <> 'intermediaria' then raise exception 'I3 mudança de zona %', r; end if; n:=n+1;
  begin perform public.ingerir_richter(dia_ok || '{"mvrv":5}'); raise exception 'I4 mvrv incoerente aceito';
  exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_richter(dia_ok || '{"zona":"euforia"}'); raise exception 'I5 zona incoerente aceita';
  exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_richter(dia_ok || '{"preco":"abc"}'); raise exception 'I6 preço texto aceito';
  exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_richter(dia_ok || '{"dia":"2099-01-01"}'); raise exception 'I7 dia futuro aceito';
  exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_richter(dia_ok || '{"oferta_btc":22000000}'); raise exception 'I8 oferta impossível aceita';
  exception when invalid_parameter_value then n:=n+1; end;

  -- membro comum não ingere
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.ingerir_richter(dia_ok); raise exception 'I9 membro ingeriu';
  exception when insufficient_privilege then n:=n+1; end;

  -- beta fechado (não publicado)
  begin perform public.entrar_beta(); raise exception 'B1 entrou em beta fechado';
  exception when raise_exception then if sqlerrm <> 'beta_fechado' then raise; end if; n:=n+1; end;

  -- abre o beta com 2 vagas (como dono)
  perform set_config('role', 'postgres', true);
  update public.produtos set publicado = true, vagas = 2 where slug = 'pro-beta';

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform public.entrar_beta(); raise exception 'B2 anon chamou entrar_beta';
  exception when insufficient_privilege then n:=n+1; end;
  r := public.planos();
  if not exists (select 1 from jsonb_array_elements(r) e where e->>'slug' = 'pro-beta' and (e->>'vagas_restantes')::int = 2) then
    raise exception 'B3 planos sem o beta %', r; end if; n:=n+1;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if public.e_pro() then raise exception 'B4 Pro antes do beta'; end if; n:=n+1;
  r := public.entrar_beta();
  if (r->>'ja_estava')::boolean or (r->>'expira_em')::timestamptz <> '2027-06-30T23:59:59-03:00'::timestamptz then raise exception 'B5 %', r; end if; n:=n+1;
  if not public.e_pro() then raise exception 'B6 beta não deu Pro'; end if; n:=n+1;
  r := public.painel_richter(30);
  if (r->'hoje'->>'oferta_lucro')::numeric <> 81.5 or r->'hoje'->'ondas' is null or r->'hoje' ? 'fonte' then raise exception 'B7 painel %', r->'hoje'; end if; n:=n+1;
  r := public.entrar_beta(); if not (r->>'ja_estava')::boolean then raise exception 'B8 duplicou'; end if; n:=n+1;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.entrar_beta(); n:=n+1;
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  begin perform public.entrar_beta(); raise exception 'B9 passou do limite de vagas';
  exception when raise_exception then if sqlerrm <> 'beta_lotado' then raise; end if; n:=n+1; end;
  if public.e_pro() then raise exception 'B10 X virou Pro'; end if; n:=n+1;

  -- beta encerrado para novos: quem entrou continua
  perform set_config('role', 'postgres', true);
  update public.produtos set venda_ate = now() - interval '1 minute', vagas = 10 where slug = 'pro-beta';
  perform set_config('role', 'authenticated', true);
  begin perform public.entrar_beta(); raise exception 'B11 entrou depois do fim';
  exception when raise_exception then if sqlerrm <> 'beta_fechado' then raise; end if; n:=n+1; end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  if not public.e_pro() then raise exception 'B12 A perdeu o Pro'; end if; n:=n+1;

  -- acesso revogado não volta pelo beta
  perform set_config('role', 'postgres', true);
  update public.produtos set venda_ate = null where slug = 'pro-beta';
  update public.acessos set status = 'revogado' where user_id = b;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.entrar_beta(); raise exception 'B13 revogado voltou';
  exception when insufficient_privilege then n:=n+1; end;

  raise exception 'TESTES_OK %', n;
end $$;
