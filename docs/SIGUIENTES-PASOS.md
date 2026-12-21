# Posibles siguientes pasos: Google Play y App Store

**Solo documentación. No está decidido ni empezado.** Este documento recoge qué habría que hacer, y qué
habría que cambiar en las apps, si algún día se quieren publicar en Google Play (Android) y en la App Store
de Apple (iPhone y iPad). Las webs siguen igual mientras tanto: las tiendas serían un escaparate más, no
sustituyen a GitHub Pages.

Última revisión: 21-dic-2026. Parte del estudio de Google Play del 14-dic
([Claude Doc](https://claude.ai/artifact/Lu4G7et8y8XUbd1VP7LMJQ)), puesto al día con lo que ha cambiado
desde entonces (ocho apps, Rutinas, recibir audio compartido, enlaces cortos, Directo con pedal, Aprende con
micrófono) y ampliado con Apple. Los precios y normas de las tiendas cambian: comprobarlos otra vez antes de
empezar (fuentes al final).

## 1. En pocas palabras

| | Google Play | App Store (Apple) |
|---|---|---|
| Coste | **25 $ una vez**, para siempre | **99 $ al año** (en euros en España) mientras haya apps publicadas |
| Cómo se convierte la web en app | TWA con Bubblewrap: la app abre la web con el Chrome del móvil. Casi sin cambios | Envoltorio nativo (WKWebView, p. ej. Capacitor). Hace falta Mac con Xcode o compilar en la nube |
| Lo más difícil | Prueba cerrada: **12 testers durante 14 días** por app (cuenta personal nueva) | La revisión: Apple rechaza las apps que son «una web metida en una app» (norma 4.2) y las apps casi iguales (norma 4.3) |
| Cambios en el código de las apps | Pocos y comunes: archivo de verificación del dominio y página de borrar cuenta | Más: «Iniciar sesión con Apple», audio con pantalla bloqueada, micrófono, compartir y archivos con piezas nativas |
| Actualizaciones | Cada cambio de la web llega solo a la app | Igual para el contenido web; lo nativo necesita nueva versión y nueva revisión |
| Sin hacer nada | Android ya puede instalar las webs desde Chrome («Instalar app») | iPhone ya puede añadirlas a la pantalla de inicio desde Safari (desde iOS 26 se abren como app por defecto) |

**Recomendación si se hace:** primero Google Play (barato, casi sin cambios), con una sola app para aprender
el camino. Apple, más tarde y probablemente como **una sola app que reúna las ocho** (apartado 4.4), porque
es lo que mejor pasa su revisión y además resuelve que en iPhone cada app guarda sus datos aparte.

## 2. Estado actual de las ocho apps (lo que importa para las tiendas)

| App | Login (Supabase) | Micrófono | Recibe audio compartido | Abre archivos | Otras piezas sensibles |
|---|---|---|---|---|---|
| Metrónomo flamenco | Sí (Google) | Sí (grabar, tus sonidos) | No | No | Pantalla bloqueada, Grabar, Rutinas |
| Metrónomo latino | Sí | Sí | No | No | Igual que flamenco |
| Metrónomo canción de autor | Sí | Sí | No | No | Igual |
| Metrónomo de estilos | Sí | Sí | No | No | Igual |
| Afina | No | Sí (afinador, voz) | Sí (`share_target`) | No | Bordón con pantalla bloqueada |
| Practica | No | Sí (grabar encima) | Sí (`share_target`) | Sí (`file_handlers`, audio) | Frenar/tono con Signalsmith |
| Directo | No | No | No | Sí (`file_handlers`: .json, ChordPro) | Pedal Bluetooth (teclas), modo escenario |
| Aprende | No | Sí (retos que escuchan la guitarra) | No | No | — |

Común a todas: manifest con iconos (también «maskable»), service worker y modo sin conexión, métricas
anónimas (`metricas.js`, sin IP ni cuenta), «Mis grabaciones» en IndexedDB compartida por el dominio,
Rutinas con enlace y QR, enlaces cortos `?e=`, 62 idiomas, textos legales en `v1/base/legal.html`
(responsable, correo de contacto, edad mínima 14) y «Borrar mis datos» dentro de las apps con login.

## 3. Google Play

### 3.1 Camino

**TWA (Trusted Web Activity)** generada con [Bubblewrap](https://www.npmjs.com/package/@bubblewrap/cli)
(gratis; a 14-dic, versión 1.28.1, apunta a Android 16 / API 36 y pide como mínimo Android 7.0). La app es
una cáscara mínima que abre la web a pantalla completa con el Chrome del móvil. Micrófono, IndexedDB, sin
conexión, login con Google y pantalla bloqueada funcionan como en Chrome, porque es Chrome quien los
gestiona. **Ventaja extra:** todas las TWA del mismo dominio comparten almacenamiento con Chrome, así que
«Mis grabaciones» sigue siendo común a todas las apps, igual que en la web.

No usar WebView en Android: bloquea el login de Google.

### 3.2 Cambios comunes (una vez, valen para las ocho)

1. **Archivo de verificación del dominio** (`assetlinks.json`). Tiene que estar en la raíz:
   `https://rvillalba1983.github.io/.well-known/assetlinks.json`. Como las apps viven en subcarpetas, hace
   falta un repo nuevo `rvillalba1983.github.io` con ese archivo y un `.nojekyll`. Un archivo para todas las
   apps (una entrada por paquete). Sin él la app muestra la barra de dirección de Chrome.
   **Ojo:** crear ese repo publica también `https://rvillalba1983.github.io/` (la raíz); conviene poner ahí
   una portada sencilla con las ocho apps en vez de dejarla vacía.
2. **Página web para pedir el borrado de cuenta** sin instalar nada (Play lo exige a toda app con login).
   Dentro de la app ya existe «Borrar mis datos»; falta una sección o página pública (p. ej. un ancla
   `#borrar` en `legal.html`) que explique cómo hacerlo y cómo pedirlo por correo.
3. **Proyecto Android de cada app** generado con Bubblewrap y guardado en un repo (p. ej.
   `musica-comun/android/<app>/` o un repo `tiendas`), **sin la llave de firma**. La llave de subida la
   guarda Lito fuera de GitHub, con copia. Google firma la versión final (Play App Signing).
4. **Textos e imágenes de la ficha:** nombre (30 letras), descripción corta (80) y larga (4.000), icono
   512×512, imagen destacada 1024×500 y al menos 2 capturas. Los manifest dan la base; las capturas se
   pueden sacar con Playwright, como las de la revisión móvil.
5. **Formularios de Play Console:** seguridad de los datos (login con nombre y correo, audios, marcajes y
   secuencias subidos a Supabase, grabaciones que se quedan en el móvil, métricas anónimas), clasificación
   por edades (IARC, todos los públicos), público objetivo (no es para menores de 13; las apps fijan 14),
   correo de contacto y, si hace falta, instrucciones para que el revisor pruebe sin entrar.

### 3.3 Cambios por app

| App | Qué hay que cambiar o comprobar |
|---|---|
| Los cuatro metrónomos | Comprobar que el login con Google vuelve a la app y no se queda en Chrome. Añadir el enlace de la página de borrar cuenta. Comprobar que Rutinas, enlaces cortos y QR abren la app instalada. |
| Afina | Pasar su `share_target` a la configuración de Bubblewrap (`shareTarget` en `twa-manifest.json`) y probar que un audio de WhatsApp llega a «Mis grabaciones». |
| Practica | Igual que Afina con `share_target`. Sus `file_handlers` («Abrir con…» de Android) no funcionan igual en una TWA: o se configura el filtro de archivos en Bubblewrap y se prueba, o se avisa de que el audio se abre desde dentro de la app o con Compartir. |
| Directo | Sus `file_handlers` (.json, ChordPro): mismo caso que Practica. Probar el pedal Bluetooth (llega como teclas, debería funcionar igual) y que el modo escenario no deja apagarse la pantalla. |
| Aprende | Probar el permiso de micrófono dentro de la app y que los retos escuchan bien. |
| Todas | Revisar que el icono maskable no se corta en el icono adaptativo, el botón «atrás» de Android y los enlaces entre apps (al ser el mismo dominio, un enlace a otra app puede abrir esa app si está instalada, o Chrome si no). |

### 3.4 Pasos y tiempos

| Paso | Quién | Tiempo |
|---|---|---|
| Abrir cuenta personal en Play Console, pagar 25 $, verificar DNI y móvil Android | Lito | 1 tarde + espera de Google |
| Buscar 12–15 testers con Android y cuenta de Google | Lito (Claude redacta el mensaje) | — |
| Cambios comunes 1–2 (verificación, página de borrar cuenta) | Claude | 1 hilo |
| Generar la primera app con Bubblewrap, crear la llave | Claude genera; Lito guarda la llave | 1 hilo |
| Probarla en el móvil | Lito | 1 rato |
| Ficha, imágenes y formularios | Claude prepara; Lito pega en Play Console | 1 hilo + 1 hora |
| Prueba cerrada | Lito y testers | **14 días** (las mismas personas valen para varias apps a la vez) |
| Pedir producción y revisión | Google | hasta 7 días |

Primera app: unas **3–4 semanas de calendario**, casi todo espera. Las siguientes, mucho menos trabajo,
pero cada una repite su prueba cerrada (en paralelo si se meten a la vez).

### 3.5 Qué apps publicar

La [norma de spam de Google](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en)
pone como ejemplo «varias apps con funciones y experiencia muy parecidas». Cuatro metrónomos casi iguales
del mismo desarrollador pueden caer ahí.

- **Bajo riesgo:** Metrónomo flamenco, Afina, Practica, Directo, Aprende. Son distintas entre sí.
- **Riesgo alto:** latino, canción de autor y estilos frente al flamenco. Opciones: esperar, publicarlas solo
  si se diferencian claramente en ficha e imágenes, o reunir los cuatro en una sola app «Metrónomo» con un
  selector de estilo (cambio de código grande, decisión de Lito).

Orden propuesto: flamenco → Afina → Practica → Directo → Aprende → decidir los otros tres.

## 4. App Store (Apple)

### 4.1 Por qué es distinto

- Apple **no acepta TWA**: la app tiene que ser nativa, aunque por dentro muestre la web en un WKWebView.
- La [norma 4.2](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality) rechaza las
  apps que son «una web reempaquetada»: hay que aportar algo que la web no da. La **4.2.2** rechaza las que
  son solo enlaces o contenido web. La **4.3 (spam)** rechaza varias apps casi iguales del mismo
  desarrollador. Son los rechazos más comunes de este tipo de app.
- Cada versión nativa pasa revisión humana (suele tardar 1–2 días). No hay prueba cerrada obligatoria como
  en Play; TestFlight es opcional y gratuito.
- En iPhone, **cada app guarda sus datos aparte**: lo que se graba en un metrónomo no aparece en Afina, y la
  sesión iniciada en Safari no pasa a la app. Ya pasa hoy con las PWA instaladas (por eso existen «Guardar en
  el dispositivo» y «Abrir un audio…»).

### 4.2 Cuenta y coste

- **Apple Developer Program: 99 $ al año** (se cobra en moneda local), como persona física. Si se deja de
  pagar, las apps desaparecen de la tienda. La exención de cuota es solo para organizaciones sin ánimo de
  lucro, centros educativos y administraciones: no aplica a Lito.
- Requisitos: cuenta de Apple con verificación en dos pasos, mayoría de edad, **nombre legal tal como en el
  DNI** (aparecerá como vendedor en la tienda) y tarjeta propia.
- **Unión Europea (DSA):** hay que declarar si se es «comerciante». Con apps gratuitas, sin anuncios ni
  ventas, lo normal es declarar que no; si se declarase comerciante, Apple publica dirección y teléfono.
  Confirmarlo al abrir la cuenta.
- Hace falta **un Mac con Xcode** para compilar y subir, o compilar en la nube: los repos son públicos, y
  GitHub Actions da máquinas macOS gratis a los repos públicos, así que Claude podría compilar y subir con
  una clave de API de App Store Connect guardada como secreto del repo (la crea Lito).
- Para probar en un iPhone real, Lito necesitaría un iPhone (o alguien que lo pruebe con TestFlight).

### 4.3 Cómo se haría

Herramienta recomendada: [Capacitor](https://capacitorjs.com/) (gratis, MIT): proyecto iOS que carga la web
y permite añadir piezas nativas con plugins. Dos maneras de cargar la web:

- **Desde GitHub Pages (remota):** los cambios llegan solos, como en Android. Apple es más estricto con esto
  (4.2) y sin conexión depende del service worker, que en WKWebView solo funciona si el dominio se declara
  como «App-Bound Domain».
- **Empaquetada dentro de la app (local):** funciona sin conexión desde el primer momento y pasa mejor la
  revisión, pero **cada cambio de la web obliga a subir una versión nueva** y esperar revisión. Las rutas
  absolutas `/musica-comun/v1/…` habría que resolverlas copiando musica-comun dentro del paquete.

### 4.4 Propuesta: una sola app «Música de Lito» para Apple

En vez de ocho apps, **una app nativa con las ocho dentro** (barra de pestañas o pantalla de inicio con sus
iconos, como el pie de `sello.js`). Por qué encaja con Apple:

- Evita la **4.3** (cuatro metrónomos parecidos serían rechazados casi seguro).
- Es más fácil defender la **4.2**: navegación nativa entre apps, una sola cuenta, un solo almacenamiento.
- **«Mis grabaciones» vuelve a ser común**, porque todo está en la misma app y el mismo WKWebView.
- Una sola cuota, una sola ficha, una sola revisión por versión.

Inconveniente: es un proyecto nuevo (la cáscara nativa y su navegación), no solo un envoltorio.

### 4.5 Cambios que pediría Apple en el código

| Tema | Qué pasa en una app de Apple | Cambio necesario |
|---|---|---|
| **Login** | Con login de Google, la [norma 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services) obliga a ofrecer además un inicio de sesión que proteja la privacidad, normalmente **«Iniciar sesión con Apple»**. Google no deja hacer su login dentro de un WKWebView | Activar el proveedor Apple en Supabase (necesita claves de la cuenta de desarrollador), añadir el botón en `sesion.js`, y abrir el login de Google en el navegador del sistema (ASWebAuthenticationSession) en vez de dentro de la app |
| **Borrar cuenta** | Obligatorio dentro de la app (norma 5.1.1(v)) | Ya existe «Borrar mis datos». Comprobar que se encuentra fácil y que borra también la cuenta de Apple si se añade |
| **Micrófono** | iOS pide un texto que explique para qué | Añadir `NSMicrophoneUsageDescription` (en los idiomas principales). `getUserMedia` funciona en WKWebView desde iOS 14.3; probar afinador, Grabar y retos de Aprende |
| **Pantalla bloqueada** | El WKWebView se para al bloquear el móvil o salir de la app | Activar el modo de fondo «Audio» y la sesión de audio de reproducción en la parte nativa, y probar `movil.js`. Si no, el metrónomo y el bordón dejan de sonar con la pantalla apagada |
| **Pantalla encendida** | Wake Lock en WKWebView no es fiable | Plugin nativo para que no se apague (modo escenario de Directo, metrónomo) |
| **Recibir audio compartido** | `share_target` no existe en iOS | Extensión nativa de Compartir que pase el audio a «Mis grabaciones» (Afina, Practica). Si no, quitar el aviso de «Compartir desde WhatsApp» en iOS |
| **Abrir archivos** | `file_handlers` no existe en iOS | Declarar los tipos de archivo (audio, .json, ChordPro) en la app nativa y pasarlos a Practica/Directo, o dejar solo «Abrir…» desde dentro |
| **Guardar y compartir grabaciones** | Las descargas de la web no funcionan bien en WKWebView | Usar la hoja de compartir nativa (plugin Share) en `grabacion.js` cuando corra dentro de la app |
| **Enlaces, Rutinas y QR** | Los enlaces `https://rvillalba1983.github.io/...` abren Safari, no la app | Universal Links: archivo `apple-app-site-association` en la raíz del dominio (mismo repo `rvillalba1983.github.io` que el de Android) |
| **Pedal Bluetooth (Directo)** | Los pedales que se comportan como teclado deberían llegar como teclas | Probar en un iPhone real |
| **Privacidad** | Ficha de privacidad («etiquetas nutricionales») y manifiesto de privacidad (`PrivacyInfo.xcprivacy`) si se usan plugins que lo pidan | Rellenar con lo mismo que el formulario de Play |
| **Que se note app** (4.2) | Una web a pantalla completa no basta | Navegación nativa entre las ocho apps, pantalla propia sin conexión, hoja de compartir nativa, quizá un widget o atajos. Ninguna pieza sola garantiza la aprobación |

### 4.6 Pasos y tiempos (si se hace la app única)

| Paso | Quién | Tiempo |
|---|---|---|
| Darse de alta en Apple Developer Program (99 $/año), verificar identidad, declarar no comerciante | Lito | 1 tarde + 1–2 días de Apple |
| «Iniciar sesión con Apple» en Supabase y `sesion.js` | Claude (Lito crea las claves en su cuenta de Apple) | 1 hilo |
| Cáscara nativa con Capacitor, navegación entre las ocho apps, permisos y audio de fondo | Claude | 2–3 hilos |
| Compilar en GitHub Actions (macOS) y subir a TestFlight | Claude (Lito crea la clave de API) | 1 hilo |
| Probar en iPhone | Lito o testers con TestFlight | unos días |
| Ficha, capturas (6,9" y 13" iPad si se ofrece en iPad), privacidad, clasificación por edades | Claude prepara; Lito pega en App Store Connect | 1 hilo + 1 hora |
| Revisión de Apple | Apple | 1–2 días por intento; contar con algún rechazo y reenvío |

## 5. Riesgos

| Riesgo | Tienda | Cómo reducirlo |
|---|---|---|
| Rechazo por apps parecidas (spam) | Ambas, sobre todo Apple | Empezar por las apps distintas; en Apple, una sola app |
| Rechazo por «solo una web» (4.2) | Apple | Piezas nativas reales (apartado 4.5) y app única |
| No pasar la prueba cerrada por poco uso de los testers | Play | Testers reales que usen la app y dejen comentarios; no comprar testers |
| Perder la llave de firma | Play | Guardarla fuera de GitHub con copia; Play permite cambiarla, pero es un trámite |
| Coste que sigue cada año | Apple | Si se deja de pagar, la app desaparece; decidir antes si compensa |
| Nombre legal y datos públicos | Ambas | Las tiendas muestran el nombre real como desarrollador; en la UE, no declararse comerciante si no hay ingresos |
| Login de Supabase compartido con Siguiente Capítulo | Ambas | Añadir Apple y nuevas Redirect URLs afecta al mismo proyecto: hacerlo con cuidado y anotarlo en `docs/CONFIGURACION.md` |
| Cada agosto Google sube el nivel de Android | Play | Regenerar las apps con Bubblewrap una vez al año |
| Apple cambia normas y versiones de iOS | Apple | Revisar la app con cada iOS nuevo (septiembre) |
| Datos separados en iPhone | Apple | App única; mientras tanto, «Guardar en el dispositivo» y «Abrir un audio…» |
| Voces de «Contar en voz alta» sin licencia clara (edge-tts) | Ambas | Las tiendas no lo revisan, pero publicar en ellas da más visibilidad: valorar regenerarlas (Azure u otra) antes |

## 6. Orden recomendado si algún día se empieza

1. Repo `rvillalba1983.github.io` con portada, `assetlinks.json` y (más adelante) `apple-app-site-association`.
2. Página pública de borrado de cuenta en `legal.html`.
3. Google Play con el metrónomo flamenco; durante sus 14 días de prueba, preparar Afina, Practica, Directo y
   Aprende y meterlas también en prueba.
4. Decidir qué se hace con los otros tres metrónomos.
5. Solo entonces, valorar Apple: app única «Música de Lito», empezando por «Iniciar sesión con Apple».

Lo único que se paga: 25 $ una vez (Play) y, si se hace Apple, 99 $ al año.

## Fuentes

Consultadas el 14-dic-2026 (Play) y el 21-dic-2026 (Apple y repaso).

- [Cuota y verificación de Play Console](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en-EN) (Google)
- [Prueba cerrada para cuentas personales nuevas](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-GB) (Google)
- [Nivel de Android exigido](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) (Google)
- [Borrar cuenta y datos](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) (Google)
- [Política de spam y contenido repetido](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en) (Google)
- [Bubblewrap](https://www.npmjs.com/package/@bubblewrap/cli) (npm)
- [Alta en el Apple Developer Program: cuota, nombre legal, vendedor](https://developer.apple.com/support/enrollment/) (Apple)
- [Exenciones de cuota](https://developer.apple.com/support/fee-waiver) (Apple)
- [Normas de revisión de la App Store](https://developer.apple.com/app-store/review/guidelines/) (Apple: 4.2, 4.3, 4.8, 5.1.1)
- [Apps WebView y la norma 4.2](https://www.mobiloud.com/blog/app-store-review-guidelines-webview-wrapper) (MobiLoud, actualizado oct-2026; opinión de un proveedor)
- [iOS 26 abre como app web todo lo añadido a la pantalla de inicio](https://heise.de/-10749652) (heise)
- [Capacitor](https://capacitorjs.com/) (Ionic)
