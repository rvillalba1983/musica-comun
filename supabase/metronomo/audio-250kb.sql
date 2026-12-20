-- audio-250kb.sql (11-dic, pedido de Lito): cada audio de la web ocupa como mucho 250 KB.
-- La web ya los pasa a 22 050 Hz y los recorta para que quepan (unos 5,8 s). Ejecutar una vez en el SQL Editor.
update storage.buckets set file_size_limit = 256000 where id = 'jaleos';
select id, file_size_limit from storage.buckets where id = 'jaleos';
