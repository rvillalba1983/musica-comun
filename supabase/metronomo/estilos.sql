-- estilos.sql (13-dic): cuarta web del metrónomo en el mismo Supabase.
--   'estilos' → https://rvillalba1983.github.io/metronomo-estilos/
-- Ejecutar UNA vez en Supabase → SQL Editor (después de webs.sql, que ya está ejecutado). Se puede repetir.
--
-- Qué hace: deja que las filas de audios, marcajes y secuencias lleven web = 'estilos'.
-- Todo lo demás (límites por web, usuarios, administrador, cuentas) ya funciona por web desde webs.sql.
-- NO se toca auth.users (compartido con Siguiente Capítulo).
--
-- Además, a mano, en Supabase → Authentication → URL Configuration → Redirect URLs, añadir:
--   https://rvillalba1983.github.io/metronomo-estilos/**

alter table public.jaleos               drop constraint if exists jaleos_web_ok;
alter table public.metronomo_marcajes   drop constraint if exists marcajes_web_ok;
alter table public.metronomo_secuencias drop constraint if exists secuencias_web_ok;
alter table public.jaleos               add constraint jaleos_web_ok     check (web in ('flamenco','latino','autor','estilos'));
alter table public.metronomo_marcajes   add constraint marcajes_web_ok   check (web in ('flamenco','latino','autor','estilos'));
alter table public.metronomo_secuencias add constraint secuencias_web_ok check (web in ('flamenco','latino','autor','estilos'));

-- Comprobación: debe salir 'estilos' en las tres restricciones
select conname, pg_get_constraintdef(oid) from pg_constraint where conname like '%web_ok';
