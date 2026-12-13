# Música común

Código compartido por las webs de música de rvillalba1983. Cada web sigue siendo una app propia, con su
repo, su URL y su diseño; aquí solo vive el código común, publicado por GitHub Pages en
https://rvillalba1983.github.io/musica-comun/ (mismo dominio que las webs: sin CORS y el service worker
de cada web lo guarda para funcionar sin conexión).

**No renombrar ni borrar este repo**: las webs cargan sus archivos desde esta dirección.

## Tres niveles

| Nivel | Dónde | Qué |
| --- | --- | --- |
| 1. General, todas las apps | `v1/base/` | `i18n.js` (62 idiomas), `pwa.js`, `sw-base.js` (service worker), `sesion.js` (entrar/salir), `calibrar.js` (retraso de la luz) |
| 2. Tipo «metrónomo» | `v1/metronomo/` | `motor.js`, `voz.js` + `voz/` (voz que cuenta), `circulo.js`, `secuencia.js` + `secuencia.css`, `editor-marcajes.js`, `marcajes-propios.js`, `grabador.js`, `nube.js` (Supabase), `movil.js` (pantalla bloqueada) |
| 3. Propio de cada app | repo de la app | `js/config.js`, sonidos, marcajes, plantillas, `app.js`, diseño, traducciones |

Webs que lo usan: [flamenco](https://rvillalba1983.github.io/metronomo-flamenco/),
[latino](https://rvillalba1983.github.io/metronomo-latino/),
[canción de autor](https://rvillalba1983.github.io/metronomo-cancion-autor/),
[estilos](https://rvillalba1983.github.io/metronomo-estilos/).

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

## Versiones y cambios

- Los archivos van sin `?v=`: el service worker de cada web los sirve de su caché y los refresca por
  detrás, así que un arreglo aquí llega a todas las webs en la visita siguiente.
- Un cambio que obliga a tocar las webs (cambia una API o el formato de config) va a `v2/`; cada web
  pasa a `v2` cuando se ha probado. `v1` no se rompe.
- Antes de fusionar un cambio aquí, probar las cuatro webs: servir la carpeta que contiene este repo y
  los de las webs (`python3 -m http.server 8765`) y abrir `http://localhost:8765/metronomo-flamenco/`, etc.
