# Configuración de todas las apps

Todo lo que se configuró a mano fuera del código (Supabase, Google, GitHub Pages) para que se pueda rehacer desde cero. **Aquí no hay claves ni secretos**, y no debe haberlos nunca: la única clave que está en el código es la clave pública `anon` de Supabase (en `v1/metronomo/nube.js` y `v1/base/metricas.js`), que está hecha para ir en el navegador; lo que cada uno puede hacer lo deciden las reglas (RLS) de la base de datos. La clave `service_role` y la contraseña de la base de datos no se guardan en ningún repo.

Última revisión: 27-dic-2026.

## 1. Las apps y sus webs

| App | Repo | Web | Usa Supabase |
|---|---|---|---|
| Metrónomo flamenco | `metronomo-flamenco` | https://rvillalba1983.github.io/metronomo-flamenco/ | Sí: login, sonidos, marcajes, secuencias (`web = 'flamenco'`) y métricas |
| Metrónomo latino | `metronomo-latino` | https://rvillalba1983.github.io/metronomo-latino/ | Igual, `web = 'latino'` |
| Metrónomo de canción de autor | `metronomo-cancion-autor` | https://rvillalba1983.github.io/metronomo-cancion-autor/ | Igual, `web = 'autor'` |
| Metrónomo de estilos | `metronomo-estilos` | https://rvillalba1983.github.io/metronomo-estilos/ | Igual, `web = 'estilos'` |
| Afina | `afina` | https://rvillalba1983.github.io/afina/ | Sin login: métricas, enlaces cortos y avisos |
| Practica | `practica` | https://rvillalba1983.github.io/practica/ | Sin login: métricas, enlaces cortos y avisos |
| Directo | `directo` | https://rvillalba1983.github.io/directo/ | Sin login: métricas, enlaces cortos y avisos |
| Aprende | `aprende` | https://rvillalba1983.github.io/aprende/ | Sin login: métricas, enlaces cortos y avisos |
| Código común | `musica-comun` | https://rvillalba1983.github.io/musica-comun/ | Página de métricas de Lito (`/musica-comun/metricas/`, con login) |

Las métricas llegan a todas las apps solas: `v1/base/sello.js` carga `v1/base/metricas.js`. Todas usan también los enlaces cortos (al compartir un enlace muy largo) y los avisos para practicar (si la persona los activa), sin login.

## 2. GitHub Pages

- Cada repo es público y se publica con **Settings → Pages → Deploy from a branch → `main` / (root)**. No hace falta ningún GitHub Action ni secreto para publicar. Los Actions de cada repo (CI, licencias, seguridad y SBOM) solo comprueban.
- **Seguridad** (activado el 27-dic en github.com/settings/security_analysis, para toda la cuenta): alertas y arreglos de Dependabot, grafo de dependencias, y búsqueda y bloqueo de secretos. Con el grafo activo, un PR que añada una dependencia con una vulnerabilidad grave sale en rojo (`security.yml`).
- Pages lo activa Lito a mano desde la web de GitHub (la API de Pages no está permitida desde las sesiones de Claude).
- Las webs cargan el código común con rutas absolutas `/musica-comun/v1/…`: todas viven en el mismo dominio `rvillalba1983.github.io`, así que **musica-comun tiene que estar publicado** para que funcione cualquier app.
- Al estar en el mismo dominio, comparten `localStorage`: cada app usa su prefijo (`MusicaApp.prefijo` en su `js/config.js`) y sus cachés del service worker con prefijo propio.

## 3. Supabase

- **Proyecto:** `dfxnudfolvtlbkoypxav` (`https://dfxnudfolvtlbkoypxav.supabase.co`), plan gratuito. Es el proyecto de **Siguiente Capítulo**: las cuentas (`auth.users`) son compartidas, por eso los metrónomos **nunca** tocan `auth.users` y llevan su propia lista de usuarios (`metronomo_usuarios`).
- **SQL:** todo está en [`supabase/`](../supabase/README.md), con el orden en que se ejecutó, `instalar-desde-cero.sql` para un proyecto nuevo y `comprobar.sql` para ver si Supabase coincide con el repo. Se ejecuta a mano en **SQL Editor**; las sesiones de Claude no ejecutan nada en Supabase.
- **Extensión pg_cron:** la activa `limites.sql` (`create extension if not exists pg_cron`). Tarea `metronomo-limpiar-inactivos`, cada día a las 4:00 UTC.
- **Storage:** bucket público `jaleos` (lo crea `jaleos.sql`): solo `audio/wav`, máximo 256 000 bytes. Cada usuario sube en su carpeta `<su id>/<instrumento>/archivo.wav`.
- **Administrador:** tabla `metronomo_admins` con una fila, la cuenta de Google de Lito (`jaleos.sql` mete al usuario más antiguo del proyecto). El administrador no tiene límites, puede borrar lo de todos y es el único que ve las métricas.
- **Límites:** 200 usuarios; borrado de quien lleve 1 mes sin entrar; por usuario y web, 2 audios por sonido (jaleos/coros: 2 por frase), 20 marcajes y 20 secuencias; audios de 250 KB.
- **Enlaces cortos** (20-dic, `supabase/enlaces-cortos.sql`, **ejecutado el 20-dic**): tabla `enlaces_cortos` y funciones `enlace_crear` / `enlace_leer`, sin login. Cuando un enlace con datos pasa de 2000 caracteres (o de 1200 para el código QR), `v1/base/enlaces.js` guarda la dirección y comparte `/<app>/?e=<código de 8 letras>`; al abrirla, la app salta a la dirección entera. Solo la dirección (nunca audio, ni cuenta, ni IP); la tabla no se puede leer ni listar, solo abrir un código. Límites: 100 000 caracteres por enlace, 300 nuevos por hora entre todos y 20 000 en total; se borra lo que lleva un año sin abrirse. Si el servidor no responde, las apps comparten el enlace largo.
- **Personas con cuenta y asiduos** (`supabase/metricas-personas.sql`, **ejecutado el 27-dic**): tabla `metronomo_accesos` (un apunte por persona y día) y función `metricas_personas`, que solo puede usar el administrador; se ven en la página de métricas y no se cruzan con las métricas anónimas.
- **Avisos para practicar** (**activado el 22-dic**): notificaciones aunque la app esté cerrada (`v1/base/avisos.js`, en «Mi práctica»). Si no está montado, las apps solo ofrecen el recordatorio en el calendario. Se monta una vez, sin poner ninguna clave a mano:
  1. **Edge Functions → Deploy a new function → Via Editor**: nombre `avisos-practica`, borrar el código de ejemplo que trae el editor, pegar entero [`supabase/functions/avisos-practica/index.ts`](../supabase/functions/avisos-practica/index.ts) y publicar. «Verify JWT» se queda activado.
  2. **SQL Editor**: ejecutar [`supabase/avisos.sql`](../supabase/avisos.sql). Activa `pg_net` y crea la tarea `avisos-practica` (cada 5 minutos).
  3. A los 5 minutos, `select publica is not null from public.avisos_clave;` debe dar `true`: la función ha creado su clave de firma y las apps ya ofrecen el aviso. Si da vacío y en los Logs las llamadas `POST` salen con 401, se publicó el código de ejemplo: en la pestaña **Code**, sustituirlo por el nuestro y pulsar **Deploy updates**.

  Los envíos y los fallos se ven en Edge Functions → avisos-practica → Logs. Si se borra la fila de `avisos_clave`, se crea una clave nueva y los avisos ya puestos dejan de llegar hasta que cada persona los vuelva a activar. Para apagarlo todo: `select cron.unschedule('avisos-practica'); delete from public.avisos_clave;`
- **Privacidad:** en las tablas públicas solo se guarda el nombre de pila; «Borrar mis datos» llama a `metronomo_borrar_mis_datos()`. Métricas sin IP ni cuenta, se borran a los 25 meses (ver `musica-comun/v1/base/legal.html`).

### Authentication

- **Providers → Google: activado.** El cliente OAuth es el de la app «Siguiente Capítulo» en Google Cloud (proyecto `siguiente-capitulo-512815`), con su página de privacidad de Siguiente Capítulo. No se cambia por la de los metrónomos. El ID y el secreto del cliente están solo en Google Cloud y en Supabase, nunca en un repo.
- **URL Configuration → Site URL:** debe seguir siendo la de Siguiente Capítulo (las apps mandan su propia dirección de vuelta en cada login). No se toca.
- **URL Configuration → Redirect URLs** que necesitan las apps (se añaden a las que ya tenga Siguiente Capítulo):
  - `https://rvillalba1983.github.io/metronomo-flamenco/**`
  - `https://rvillalba1983.github.io/metronomo-latino/**`
  - `https://rvillalba1983.github.io/metronomo-cancion-autor/**`
  - `https://rvillalba1983.github.io/metronomo-estilos/**`
  - `https://rvillalba1983.github.io/musica-comun/**` (página de métricas; añadida el 20-dic)
- Lista completa en Supabase (20-dic): `siguiente-capitulo/**` más las cinco de arriba.
- La sesión se guarda en el navegador con la clave `metronomo-flamenco-auth`, la misma en todas las webs: quien entra en una ya está dentro en las demás.

## 4. App nueva

- **Cualquier app:** cargar `sello.js` justo después de `i18n.js` (sello, pie, métricas, créditos); añadirla a `APPS` en `v1/base/sello.js` y a `LETRAS` en `v1/base/creditos.js`; si guarda algo nuevo, actualizar `v1/base/legal.html`. Activar Pages (sección 2).
- **Metrónomo nuevo:** además, un SQL nuevo como `supabase/metronomo/estilos.sql` que añada su `web` a las tres restricciones `*_web_ok`, y su Redirect URL (sección 3).
- **App con login que no sea metrónomo:** su Redirect URL y, si guarda datos, sus tablas con RLS en un SQL nuevo de `supabase/`.

## 5. Qué no está en el repo (y por qué)

- La clave `service_role`, la contraseña de la base de datos y el secreto del cliente OAuth de Google: son secretos.
- Los datos (audios, marcajes, secuencias, usuarios, métricas, enlaces cortos): están solo en Supabase. Supabase gratuito no hace copias descargables; si se quieren, se pueden exportar a mano desde Table Editor / Storage.

## 6. Dudas resueltas (20-dic)

- La página de métricas no tenía Redirect URL propia (funcionaba porque la sesión se comparte con los metrónomos): añadida `musica-comun/**`.
- La rama por defecto de `afina` era una rama vieja de Claude: cambiada a `main`.
