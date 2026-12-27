# Música común

Código compartido por las webs de música de rvillalba1983. Cada web sigue siendo una app propia, con su
repo, su URL y su diseño; aquí solo vive el código común, publicado por GitHub Pages en
https://rvillalba1983.github.io/musica-comun/ (mismo dominio que las webs: sin CORS y el service worker
de cada web lo guarda para funcionar sin conexión).

**No renombrar ni borrar este repo**: las webs cargan sus archivos desde esta dirección.

## Tres niveles

| Nivel | Dónde | Qué |
| --- | --- | --- |
| 1. General, todas las apps | `v1/base/` | `i18n.js` (62 idiomas), `pwa.js`, `sw-base.js` (service worker), `sesion.js` (entrar/salir), `calibrar.js` (retraso de la luz), `nucleo.js` (`window.Musica`: audio, micrófono, notas, ajustes, eventos, utilidades), `movil.js` (sonido con la pantalla bloqueada, genérico), `micro.js` (en iPhone, abrir el micrófono después de haber sonado: `SesionAudio`; lo carga sello.js), `sello.js` (sello de cera «Creada por Lito»: página de carga y pie con los iconos de las demás apps), `creditos.js` + `creditos-i18n/` (créditos de cada app; lo carga sello.js al abrirlo), `grabacion.js` (grabar lo que suena + micrófono con Web Audio, cuadrar, Opus/MP3, compartir; «Mis grabaciones» comunes a todas las apps y «Grabar encima»; `lib/lame.min.js` para MP3 donde no hay WebCodecs), `diario.js` (diario de práctica automático, solo en el aparato; lo carga sello.js) + `diario-ver.js` («Mi práctica», `#mi-practica`), `copia.js` («Copia de seguridad», `#copia`: guarda lo de todas las apps en un archivo `.copia` y lo recupera juntándolo con lo que haya; al añadir un almacén o una clave que el usuario quiera conservar, revisar ahí `CLAVES` y `BASES`), `cuaderno.js` («Cuaderno de alumnos», `#cuaderno`: para profesores, solo en el aparato; los deberes usan rutina.js; lo carga sello.js), `audicion.js` («Audición de alumnos», `#audicion`: turnos, programa de mano, guion y pantalla para la sala; solo en el aparato; lo carga sello.js), `atajos.js` (atajos del icono: `shortcuts` de cada manifest con `?atajo=…`; los carga sello.js), `panel.js` (panel a pantalla completa con el diseño de cada app, `window.PanelKit`), `cabecera.js` (el mismo menú arriba en las 8 apps), `iconos.js` (emojis de los botones a trazo), `enlaces.js` (pasar datos entre apps, enlaces cortos y QR), `recibir.js` (audio compartido desde otra app), `rutina.js` (rutinas entre apps), `avisos.js` (recordatorio para practicar), `metricas.js` (uso anónimo), `video.js`, `camara.js`, `video-solo.js`, `compas-video.js`, `comparar.js` y `marca.js` (vídeo: ver, grabar, comparar y poner el icono y el sello), `eco.js` (quitar del micro lo que sonó por el altavoz), `midi.js`, `hoja.js` (imprimir o PDF), `comprobar.js` (si el aparato está listo sin conexión), `palitos.js`, `volver-arriba.js` |
| Privacidad y fuentes | `v1/base/legal.html`, `v1/base/legal-i18n/`, `v1/fuentes/` | Política de privacidad, aviso legal y términos (español e inglés; responsable y correo en una sola línea al principio). `sesion.js` avisa antes de «Entrar» y abre «Mis datos» (Borrar mis datos) al pulsar el nombre. Tipografías servidas desde aquí (SIL OFL, cada carpeta con su OFL.txt): cada web enlaza `/musica-comun/v1/fuentes/<familia>/<familia>.css`, nunca Google Fonts |
| 2. Tipo «metrónomo» | `v1/metronomo/` | `motor.js`, `voz.js` + `voz/` (voz que cuenta), `circulo.js`, `secuencia.js` + `secuencia.css`, `editor-marcajes.js`, `marcajes-propios.js`, `grabador.js` (tus sonidos), `grabar.js` (botones «Grabar» y «Mis grabaciones»), `exportar.js` + `exportar-i18n/` («Descargar audio»: el ritmo o la secuencia en un archivo, sin tocarlo en directo; lo carga grabar.js), `nube.js` (Supabase), `movil.js` (pantalla bloqueada), `mandos.js` (menú y mandos en el móvil), `escenario.js` (vista en escenario), `complejos.js` (marcajes complejos), `silencios.js` (silencios al azar), `revisar.js` («Revisa tu compás»), `reloj-midi.js` |
| 2b. Tipo «utilidades» | `v1/utilidades/` | `montar.js` (página con las utilidades de `MusicaApp.herramientas`), `menu-abajo.js` (con `MusicaApp.menuAbajo`, una utilidad por pantalla con menú abajo, todas vivas), `una-a-una.js` (con `MusicaApp.unaAUna`, solo una a la vista), `tono.js` (detector de nota), `melodia.js` (notas de una voz sola), `tablatura.js` (dónde tocar una melodía en el mástil), `armonizar.js` (tonos y acordes para una melodía), `posturas.js` (posturas de guitarra y su dibujo), `quintas.js` (círculo de quintas), `midi-archivo.js` (hacer un archivo .mid), `cuadrar.js` (llevar a compás una melodía grabada con metrónomo), `sintes.js` (notas de referencia: cuerda pulsada, sostenidas, tanpura), `propuesta.js` (tarjeta «Hoy te propongo»: una lección al día por sorteo), `tira-ritmo.js` + `tira-ritmo.css` (compás en casillas que se ilumina mientras suena), `espejo.js` (la cámara en directo para verse las manos, sin grabar), `grabaciones.js` (utilidad «Grabaciones»: Mis grabaciones, Grabar y Grabar encima), `acordes.js` (leer, transportar y hacer sonar cifrados), `acordes-audio.js` (acordes de una guitarra grabada), `compases.js` (marcajes y sonidos de los metrónomos para otra app), `pulso.js` (tempo de una grabación y su curva), `pista.js` (bases con el clic en un oído), `partituras.js`, `plano.js` y `rider.js` (plano de escenario y rider), `afinar.js`, `cuerdas.js` («Tus cuerdas»), `nylon.js` (guitarra española), `ejercicios.js` (calentamiento y afinación, con puntos) |
| 3. Propio de cada app | repo de la app | `js/config.js`, sonidos, marcajes, plantillas, `app.js`, diseño, traducciones |

Webs que lo usan: [flamenco](https://rvillalba1983.github.io/metronomo-flamenco/),
[latino](https://rvillalba1983.github.io/metronomo-latino/),
[canción de autor](https://rvillalba1983.github.io/metronomo-cancion-autor/),
[estilos](https://rvillalba1983.github.io/metronomo-estilos/),
[Afina](https://rvillalba1983.github.io/afina/), [Practica](https://rvillalba1983.github.io/practica/),
[Directo](https://rvillalba1983.github.io/directo/) y [Aprende](https://rvillalba1983.github.io/aprende/).

## Cómo lo usa una web

```html
<script src="js/config.js?v=N"></script>              <!-- window.MusicaApp: lo propio de la web -->
<script src="/musica-comun/v1/base/i18n.js"></script>
...
<script src="/musica-comun/v1/metronomo/motor.js"></script>
```

`sw.js` de la web:

```js
self.MUSICA_SW = { cache: 'compas-', fijos: ['prueba-sonidos.html'] };
importScripts('/musica-comun/v1/base/sw-base.js');
```

`window.MusicaApp` (js/config.js): `web` (columna web en Supabase), `nombre`, `prefijo` (claves del
navegador: no cambiarlo nunca o se pierde lo guardado), `inicio {palo, marcaje}`, `cuenta` (sonido de la
cuenta de entrada), `palabras {Palo, palo, cante, voces}`, `usos {estudio, cante, baile}`,
`voces {uno, varios}`, `bpmLargo`, `bpmCorto`, `compasEn`, `notaGrabar`, `editorFilas` ('todas' |
'usadas' | [ids]). Los sonidos de la web exponen `FlamencoSonidos.CATALOGO` [{id, nombre, familia, largo}].
Los objetos globales conservan el nombre `Flamenco*` (FlamencoMotor, FlamencoSonidos, FlamencoMarcajes).

### Apps de utilidades (Afina, Practica…)

```html
<script src="js/config.js?v=N"></script>               <!-- window.MusicaApp -->
<script src="/musica-comun/v1/base/i18n.js"></script>
...
<script src="/musica-comun/v1/base/nucleo.js"></script>   <!-- window.Musica -->
<script src="/musica-comun/v1/base/movil.js"></script>
<script src="/musica-comun/v1/utilidades/tono.js"></script>
<script src="/musica-comun/v1/utilidades/sintes.js"></script>
<script src="js/afinador.js?v=N"></script>                <!-- cada utilidad: Musica.registrar({...}) -->
<script src="/musica-comun/v1/utilidades/montar.js"></script>
<script src="/musica-comun/v1/base/pwa.js"></script>
```

`window.MusicaApp` en una app de utilidades: `web`, `nombre`, `prefijo` (claves `<prefijo>:*` del
navegador e IndexedDB `<prefijo>`), `herramientas` (ids de las utilidades, en orden), `laDefecto`,
`notacion` ('latina' | 'anglo' | null = según idioma), `hermanas` [{nombre, url}] para el pie,
`instalarTitulo`, y lo que necesite cada utilidad. `window.Musica` (nucleo.js): `ctx()`, `salida`,
`microfono.pedir/soltar(quien)`, `notas`, `ajustes.get/set`, `on/emitir/enviar`, `registrar`,
`aviso`, `despierto`, `db`, `aWav`.

## Versiones y cambios

- Los archivos van sin `?v=`: el service worker de cada web los sirve de su caché y los refresca por
  detrás, así que un arreglo aquí llega a todas las webs en la visita siguiente.
- Un cambio que obliga a tocar las webs (cambia una API o el formato de config) va a `v2/`; cada web
  pasa a `v2` cuando se ha probado. `v1` no se rompe.
- Antes de fusionar un cambio aquí, probar las webs que lo usan (las cuatro de metrónomo, las cuatro de utilidades o las ocho): servir la carpeta que contiene este repo y
  los de las webs (`python3 -m http.server 8765`) y abrir `http://localhost:8765/metronomo-flamenco/`, etc.

### Sello «Creada por Lito»

Todas las apps cargan en `<head>`, justo después de `i18n.js`:

```html
<script src="/musica-comun/v1/base/sello.js"></script>
```

Pone una página de carga de papel con el sello estampándose (una vez por visita, mientras carga:
mínimo ~1,3 s, máximo 4 s; un toque la quita) y un sello pequeño con «Creada por Lito» al final del
`<footer>` (en su `.pie` si lo hay). `?sello=1` fuerza la página de carga y `?sello=0` la salta.
En el pie van también las demás apps (con su `img/iconos/icono-192.png`) y el enlace «Créditos» (`#creditos`):
abre `creditos.js` encima de la app, con sus colores y letras, y solo con lo que usa esa app. **Al añadir a una
app una librería, tipografía, sonido o servicio, añádelo en `creditos.js`.**

## Grabaciones compartidas entre apps

Todas las webs están en el mismo origen (rvillalba1983.github.io), así que la IndexedDB
`musica-grabaciones` de `v1/base/grabacion.js` es la misma para todas: lo que se graba en un metrónomo
aparece en «Mis grabaciones» de Afina (o Practica) y se puede grabar encima. En iPhone cada PWA
instalada guarda aparte: ahí se pasa con «Guardar en el dispositivo» y «Abrir un audio…».
«Grabar en vídeo» (metrónomos, `v1/base/camara.js`) guarda además la imagen en la IndexedDB `musica-imagenes`, con el
mismo id que la grabación; no entra en la copia de seguridad.
El «Ajustar a tiempo» se recuerda en `localStorage['musica-comun:grabacion']`, uno para todas las apps.

## Supabase y configuración

Todas las apps comparten un proyecto de Supabase. **Todo el SQL** (tablas, reglas, funciones, límites, bucket,
tarea diaria, privacidad y métricas) está en [`supabase/`](supabase/README.md), con el orden en que se ejecutó,
`instalar-desde-cero.sql` y `comprobar.sql`. Lo que se configuró a mano (Google, Redirect URLs, Pages) está en
[`docs/CONFIGURACION.md`](docs/CONFIGURACION.md). Las webs no llevan copias del SQL.

## Posibles siguientes pasos

Qué haría falta, y qué cambiar en las apps, para publicarlas en Google Play y en la App Store de Apple
(solo documentación, no está empezado): [`docs/SIGUIENTES-PASOS.md`](docs/SIGUIENTES-PASOS.md).

Lo publicado que falta probar en aparatos reales: [`docs/POR-PROBAR.md`](docs/POR-PROBAR.md).

## Licencia

El código propio de este proyecto se publica bajo la **BSD Zero Clause License
(0BSD)**: puedes usarlo, copiarlo, modificarlo, venderlo e incluirlo en productos
cerrados sin pedir permiso, sin pagar y sin tener que citar al autor. Ver [LICENSE](LICENSE).

Las dependencias y recursos de terceros (tipografías, sonidos, librerías, voces…)
**mantienen su propia licencia**: ver [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
