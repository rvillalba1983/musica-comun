-- enlaces-cortos.sql (20-dic) — Enlaces cortos de todas las apps (Enlaces.acortar en v1/base/enlaces.js).
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de Siguiente Capítulo). Se puede repetir sin problema.
-- No necesita nada de antes (no usa cuentas ni otras tablas).
--
-- Para qué: un enlace con datos (un concierto de Directo con muchas letras, una rutina larga…) puede tener
-- decenas de miles de caracteres y no cabe en un código QR ni en algunos mensajes. Entonces la app guarda aquí
-- la dirección entera y comparte una corta: /directo/?e=Ab3xK9Qm. Al abrirla, la app pide la dirección
-- entera y salta a ella.
--
-- Qué se guarda: solo la dirección (ruta de la app + datos del enlace: tempo, palo, setlist, letras…), nunca
-- audio, ni quién la creó, ni la IP. Nadie puede leer la tabla ni listarla: solo crear con enlace_crear y
-- leer UNO sabiendo su código con enlace_leer. La misma dirección da siempre el mismo código.
-- Límites contra abusos: 100 000 caracteres por enlace, 300 enlaces nuevos por hora entre todos y 20 000
-- en total. Se borra solo lo que lleva más de un año sin abrirse.

create table if not exists public.enlaces_cortos (
  id      text        primary key,
  huella  text        not null unique,          -- md5 de la dirección (para no repetir)
  dir     text        not null,
  creado  timestamptz not null default now(),
  abierto timestamptz,
  veces   integer     not null default 0,
  constraint enlaces_cortos_dir_ok check (length(dir) <= 100000 and dir ~ '^/[a-z0-9-]{2,40}/')
);
create index if not exists enlaces_cortos_uso on public.enlaces_cortos (coalesce(abierto, creado));
create index if not exists enlaces_cortos_creado on public.enlaces_cortos (creado);
alter table public.enlaces_cortos enable row level security;
revoke all on public.enlaces_cortos from anon, authenticated;

-- Crea (o reutiliza) el código de una dirección. p_dir = '/app/…' (misma web, sin dominio).
create or replace function public.enlace_crear(p_dir text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  h text := md5(coalesce(p_dir, ''));
  abc constant text := 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';   -- sin l, I, O, 0, 1
  nuevo text; b bytea; i int; intento int := 0;
begin
  if p_dir is null or length(p_dir) > 100000 or p_dir !~ '^/[a-z0-9-]{2,40}/' or p_dir ~ '[[:cntrl:]]' then
    raise exception 'Enlace no válido' using errcode = '22023';
  end if;
  select id into nuevo from public.enlaces_cortos where huella = h;
  if found then return nuevo; end if;
  if (select count(*) from public.enlaces_cortos where creado > now() - interval '1 hour') >= 300
     or (select count(*) from public.enlaces_cortos) >= 20000 then
    raise exception 'Demasiados enlaces cortos ahora; prueba más tarde' using errcode = '54000';
  end if;
  loop
    intento := intento + 1;
    b := uuid_send(gen_random_uuid());
    nuevo := '';
    for i in 0..7 loop
      nuevo := nuevo || substr(abc, 1 + get_byte(b, i) % length(abc), 1);
    end loop;
    begin
      insert into public.enlaces_cortos (id, huella, dir) values (nuevo, h, p_dir);
      exit;
    exception when unique_violation then
      -- otra pestaña creó la misma dirección a la vez: se devuelve la suya
      select id into nuevo from public.enlaces_cortos where huella = h;
      if found then return nuevo; end if;
      if intento >= 5 then raise; end if;   -- código repetido (muy raro): se prueba otro
    end;
  end loop;
  if random() < 0.02 then
    delete from public.enlaces_cortos where coalesce(abierto, creado) < now() - interval '1 year';
  end if;
  return nuevo;
end $$;
revoke all on function public.enlace_crear(text) from public;
grant execute on function public.enlace_crear(text) to anon, authenticated;

-- Devuelve la dirección de un código (o null si no existe o ya se borró) y apunta que se ha abierto.
create or replace function public.enlace_leer(p_id text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare d text;
begin
  if p_id is null or p_id !~ '^[a-zA-Z0-9]{6,16}$' then return null; end if;
  update public.enlaces_cortos set abierto = now(), veces = least(veces + 1, 1000000000)
   where id = p_id returning dir into d;
  return d;
end $$;
revoke all on function public.enlace_leer(text) from public;
grant execute on function public.enlace_leer(text) to anon, authenticated;
