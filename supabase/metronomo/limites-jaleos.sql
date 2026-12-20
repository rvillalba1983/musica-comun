-- limites-jaleos.sql (14-dic, pedido de Lito). Ejecutar una vez en Supabase → SQL Editor. Se puede repetir.
-- Va después de limites.sql y webs.sql (ya ejecutados).
--
-- Límite de audios por usuario y web (el autor, en metronomo_admins, no tiene ninguno):
--   · 2 audios de cada sonido (palma clara, cajón grave, clave, conga…)
--   · EXCEPTO jaleos (coros en el latino): 2 audios de cada frase («¡Olé!», «¡Arsa!»…), no 2 en total.
-- Antes los jaleos contaban todos juntos como un solo sonido: solo se podían subir 2 en total.
-- La web (grabador.js de musica-comun) avisa con la misma regla antes de subir.
-- NO toca auth.users (compartido con Siguiente Capítulo).

create or replace function public.metronomo_limite_audios()
returns trigger language plpgsql security definer set search_path = public as $$
declare inst text := split_part(new.ruta, '/', 2);
begin
  if public.es_admin_metronomo() then return new; end if;
  if inst = 'jaleo' then
    if (select count(*) from jaleos where autor = new.autor and web = new.web
          and split_part(ruta, '/', 2) = 'jaleo' and texto is not distinct from new.texto) >= 2 then
      raise exception 'Límite: puedes tener 2 audios de cada frase de jaleo. Borra uno de los tuyos o elige otra frase.' using errcode = 'P0001';
    end if;
  elsif (select count(*) from jaleos where autor = new.autor and web = new.web and split_part(ruta, '/', 2) = inst) >= 2 then
    raise exception 'Límite: puedes tener 2 audios de cada sonido. Borra uno de los tuyos para subir otro.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- El disparador ya existe (limites.sql); se vuelve a crear por si acaso
drop trigger if exists metronomo_limite_audios on public.jaleos;
create trigger metronomo_limite_audios before insert on public.jaleos
  for each row execute function public.metronomo_limite_audios();

-- Comprobación: debe salir «jaleo» en la definición
select position('jaleo' in pg_get_functiondef('public.metronomo_limite_audios()'::regprocedure)) > 0 as regla_jaleos_puesta;
