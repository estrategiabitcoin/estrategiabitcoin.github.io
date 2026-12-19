-- Indicadores técnicos do EB (19/12/2026), calculados do preço diário do Bitview (CC BY 4.0).
-- Semana = segunda a domingo; o valor semanal fica no domingo, só para semanas fechadas.
-- Referência em Python: lab/tecnicos.py (os dois dão o mesmo número).
insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('vela_o','ext:eb-tecnicos',0,true,1,2), ('vela_h','ext:eb-tecnicos',0,true,1,2),
  ('vela_l','ext:eb-tecnicos',0,true,1,2), ('vela_c','ext:eb-tecnicos',0,true,1,2),
  ('ta_rsi','ext:eb-tecnicos',0,true,1,4), ('ta_macd','ext:eb-tecnicos',0,true,1,4),
  ('ta_macd_sinal','ext:eb-tecnicos',0,true,1,4), ('ta_bb_sup','ext:eb-tecnicos',0,true,1,2),
  ('ta_bb_inf','ext:eb-tecnicos',0,true,1,2), ('ta_bb_larg','ext:eb-tecnicos',0,true,1,4),
  ('ta_ema21','ext:eb-tecnicos',0,true,1,2), ('ta_ema55','ext:eb-tecnicos',0,true,1,2),
  ('ta_mayer','ext:eb-tecnicos',0,true,1,4), ('ta_z200','ext:eb-tecnicos',0,true,1,4),
  ('ta_tend','ext:eb-tecnicos',2,true,1,4)
on conflict (chave) do nothing;

create or replace function public.calcular_tecnicos()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; i int := 0; n int := 0;
  -- semanal
  e12 float8; e26 float8; es float8; e21 float8; e55 float8; mg float8; mp float8; cprev float8; m float8;
  a12 constant float8 := 2.0/13; a26 constant float8 := 2.0/27; a9 constant float8 := 2.0/10;
  a21 constant float8 := 2.0/22; a55 constant float8 := 2.0/56;
  -- diário (força da tendência, EWMAC 16/64, 32/128, 64/256)
  f16 float8; f64 float8; f32 float8; f128 float8; f256 float8; var float8 := 0; pprev float8; ret float8; vol float8; t float8;
  av constant float8 := 2.0/37;
begin
  perform set_config('statement_timeout', '0', true);
  create temp table if not exists _ta (chave text, dia date, v float8) on commit drop;
  truncate _ta;

  -- velas semanais + médias móveis de 20 semanas (Bollinger), só semanas fechadas no domingo
  for r in
    with d as (select dia, max(v) filter (where chave='abertura') o, max(v) filter (where chave='maxima') h,
                      max(v) filter (where chave='minima') l, max(v) filter (where chave='preco') c
               from bitview_diario where chave in ('abertura','maxima','minima','preco') group by dia),
    w as (select (date_trunc('week', dia)::date + 6) dom,
                 (array_agg(o order by dia))[1] o, max(h) h, min(l) l, (array_agg(c order by dia desc))[1] c,
                 max(dia) ult
          from d where c is not null group by 1),
    w2 as (select *, avg(c) over j mm, stddev_pop(c) over j dp, count(*) over j q
           from w where ult = dom window j as (order by dom rows 19 preceding))
    select * from w2 order by dom
  loop
    insert into _ta values ('vela_o', r.dom, r.o), ('vela_h', r.dom, r.h), ('vela_l', r.dom, r.l), ('vela_c', r.dom, r.c);
    if r.q = 20 then
      insert into _ta values ('ta_bb_sup', r.dom, r.mm + 2*r.dp), ('ta_bb_inf', r.dom, r.mm - 2*r.dp), ('ta_bb_larg', r.dom, 4*r.dp/r.mm*100);
    end if;
    if i = 0 then
      e12 := r.c; e26 := r.c; e21 := r.c; e55 := r.c; es := 0;
    else
      e12 := (1-a12)*e12 + a12*r.c; e26 := (1-a26)*e26 + a26*r.c;
      e21 := (1-a21)*e21 + a21*r.c; e55 := (1-a55)*e55 + a55*r.c;
      es := (1-a9)*es + a9*(e12 - e26);
      if i = 1 then mg := greatest(r.c - cprev, 0); mp := greatest(cprev - r.c, 0);
      else mg := (13*mg + greatest(r.c - cprev, 0))/14; mp := (13*mp + greatest(cprev - r.c, 0))/14; end if;
    end if;
    m := e12 - e26;
    insert into _ta values ('ta_macd', r.dom, m/r.c*100), ('ta_macd_sinal', r.dom, es/r.c*100);
    if i >= 14 then insert into _ta values ('ta_rsi', r.dom, case when mp = 0 then 100 else 100 - 100/(1 + mg/mp) end); end if;
    if i >= 21 then insert into _ta values ('ta_ema21', r.dom, e21); end if;
    if i >= 55 then insert into _ta values ('ta_ema55', r.dom, e55); end if;
    cprev := r.c; i := i + 1;
  end loop;

  -- diário: múltiplo de Mayer, z-score de 200 dias e força da tendência
  i := 0;
  for r in
    select dia, v c, avg(v) over j mm, stddev_pop(v) over j dp, count(*) over j q
    from bitview_diario where chave = 'preco' and v > 0
    window j as (order by dia rows 199 preceding) order by dia
  loop
    if r.q = 200 then
      insert into _ta values ('ta_mayer', r.dia, r.c/r.mm), ('ta_z200', r.dia, (r.c - r.mm)/nullif(r.dp, 0));
    end if;
    if i = 0 then f16 := r.c; f64 := r.c; f32 := r.c; f128 := r.c; f256 := r.c; var := 0;
    else
      ret := r.c/pprev - 1; var := (1-av)*var + av*ret*ret;
      f16 := (1-2.0/17)*f16 + 2.0/17*r.c; f64 := (1-2.0/65)*f64 + 2.0/65*r.c;
      f32 := (1-2.0/33)*f32 + 2.0/33*r.c; f128 := (1-2.0/129)*f128 + 2.0/129*r.c;
      f256 := (1-2.0/257)*f256 + 2.0/257*r.c;
    end if;
    vol := sqrt(var)*r.c;
    if i >= 256 and vol > 0 then
      t := ( greatest(-20, least(20, (f16 - f64)/vol*3.75))
           + greatest(-20, least(20, (f32 - f128)/vol*2.65))
           + greatest(-20, least(20, (f64 - f256)/vol*1.87)) ) / 3 * 1.1;
      insert into _ta values ('ta_tend', r.dia, greatest(-20, least(20, t)));
    end if;
    pprev := r.c; i := i + 1;
  end loop;

  insert into bitview_diario (chave, dia, v) select chave, dia, v from _ta
  on conflict (chave, dia) do update set v = excluded.v;
  get diagnostics n = row_count;
  insert into coleta_log (ok, resultado) values (true, jsonb_build_object('ok', true, 'fonte', 'eb-tecnicos', 'linhas', n));
  return jsonb_build_object('ok', true, 'linhas', n);
end $$;

select public.calcular_tecnicos();
select cron.schedule('eb-tecnicos', '15 5 * * *', 'select public.calcular_tecnicos()');
