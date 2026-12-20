-- privacidad.sql (14-dic, revisión legal). Ejecutar una vez en Supabase → SQL Editor, después de limites.sql y
-- webs.sql. Se puede repetir sin problema.
--
-- 1) Lo que se sube es público (cualquiera puede leer estas tablas), así que solo se guarda el nombre de pila:
--    se recortan los nombres completos que ya había. Desde ahora la web solo manda el nombre de pila.
-- 2) «Borrar mis datos»: cada persona puede borrar de golpe todo lo suyo de los metrónomos (sonidos, marcajes,
--    secuencias y su alta). No toca la cuenta de Google (auth.users), que comparte Siguiente Capítulo.
--    Los archivos .wav los borra la web antes de llamar a la función (y limpiarHuerfanos recoge los restos).

-- 1) Solo nombre de pila
update public.jaleos               set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_marcajes   set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_secuencias set autor_nombre = split_part(btrim(autor_nombre), ' ', 1) where autor_nombre like '% %';
update public.metronomo_usuarios   set nombre       = split_part(btrim(nombre), ' ', 1)       where nombre like '% %';

-- Por si una versión antigua de la web manda aún el nombre completo: se recorta al guardar.
create or replace function public.metronomo_solo_nombre_pila()
returns trigger language plpgsql as $$
begin
  if new.autor_nombre is not null then new.autor_nombre := left(split_part(btrim(new.autor_nombre), ' ', 1), 40); end if;
  return new;
end $$;
drop trigger if exists metronomo_nombre_pila on public.jaleos;
create trigger metronomo_nombre_pila before insert or update on public.jaleos
  for each row execute function public.metronomo_solo_nombre_pila();
drop trigger if exists metronomo_nombre_pila on public.metronomo_marcajes;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_marcajes
  for each row execute function public.metronomo_solo_nombre_pila();
drop trigger if exists metronomo_nombre_pila on public.metronomo_secuencias;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_secuencias
  for each row execute function public.metronomo_solo_nombre_pila();

create or replace function public.metronomo_solo_nombre_pila_usuario()
returns trigger language plpgsql as $$
begin
  if new.nombre is not null then new.nombre := left(split_part(btrim(new.nombre), ' ', 1), 40); end if;
  return new;
end $$;
drop trigger if exists metronomo_nombre_pila on public.metronomo_usuarios;
create trigger metronomo_nombre_pila before insert or update on public.metronomo_usuarios
  for each row execute function public.metronomo_solo_nombre_pila_usuario();

-- 2) Borrar mis datos (lo llama la web con la sesión de la persona; el autor de la web no puede usarlo)
create or replace function public.metronomo_borrar_mis_datos()
returns json language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); a int; m int; s int;
begin
  if yo is null then raise exception 'No has entrado' using errcode = 'P0001'; end if;
  if public.es_admin_metronomo() then raise exception 'La cuenta del autor no se borra desde aquí' using errcode = 'P0001'; end if;
  delete from jaleos where autor = yo;               get diagnostics a = row_count;
  delete from metronomo_marcajes where autor = yo;   get diagnostics m = row_count;
  delete from metronomo_secuencias where autor = yo; get diagnostics s = row_count;
  delete from metronomo_usuarios where user_id = yo;
  return json_build_object('audios', a, 'marcajes', m, 'secuencias', s);
end $$;
revoke execute on function public.metronomo_borrar_mis_datos() from public, anon;
grant execute on function public.metronomo_borrar_mis_datos() to authenticated;

-- Comprobación: no debe quedar ningún nombre con espacios
select 'jaleos' as tabla, count(*) filter (where autor_nombre like '% %') as con_apellidos from public.jaleos
union all select 'marcajes', count(*) filter (where autor_nombre like '% %') from public.metronomo_marcajes
union all select 'secuencias', count(*) filter (where autor_nombre like '% %') from public.metronomo_secuencias
union all select 'usuarios', count(*) filter (where nombre like '% %') from public.metronomo_usuarios;
