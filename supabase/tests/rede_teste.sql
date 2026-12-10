-- Testes de rede/mineração (ingerir_rede, serie_rede). Desfaz tudo. Saída esperada: ERRO "TESTES_OK n".
do $$
declare u uuid := gen_random_uuid(); r jsonb; n int := 0; f uuid;
begin
  insert into auth.users (id, email, instance_id, aud, role) values (u, 'rede@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  perform set_config('role', 'service_role', true);
  r := public.ingerir_rede('[{"dia":"2024-04-19","altura":839999,"blocos":144,"hashrate_ehs":616.1,"dificuldade":86000000000000,"emissao_btc":900,"preco":63000},
                             {"dia":"2024-04-20","altura":840143,"blocos":144,"hashrate_ehs":616.1,"dificuldade":86000000000000,"emissao_btc":450,"preco":null}]');
  if (r->>'linhas')::int <> 2 then raise exception 'R1 %', r; end if; n:=n+1;
  r := public.ingerir_rede('[{"dia":"2024-04-20","altura":840143,"blocos":144,"hashrate_ehs":620,"dificuldade":86000000000000,"emissao_btc":450,"preco":64000}]');
  if (select preco from public.rede_diario where dia = '2024-04-20') <> 64000 then raise exception 'R2 upsert'; end if; n:=n+1;
  begin perform public.ingerir_rede('[{"dia":"2099-01-01","blocos":1}]'); raise exception 'R3 futuro aceito'; exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_rede('[{"dia":"2024-01-01","blocos":5000}]'); raise exception 'R4 blocos absurdos'; exception when invalid_parameter_value then n:=n+1; end;
  begin perform public.ingerir_rede('{"dia":"2024-01-01"}'); raise exception 'R5 objeto aceito'; exception when invalid_parameter_value then n:=n+1; end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  begin perform public.ingerir_rede('[]'); raise exception 'R6 membro ingeriu'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.serie_rede(0); raise exception 'R7 sem Pro leu'; exception when insufficient_privilege then n:=n+1; end;
  begin perform count(*) from public.rede_diario; raise exception 'R8 leu a tabela'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('role', 'postgres', true);
  select id into f from public.produtos where slug = 'pro-fundador';
  insert into public.acessos (user_id, produto_id, origem) values (u, f, 'cortesia');
  insert into public.richter_diario (dia, preco, preco_realizado, mvrv, zona, oferta_btc) values ('2024-04-20', 64000, 30000, 2.1333, 'intermediaria', 19687500);
  perform set_config('role', 'authenticated', true);
  r := public.serie_rede(0);
  if jsonb_array_length(r->'serie') <> 2 or (r->'serie'->1->5)::numeric <> 64000 or (r->'serie'->0->4)::numeric <> 900 then raise exception 'R9 %', r; end if; n:=n+1;
  r := public.serie_indicadores(0);
  if (r->'serie'->0->8)::numeric <> 19687500 then raise exception 'R10 oferta %', r; end if; n:=n+1;
  raise exception 'TESTES_OK %', n;
end $$;
