# SQL de Supabase (todas las apps)

Todas las apps comparten **un solo proyecto de Supabase** (`dfxnudfolvtlbkoypxav`, el de Siguiente Capítulo). Por eso el SQL vive aquí, en el código común, y no en cada web. Lo que no es SQL (Google, Redirect URLs, Pages…) está en [docs/CONFIGURACION.md](../docs/CONFIGURACION.md).

Ninguno de estos archivos lleva claves ni secretos. Nunca se toca `auth.users` (las cuentas de Google las comparte Siguiente Capítulo).

## Orden en que se ejecutó

| # | Archivo | Qué hace | Ejecutado |
|---|---|---|---|
| 1 | `metronomo/jaleos.sql` | Administrador (`metronomo_admins`, `es_admin_metronomo()`), tabla `jaleos` (audios) y bucket público `jaleos` | 11-dic |
| 2 | `metronomo/marcajes.sql` | Tabla `metronomo_marcajes` | 11-dic |
| 3 | `metronomo/secuencias.sql` | Tabla `metronomo_secuencias` | 11-dic |
| 4 | `metronomo/jaleos-borrar-archivos.sql` | Arreglo: el autor puede «ver» los .wav para poder borrarlos | 11-dic |
| 5 | `metronomo/audio-250kb.sql` | Audios de 250 KB como máximo | 11-dic |
| 6 | `metronomo/comunidad.sql` | Cualquiera con Google sube; cada uno borra lo suyo; el autor, todo (columnas `autor`, `autor_nombre`) | 11-dic |
| 7 | `metronomo/limites.sql` | `metronomo_usuarios`, máx. 200 usuarios, 2 audios por sonido, 20 marcajes, 20 secuencias, borrado de inactivos (1 mes, pg_cron 4:00 UTC) | 11-dic |
| 8 | `metronomo/webs.sql` | Columna `web` ('flamenco', 'latino', 'autor') y límites por web | 12-dic |
| 9 | `metronomo/estilos.sql` | Añade 'estilos' a las webs permitidas | 13-dic |
| 10 | `metronomo/limites-jaleos.sql` | Jaleos/coros: 2 audios por cada frase | 14-dic |
| 11 | `metronomo/privacidad.sql` | Solo nombre de pila y «Borrar mis datos» (`metronomo_borrar_mis_datos`) | 14-dic |
| 12 | `metricas.sql` | Métricas de uso anónimas (`metricas_uso`, `metricas_sumar`, `metricas_resumen`) | 14-dic |
| 13 | `enlaces-cortos.sql` | Enlaces cortos de todas las apps (`enlaces_cortos`, `enlace_crear`, `enlace_leer`): solo la dirección con datos, nunca audio; se borra al año sin abrirse | **PENDIENTE** (Lito) |
| 14 | `avisos.sql` + `functions/avisos-practica/` | Avisos para practicar (`avisos_practica`, `avisos_clave`, `avisos_poner`, `avisos_quitar`, `avisos_publica`, `avisos_tomar`), tarea `avisos-practica` cada 5 minutos (pg_cron + pg_net) y la función que los manda. Pasos en [docs/CONFIGURACION.md](../docs/CONFIGURACION.md) | 22-dic |
| 15 | `metricas-personas.sql` | Personas que entran con su cuenta y asiduos, en la página de métricas (`metronomo_accesos`: un apunte por persona y día; `metricas_personas`, solo el autor) | **PENDIENTE** (Lito) |

Cada archivo se puede repetir sin problema, **pero en este orden**: un archivo viejo suelto deshace lo que cambiaron los siguientes (por ejemplo, volver a ejecutar solo `limites.sql` quitaría los límites por web de `webs.sql`). Si hay que repetir algo, usa `instalar-desde-cero.sql`, que lo hace todo en orden.

## Otros archivos

- **`instalar-desde-cero.sql`**: los 15 archivos unidos en orden, para montar un proyecto nuevo de una vez (la función `avisos-practica` se publica aparte). Probado el 20-dic en un PostgreSQL 16 con las piezas de Supabase simuladas: se ejecuta entero dos veces seguidas sin errores. Si cambias un archivo, vuelve a generarlo con `sh supabase/generar-instalar.sh`.
- **`comprobar.sql`**: solo lee. Compara lo que hay en Supabase con lo que dejan estos SQL y dice OK, FALTA o SOBRA para cada tabla, función, política, trigger, índice, bucket y tarea programada.

## Cambios nuevos

Un cambio de base de datos = un archivo nuevo en `metronomo/` (o aquí si es de todas las apps), con cabecera que diga qué hace, que se puede repetir y qué hay que ejecutar antes. Añádelo a la tabla de arriba, a `ORDEN` en `generar-instalar.sh`, regenera `instalar-desde-cero.sql` y, si crea objetos nuevos, añádelos a `comprobar.sql`. Lo ejecuta Lito en Supabase → SQL Editor.

Una web nueva de metrónomo necesita un SQL como `estilos.sql` que añada su valor de `web` a las tres restricciones `*_web_ok`, y su Redirect URL (ver docs/CONFIGURACION.md).
