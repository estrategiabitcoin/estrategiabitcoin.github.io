-- Textos gratuitos novos do Substack entram sozinhos em /textos/, uma vez por dia (pg_cron, 19h40 de Brasília).
-- Só o que o Substack marca como "everyone" e sem corte de paywall. Texto que já está no banco não é tocado.
-- Os pagos não passam por aqui (o Substack só entrega a prévia sem login): entram pela rotina semanal no Chrome do fundador.
create or replace function public.coletar_textos_gratis()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_base constant text := 'https://estrategiabitcoin.substack.com'; v_st integer; v_c text; j jsonb; s text;
  v_novos text[] := '{}'; v_pulados text[] := '{}'; v_erros text[] := '{}'; v_res jsonb;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '30000');
  begin
    select g.status, g.content into v_st, v_c from extensions.http_get(v_base || '/feed') g;
    if v_st <> 200 then raise exception 'HTTP %', v_st; end if;
  exception when others then
    v_res := jsonb_build_object('ok', false, 'fonte', 'textos', 'erro', 'feed: ' || sqlerrm);
    insert into public.coleta_log (ok, resultado) values (false, v_res); return v_res;
  end;
  for s in select distinct m[1] from regexp_matches(v_c, '<link>https://estrategiabitcoin\.substack\.com/p/([a-z0-9-]+)</link>', 'g') m
           where not exists (select 1 from public.textos t where t.slug = m[1]) loop
    begin
      select g.status, g.content into v_st, v_c from extensions.http_get(v_base || '/api/v1/posts/' || s) g;
      if v_st <> 200 then raise exception 'HTTP %', v_st; end if;
      j := v_c::jsonb;
      if j->>'audience' is distinct from 'everyone' or j->>'type' is distinct from 'newsletter'
         or coalesce(j->>'body_html', '') = '' or j->>'body_html' like '%paywall-jump%' then
        v_pulados := v_pulados || s; continue;
      end if;
      insert into public.textos (slug, titulo, subtitulo, nivel, publicado_em, palavras, publicado)
      values (s, left(j->>'title', 300), nullif(left(j->>'subtitle', 600), ''), 'aberto', (j->>'post_date')::timestamptz,
              coalesce((j->>'wordcount')::integer, 0), true) on conflict (slug) do nothing;
      if found then insert into public.textos_corpo (slug, html) values (s, j->>'body_html'); v_novos := v_novos || s; end if;
    exception when others then v_erros := v_erros || (s || ': ' || sqlerrm);
    end;
  end loop;
  v_res := jsonb_build_object('ok', cardinality(v_erros) = 0, 'fonte', 'textos', 'novos', to_jsonb(v_novos), 'pulados', to_jsonb(v_pulados), 'erros', to_jsonb(v_erros));
  insert into public.coleta_log (ok, resultado) values (cardinality(v_erros) = 0, v_res);
  return v_res;
end $$;
revoke all on function public.coletar_textos_gratis() from public, anon, authenticated;
select cron.schedule('eb-textos-gratis', '40 22 * * *', 'select public.coletar_textos_gratis()');
