-- Testes dos textos do Substack no site. Roda tudo e desfaz no fim. Saída esperada: ERRO "TESTES_OK 22".
do $$
declare g uuid := gen_random_uuid(); s uuid := gen_random_uuid(); p uuid := gen_random_uuid(); a uuid := gen_random_uuid(); r jsonb; n int := 0;
  lote jsonb := '[{"slug":"tst-aberto","titulo":"Aberto","nivel":"aberto","publicado_em":"2025-05-01T12:00:00Z","palavras":3,"html":"<p>livre</p>"},
                  {"slug":"tst-pago","titulo":"Pago","nivel":"pago","publicado_em":"2025-06-01T12:00:00Z","palavras":3,"html":"<p>SEGREDO</p>"},
                  {"slug":"tst-duvida","titulo":"Dúvida","nivel":"xyz","publicado_em":"2024-06-01T12:00:00Z","palavras":3,"html":"<p>SEGREDO2</p>"}]';
begin
  insert into auth.users (id, email, instance_id, aud, role) select u, 'tst-' || u || '@exemplo.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated' from unnest(array[g,s,p,a]) u;
  insert into public.acessos (user_id, produto_id, origem, expira_em) select s, id, 'compra', now() + interval '1 day' from public.produtos where slug = 'eb-essencial';
  insert into public.acessos (user_id, produto_id, origem, expira_em) select p, id, 'compra', now() + interval '1 day' from public.produtos where slug = 'eb-inteligencia';
  update public.profiles set papel = 'admin' where id = a;
  -- quem não é admin não importa, não lista rascunho, não publica
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true);
  begin perform public.admin_importar_textos(lote); raise exception 'T1'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.admin_textos(); raise exception 'T2'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.admin_publicar_textos(array['tst-pago'], true); raise exception 'T3'; exception when insufficient_privilege then n:=n+1; end;
  -- admin importa; entra como rascunho
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  if public.admin_importar_textos(lote) <> 3 then raise exception 'T4'; end if; n:=n+1;
  if public.texto_ler('tst-aberto')->>'erro' is null then raise exception 'T5 rascunho apareceu'; end if; n:=n+1;
  if public.admin_publicar_textos(array['tst-aberto','tst-pago','tst-duvida'], true) <> 3 then raise exception 'T6'; end if; n:=n+1;
  -- visitante: lista sim, corpo pago não, tabela não, ebook não
  perform set_config('role','anon',true); perform set_config('request.jwt.claims','{"role":"anon"}',true);
  r := public.textos_lista(); if (r->>'le_pagos')::boolean or r::text like '%SEGREDO%' or r::text not like '%tst-pago%' then raise exception 'T7 %', r; end if; n:=n+1;
  if public.texto_ler('tst-aberto')->>'html' <> '<p>livre</p>' then raise exception 'T8'; end if; n:=n+1;
  r := public.texto_ler('tst-pago'); if (r->>'liberado')::boolean or r::text like '%SEGREDO%' then raise exception 'T9 %', r; end if; n:=n+1;
  r := public.texto_ler('tst-duvida'); if r->>'nivel' <> 'pago' or r::text like '%SEGREDO%' then raise exception 'T10 %', r; end if; n:=n+1;
  begin perform 1 from public.textos_corpo; raise exception 'T11'; exception when insufficient_privilege then n:=n+1; end;
  begin perform public.textos_ebook(); raise exception 'T12'; exception when insufficient_privilege then n:=n+1; end;
  -- conta grátis: igual ao visitante
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',g,'role','authenticated')::text, true);
  r := public.texto_ler('tst-pago'); if (r->>'liberado')::boolean or r::text like '%SEGREDO%' then raise exception 'T13'; end if; n:=n+1;
  begin perform public.textos_ebook(); raise exception 'T14'; exception when insufficient_privilege then n:=n+1; end;
  begin perform 1 from public.textos_corpo; raise exception 'T15'; exception when insufficient_privilege then n:=n+1; end;
  -- Essencial não lê nem abre o ebook; Pro lê; o ebook só leva os pagos e filtra o ano
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true);
  r := public.texto_ler('tst-pago'); if (r->>'liberado')::boolean or r::text like '%SEGREDO%' then raise exception 'T16'; end if; n:=n+1;
  begin perform public.textos_ebook(); raise exception 'T16b'; exception when insufficient_privilege then n:=n+1; end;
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true);
  r := public.textos_ebook(2025); if r::text not like '%SEGREDO%' or r::text like '%SEGREDO2%' or r::text like '%livre%' then raise exception 'T17 %', r; end if; n:=n+1;
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true);
  if public.texto_ler('tst-pago')->>'html' <> '<p>SEGREDO</p>' then raise exception 'T18'; end if; n:=n+1;
  -- acesso vencido fecha
  perform set_config('role','postgres',true); update public.acessos set expira_em = now() - interval '1 minute' where user_id = p;
  perform set_config('role','authenticated',true);
  if (public.texto_ler('tst-pago')->>'liberado')::boolean then raise exception 'T19'; end if; n:=n+1;
  -- reimportar mantém publicado; despublicar esconde
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  perform public.admin_importar_textos(lote); if public.texto_ler('tst-aberto')->>'erro' is not null then raise exception 'T20'; end if; n:=n+1;
  perform public.admin_publicar_textos(array['tst-aberto'], false); if public.texto_ler('tst-aberto')->>'erro' is null then raise exception 'T21'; end if; n:=n+1;
  raise exception 'TESTES_OK %', n;
end $$;
