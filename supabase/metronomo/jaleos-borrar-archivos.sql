-- Arreglo (11-dic): al borrar un sonido se quitaba de la lista pero el archivo .wav se quedaba en el almacén.
-- Supabase solo borra archivos que el usuario puede «ver»: esta política deja verlos al autor.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin problema.
drop policy if exists "jaleos: admin ve audio" on storage.objects;
create policy "jaleos: admin ve audio" on storage.objects for select to authenticated
  using (bucket_id = 'jaleos' and public.es_admin_metronomo());
