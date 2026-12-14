-- metricas.sql (14-dic) — Métricas de uso anónimas de todas las apps (metricas.js) y resumen para Lito.
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de Siguiente Capítulo). Se puede repetir sin problema.
-- Necesita es_admin_metronomo() (jaleos.sql del metrónomo flamenco), que ya existe.
--
-- Qué se guarda: por día, app, herramienta y un número al azar del navegador (no la IP, no la cuenta):
-- segundos de uso activo, usos y visitas. Nadie puede leer la tabla directamente; la web solo puede SUMAR
-- con metricas_sumar, y solo el administrador puede ver el resumen con metricas_resumen.
-- Se borra solo lo que tenga más de 25 meses.

create table if not exists public.metricas_uso (
  dia         date    not null,
  app         text    not null,
  herramienta text    not null,
  visitante   uuid    not null,
  segundos    integer not null default 0,
  usos        integer not null default 0,
  visitas     integer not null default 0,
  primary key (dia, app, herramienta, visitante)
);
create index if not exists metricas_uso_visitante on public.metricas_uso (visitante, dia);
alter table public.metricas_uso enable row level security;
revoke all on public.metricas_uso from anon, authenticated;

-- La web suma lo de los últimos minutos. p_filas = [[herramienta, segundos, usos, visitas], …]
create or replace function public.metricas_sumar(p_v uuid, p_app text, p_filas jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  hoy date := (now() at time zone 'Europe/Madrid')::date;
  f jsonb; n int := 0; h text;
begin
  if p_v is null or p_app is null or p_app !~ '^[a-z0-9-]{2,30}$' or jsonb_typeof(p_filas) is distinct from 'array' then
    return;
  end if;
  for f in select value from jsonb_array_elements(p_filas) loop
    n := n + 1;
    exit when n > 60;
    continue when jsonb_typeof(f) <> 'array' or jsonb_array_length(f) < 4;
    h := f->>0;
    continue when h is null or length(h) > 80 or h ~ '[<>"''\\[:cntrl:]]';
    begin
      insert into public.metricas_uso as m (dia, app, herramienta, visitante, segundos, usos, visitas)
      values (hoy, p_app, h, p_v,
              least(greatest((f->>1)::int, 0), 3600),
              least(greatest((f->>2)::int, 0), 500),
              least(greatest((f->>3)::int, 0), 5))
      on conflict (dia, app, herramienta, visitante) do update set
        segundos = least(m.segundos + excluded.segundos, 86400),
        usos     = least(m.usos + excluded.usos, 100000),
        visitas  = least(m.visitas + excluded.visitas, 1000);
    exception when invalid_text_representation or numeric_value_out_of_range then
      null;   -- fila mal formada: se ignora
    end;
  end loop;
  if random() < 0.01 then
    delete from public.metricas_uso where dia < hoy - interval '25 months';
  end if;
end $$;
revoke all on function public.metricas_sumar(uuid, text, jsonb) from public;
grant execute on function public.metricas_sumar(uuid, text, jsonb) to anon, authenticated;

-- Resumen para la página /musica-comun/metricas/ (solo el administrador).
-- p_por: 'dia' o 'mes'. Las filas de la app 'prueba' (pruebas de desarrollo) no cuentan.
create or replace function public.metricas_resumen(p_desde date, p_hasta date, p_por text default 'dia')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin_metronomo() then
    raise exception 'Solo el administrador puede ver las métricas' using errcode = '42501';
  end if;
  with
  primera as (
    select visitante, min(dia) as dia0 from public.metricas_uso where app <> 'prueba' group by visitante
  ),
  base as (
    select m.*, p.dia0,
           case when p_por = 'mes' then date_trunc('month', m.dia)::date else m.dia end as periodo,
           (p.dia0 between p_desde and p_hasta) as nuevo_rango,
           (case when p_por = 'mes' then date_trunc('month', p.dia0)::date else p.dia0 end)
             = (case when p_por = 'mes' then date_trunc('month', m.dia)::date else m.dia end) as nuevo_periodo
    from public.metricas_uso m join primera p using (visitante)
    where m.dia between p_desde and p_hasta and m.app <> 'prueba'
  ),
  serie as (
    select periodo,
           case when grouping(app) = 1 then '*' else app end as app,
           count(distinct visitante) as usuarios,
           count(distinct visitante) filter (where nuevo_periodo) as nuevos,
           coalesce(sum(visitas)  filter (where herramienta = ''), 0) as visitas,
           coalesce(sum(segundos) filter (where herramienta = ''), 0) as segundos
    from base group by grouping sets ((periodo, app), (periodo))
  ),
  totales as (
    select case when grouping(app) = 1 then '*' else app end as app,
           count(distinct visitante) as usuarios,
           count(distinct visitante) filter (where nuevo_rango) as nuevos,
           coalesce(sum(visitas)  filter (where herramienta = ''), 0) as visitas,
           coalesce(sum(segundos) filter (where herramienta = ''), 0) as segundos
    from base group by grouping sets ((app), ())
  ),
  herramientas as (
    select case when grouping(app) = 1 then '*' else app end as app, herramienta,
           count(distinct visitante) as usuarios, sum(usos) as usos, sum(segundos) as segundos
    from base where herramienta <> '' group by grouping sets ((app, herramienta), (herramienta))
  )
  select jsonb_build_object(
    'desde', p_desde, 'hasta', p_hasta, 'por', p_por,
    'siempre', (select count(*) from primera),
    'totales', coalesce((select jsonb_agg(to_jsonb(t)) from totales t), '[]'::jsonb),
    'serie', coalesce((select jsonb_agg(to_jsonb(s) order by s.periodo) from serie s), '[]'::jsonb),
    'herramientas', coalesce((select jsonb_agg(to_jsonb(h) order by h.segundos desc, h.usos desc) from herramientas h), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.metricas_resumen(date, date, text) from public;
grant execute on function public.metricas_resumen(date, date, text) to authenticated;
