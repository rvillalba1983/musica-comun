-- Marcajes propios del metrónomo flamenco en Supabase.
-- Requiere haber ejecutado antes supabase/jaleos.sql (usa public.es_admin_metronomo()).
-- Pegar entero en el SQL Editor del dashboard y pulsar Run. Se puede ejecutar más de una vez.
-- Cualquiera puede VER y usar los marcajes; solo el administrador (Lito) puede guardarlos o borrarlos.

create table if not exists public.metronomo_marcajes (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,        -- id del marcaje en la web (propio-...)
  palo text not null,
  nombre text not null,
  datos jsonb not null,              -- {id, palo, nombre, uso, nivel, descripcion, pulsosPorCompas, subdivision, etiquetas, acentos, pistas, jaleos}
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.metronomo_marcajes enable row level security;

drop policy if exists "marcajes: todos leen" on public.metronomo_marcajes;
create policy "marcajes: todos leen" on public.metronomo_marcajes
  for select to anon, authenticated using (true);
drop policy if exists "marcajes: admin añade" on public.metronomo_marcajes;
create policy "marcajes: admin añade" on public.metronomo_marcajes
  for insert to authenticated with check (public.es_admin_metronomo());
drop policy if exists "marcajes: admin cambia" on public.metronomo_marcajes;
create policy "marcajes: admin cambia" on public.metronomo_marcajes
  for update to authenticated using (public.es_admin_metronomo()) with check (public.es_admin_metronomo());
drop policy if exists "marcajes: admin borra" on public.metronomo_marcajes;
create policy "marcajes: admin borra" on public.metronomo_marcajes
  for delete to authenticated using (public.es_admin_metronomo());

-- Comprobación: debe salir 0 la primera vez
select count(*) as marcajes_guardados from public.metronomo_marcajes;
