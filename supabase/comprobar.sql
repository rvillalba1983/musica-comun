-- comprobar.sql — SOLO LEE, no cambia nada. Pegar en Supabase → SQL Editor.
-- Son dos consultas y el SQL Editor solo enseña el resultado de la última: selecciona la primera y pulsa Run;
-- luego selecciona la segunda y pulsa Run.
-- Compara lo que hay en la base de datos con lo que dejan los SQL de este repo (ver README.md).
-- Cada fila dice OK, FALTA (está en el repo pero no en Supabase) o SOBRA (está en Supabase y ningún SQL la crea;
-- puede ser una política vieja inofensiva, p. ej. «jaleos: admin ve audio», o algo hecho a mano que no está en el repo).
-- Solo mira lo de los metrónomos, las métricas, los enlaces cortos y los avisos: no toca ni lista lo de Siguiente Capítulo.

with esperado(tipo, nombre) as (values
  ('tabla', 'jaleos'), ('tabla', 'metronomo_admins'), ('tabla', 'metronomo_marcajes'),
  ('tabla', 'metronomo_secuencias'), ('tabla', 'metronomo_usuarios'), ('tabla', 'metricas_uso'),
  ('tabla', 'enlaces_cortos'), ('tabla', 'avisos_practica'), ('tabla', 'avisos_clave'),
  ('tabla', 'metronomo_accesos'),
  ('función', 'es_admin_metronomo()'), ('función', 'metronomo_admin_ids()'),
  ('función', 'metronomo_entrar(text)'), ('función', 'metronomo_es_usuario()'),
  ('función', 'metronomo_mis_cuentas(text)'), ('función', 'metronomo_limite_audios()'),
  ('función', 'metronomo_limite_marcajes()'), ('función', 'metronomo_limite_secuencias()'),
  ('función', 'metronomo_limpiar_inactivos()'), ('función', 'metronomo_solo_nombre_pila()'),
  ('función', 'metronomo_solo_nombre_pila_usuario()'), ('función', 'metronomo_borrar_mis_datos()'),
  ('función', 'metricas_sumar(uuid,text,jsonb)'), ('función', 'metricas_resumen(date,date,text)'),
  ('función', 'metricas_personas(date,date)'), ('función', 'metronomo_apuntar_acceso()'),
  ('función', 'enlace_crear(text)'), ('función', 'enlace_leer(text)'),
  ('función', 'avisos_siguiente(smallint[],time without time zone,text,timestamp with time zone)'), ('función', 'avisos_publica()'),
  ('función', 'avisos_poner(text,text,smallint[],text,text)'), ('función', 'avisos_quitar(text)'), ('función', 'avisos_tomar(integer)'),
  ('política', 'jaleos · jaleos: todos leen'), ('política', 'jaleos · jaleos: cada uno añade'),
  ('política', 'jaleos · jaleos: dueño o autor borra'),
  ('política', 'metronomo_marcajes · marcajes: todos leen'), ('política', 'metronomo_marcajes · marcajes: cada uno añade'),
  ('política', 'metronomo_marcajes · marcajes: dueño cambia'), ('política', 'metronomo_marcajes · marcajes: dueño o autor borra'),
  ('política', 'metronomo_secuencias · secuencias: todos leen'), ('política', 'metronomo_secuencias · secuencias: cada uno añade'),
  ('política', 'metronomo_secuencias · secuencias: dueño cambia'), ('política', 'metronomo_secuencias · secuencias: dueño o autor borra'),
  ('política', 'metronomo_usuarios · usuarios: cada uno se ve'),
  ('política', 'storage.objects · jaleos: sube audio'), ('política', 'storage.objects · jaleos: ve audio'),
  ('política', 'storage.objects · jaleos: borra audio'),
  ('trigger', 'jaleos · metronomo_limite_audios'), ('trigger', 'jaleos · metronomo_nombre_pila'),
  ('trigger', 'metronomo_marcajes · metronomo_limite_marcajes'), ('trigger', 'metronomo_marcajes · metronomo_nombre_pila'),
  ('trigger', 'metronomo_secuencias · metronomo_limite_secuencias'), ('trigger', 'metronomo_secuencias · metronomo_nombre_pila'),
  ('trigger', 'metronomo_usuarios · metronomo_nombre_pila'), ('trigger', 'metronomo_usuarios · metronomo_apuntar_acceso'),
  ('restricción', 'jaleos_web_ok'), ('restricción', 'marcajes_web_ok'), ('restricción', 'secuencias_web_ok'),
  ('índice', 'metronomo_secuencias_autor_web_nombre'), ('índice', 'jaleos_web'), ('índice', 'metronomo_marcajes_web'),
  ('índice', 'metricas_uso_visitante'), ('índice', 'metronomo_accesos_dia'), ('índice', 'enlaces_cortos_uso'), ('índice', 'enlaces_cortos_creado'),
  ('índice', 'avisos_practica_proximo'), ('índice', 'avisos_practica_creado'),
  ('bucket', 'jaleos'),
  ('tarea', 'metronomo-limpiar-inactivos'), ('tarea', 'avisos-practica')
),
hay(tipo, nombre) as (
  select 'tabla', tablename::text from pg_tables
   where schemaname = 'public' and (tablename like 'metronomo%' or tablename in ('jaleos', 'metricas_uso', 'enlaces_cortos', 'avisos_practica', 'avisos_clave'))
  union all
  select 'función', p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 'metronomo%' or p.proname like 'metricas%' or p.proname like 'enlace\_%' or p.proname like 'avisos\_%' or p.proname = 'es_admin_metronomo')
  union all
  select 'política', case when schemaname = 'storage' then 'storage.' else '' end || tablename || ' · ' || policyname from pg_policies
   where (schemaname = 'public' and (tablename like 'metronomo%' or tablename in ('jaleos', 'metricas_uso', 'enlaces_cortos', 'avisos_practica', 'avisos_clave')))
      or (schemaname = 'storage' and policyname like 'jaleos:%')
  union all
  select 'trigger', c.relname || ' · ' || t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid
   join pg_namespace n on n.oid = c.relnamespace
   where not t.tgisinternal and n.nspname = 'public' and (c.relname like 'metronomo%' or c.relname = 'jaleos')
  union all
  select 'restricción', conname::text from pg_constraint where conname like '%web_ok'
  union all
  select 'índice', indexname::text from pg_indexes where schemaname = 'public'
   and indexname in ('metronomo_secuencias_autor_web_nombre', 'jaleos_web', 'metronomo_marcajes_web', 'metricas_uso_visitante', 'metronomo_accesos_dia',
                     'enlaces_cortos_uso', 'enlaces_cortos_creado', 'avisos_practica_proximo', 'avisos_practica_creado', 'metronomo_secuencias_autor_nombre')
  union all
  select 'bucket', id::text from storage.buckets where id = 'jaleos'
  union all
  select 'tarea', jobname::text from cron.job where jobname like 'metronomo%' or jobname = 'avisos-practica'
)
select coalesce(e.tipo, h.tipo) as tipo, coalesce(e.nombre, h.nombre) as nombre,
       case when h.nombre is null then 'FALTA' when e.nombre is null then 'SOBRA' else 'OK' end as estado
from esperado e full join hay h on h.tipo = e.tipo and h.nombre = e.nombre
order by (case when h.nombre is null then 0 when e.nombre is null then 1 else 2 end), 1, 2;

-- Segunda consulta: detalles que deben coincidir
select 'bucket jaleos' as que, format('público=%s, límite=%s bytes, tipos=%s', public, file_size_limit, allowed_mime_types) as valor,
       'público=true, límite=256000 bytes, tipos={audio/wav}' as debe_ser
  from storage.buckets where id = 'jaleos'
union all
select 'webs permitidas', pg_get_constraintdef(oid), 'flamenco, latino, autor, estilos' from pg_constraint where conname = 'jaleos_web_ok'
union all
select 'tarea diaria', schedule || ' → ' || command, '0 4 * * * → select public.metronomo_limpiar_inactivos()' from cron.job
 where jobname = 'metronomo-limpiar-inactivos'
union all
select 'administradores', count(*)::text, '1 (Lito)' from public.metronomo_admins;
