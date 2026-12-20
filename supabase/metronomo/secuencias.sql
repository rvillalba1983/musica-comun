-- Secuencias por minutos del metrónomo flamenco en Supabase.
-- Requiere haber ejecutado antes supabase/jaleos.sql (usa public.es_admin_metronomo()).
-- Pegar entero en el SQL Editor del dashboard y pulsar Run. Se puede ejecutar más de una vez.
-- Cualquiera puede VER y usar las secuencias; solo el administrador (Lito) puede guardarlas o borrarlas.

create table if not exists public.metronomo_secuencias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  tramos jsonb not null,             -- [{nombre, palo, marcaje, bpm, bpmFinal, duracion, unidad}]
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.metronomo_secuencias enable row level security;

drop policy if exists "secuencias: todos leen" on public.metronomo_secuencias;
create policy "secuencias: todos leen" on public.metronomo_secuencias
  for select to anon, authenticated using (true);
drop policy if exists "secuencias: admin añade" on public.metronomo_secuencias;
create policy "secuencias: admin añade" on public.metronomo_secuencias
  for insert to authenticated with check (public.es_admin_metronomo());
drop policy if exists "secuencias: admin cambia" on public.metronomo_secuencias;
create policy "secuencias: admin cambia" on public.metronomo_secuencias
  for update to authenticated using (public.es_admin_metronomo()) with check (public.es_admin_metronomo());
drop policy if exists "secuencias: admin borra" on public.metronomo_secuencias;
create policy "secuencias: admin borra" on public.metronomo_secuencias
  for delete to authenticated using (public.es_admin_metronomo());

-- Comprobación: debe salir 0 la primera vez
select count(*) as secuencias_guardadas from public.metronomo_secuencias;
