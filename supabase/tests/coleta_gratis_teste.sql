-- Testes da coleta grátis (_gravar_coleta_gratis, _bgeometrics, _subsidio_na_data). Desfaz tudo.
-- Não busca nada na internet: usa dados fixos. Saída esperada: ERRO "TESTES_OK n".
do $$
declare r jsonb; n int := 0; v_cm jsonb; v_ex jsonb; u uuid := gen_random_uuid();
begin
  v_cm := '[{"asset":"btc","time":"2024-04-19T00:00:00.000000000Z","PriceUSD":"63000.5","CapMrktCurUSD":"1240000000000","CapMVRVCur":"2.5","SplyCur":"19687000","HashRate":"616100000"},
            {"asset":"btc","time":"2024-04-20T00:00:00.000000000Z","PriceUSD":"64000","CapMrktCurUSD":"1260000000000","CapMVRVCur":"3.2","SplyCur":"19687500","HashRate":"620000000"},
            {"asset":"btc","time":"2024-04-21T00:00:00.000000000Z","PriceUSD":"64100","CapMrktCurUSD":"1262000000000","CapMVRVCur":null,"SplyCur":"19688000","HashRate":null},
            {"asset":"btc","time":"2099-01-01T00:00:00.000000000Z","PriceUSD":"1","CapMrktCurUSD":"1","CapMVRVCur":"1","SplyCur":"1","HashRate":"1"}]';
  v_ex := '{"DiffLast":[{"time":"2024-04-19T00:00:00.000000000Z","DiffLast":"86388558925171.02"}],
            "BlkCnt":[{"time":"2024-04-19T00:00:00.000000000Z","BlkCnt":"150"}]}';

  r := public._gravar_coleta_gratis(v_cm, v_ex, '{"2024-04-19": 52000}', '{"2024-04-19": 21000, "2024-04-20": 21010}');
  if (r->>'richter')::int <> 2 then raise exception 'C1 richter %', r; end if; n:=n+1;
  if (r->>'rede')::int <> 2 then raise exception 'C2 rede %', r; end if; n:=n+1;
  if exists (select 1 from public.richter_diario where dia > current_date) then raise exception 'C3 dia futuro gravado'; end if; n:=n+1;
  -- preço realizado = 1,24 tri / 2,5 / 19.687.000 = 25.194,29
  if (select preco_realizado from public.richter_diario where dia = '2024-04-19') <> 25194.29 then
    raise exception 'C4 preço realizado %', (select preco_realizado from public.richter_diario where dia = '2024-04-19'); end if; n:=n+1;
  if (select abs(mvrv - preco / preco_realizado) > 0.001 from public.richter_diario where dia = '2024-04-19') then raise exception 'C5 mvrv'; end if; n:=n+1;
  if (select zona from public.richter_diario where dia = '2024-04-20') <> 'euforia' then raise exception 'C6 zona'; end if; n:=n+1;
  if (select custo_curto from public.richter_diario where dia = '2024-04-19') <> 52000
     or (select custo_curto from public.richter_diario where dia = '2024-04-20') is not null then raise exception 'C7 sth'; end if; n:=n+1;
  if (select hashrate_ehs from public.rede_diario where dia = '2024-04-19') <> 616.1 then raise exception 'C8 hashrate em EH/s'; end if; n:=n+1;
  if (select emissao_btc from public.rede_diario where dia = '2024-04-19') <> 150 * 6.25 then raise exception 'C9 emissão por blocos'; end if; n:=n+1;
  if (select emissao_btc from public.rede_diario where dia = '2024-04-20') <> 144 * 3.125 then raise exception 'C10 emissão estimada pós-halving'; end if; n:=n+1;
  if (select dificuldade from public.rede_diario where dia = '2024-04-19') <> 86388558925171.02 then raise exception 'C11 dificuldade'; end if; n:=n+1;

  -- Reenvio sem o STH não apaga o que já havia.
  r := public._gravar_coleta_gratis(v_cm, '{}', '{}', '{}');
  if (select custo_curto from public.richter_diario where dia = '2024-04-19') <> 52000 then raise exception 'C12 sth apagado'; end if; n:=n+1;
  if (select dificuldade from public.rede_diario where dia = '2024-04-19') is null then raise exception 'C13 dificuldade apagada'; end if; n:=n+1;

  -- Dado do nó próprio não é sobrescrito.
  update public.richter_diario set fonte = 'no-proprio', preco_realizado = 30000, mvrv = round(63000.5 / 30000, 4) where dia = '2024-04-19';
  update public.rede_diario set fonte = 'no-proprio', hashrate_ehs = 700 where dia = '2024-04-19';
  r := public._gravar_coleta_gratis(v_cm, '{}', '{}', '{}');
  if (select preco_realizado from public.richter_diario where dia = '2024-04-19') <> 30000 then raise exception 'C14 nó sobrescrito'; end if; n:=n+1;
  if (select hashrate_ehs from public.rede_diario where dia = '2024-04-19') <> 700 then raise exception 'C15 rede do nó sobrescrita'; end if; n:=n+1;
  if (r->>'richter')::int <> 1 then raise exception 'C16 contagem com nó %', r; end if; n:=n+1;

  if public._subsidio_na_data('2012-11-27') <> 50 or public._subsidio_na_data('2016-07-09') <> 12.5
     or public._subsidio_na_data('2026-12-10') <> 3.125 then raise exception 'C17 subsídio'; end if; n:=n+1;

  -- Ninguém de fora roda a coleta nem lê o log.
  insert into auth.users (id, email, instance_id, aud, role) values (u, 'coleta@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  begin perform public.coletar_gratis(); raise exception 'C18 membro coletou'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public._gravar_coleta_gratis('[]', '{}', '{}', '{}'); raise exception 'C19 membro gravou'; exception when insufficient_privilege then n:=n+1; end;
  begin perform count(*) from public.coleta_log; raise exception 'C20 leu o log'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('role', 'anon', true);
  begin perform public._baixar_json('https://exemplo.com'); raise exception 'C21 anônimo baixou'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('role', 'postgres', true);

  raise exception 'TESTES_OK %', n;
end $$;
