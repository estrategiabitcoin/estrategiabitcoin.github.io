-- Abertura, máxima e mínima diárias do Bitview (CC BY 4.0), base das velas semanais e do motor do Laboratório.
-- Nível 9: não vão ao site como estão. Aplicada em 19/12/2026.
insert into public.bitview_mapa (chave, serie, nivel, zero_ok, escala, casas) values
  ('abertura', 'price_open', 9, false, 1, 2),
  ('maxima',   'price_high', 9, false, 1, 2),
  ('minima',   'price_low',  9, false, 1, 2)
on conflict (chave) do nothing;
select public.coletar_bitview(0, array['abertura','maxima','minima'], false);
