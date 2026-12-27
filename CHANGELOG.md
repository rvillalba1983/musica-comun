# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[SemVer](https://semver.org/lang/es/).

## [Sin publicar]

### Cambiado
- Plantillas del kit (`opensource/github/workflows/`): checkout v7, upload-artifact v7, dependency-review v5 y CodeQL v4, como ya propone Dependabot en cada repo.
- Textos del compás para el escenario y de los apuntes en las grabaciones, traducidos a todos los idiomas.

### Seguridad
- Metrónomos: un enlace de compás o de secuencia, o un marcaje o un sonido subido a la web, podía llevar código que se ejecutaba en el aparato de quien lo abría o lo veía. `marcajes-propios.js`, `secuencia.js` y `grabador.js` limpian o escapan lo que llega de fuera, y `copia.js` revisa ids y volúmenes al recuperar una copia.

### Añadido
- Créditos de Directo: los sonidos grabados de los metrónomos, que ahora suenan en el escenario.
- `Pulso.curva()`: el tempo a lo largo de una grabación; y botones propios de cada app en «Mis grabaciones».
- `Partituras.poner(id, paginas)`, para las que llegan con una canción.
- `utilidades/compases.js`: marcajes y sonidos de los metrónomos para usarlos desde otra app, también sin conexión.
- «Mis grabaciones»: apuntes con su minuto en cada grabación, y escuchar desde ahí.
- `utilidades/acordes.js`: quién canta cada frase («@Ana» o «@Ana: letra»), `voces()` y la opción `yo` de `html()`.
- `utilidades/acordes.js`: `html(…, {ver})` enseña solo la letra o solo las partes y los acordes.
- Página de métricas: personas que entran con su cuenta (cuántas, nuevas, y lista con los días que han entrado) y usuarios asiduos de cada app (`supabase/metricas-personas.sql`). La política de privacidad lo explica.
- Todas las apps se ponen al día solas al entrar si llevan más de 10 días sin actualizarse y hay internet (`v1/base/sw-base.js`): se trae lo nuevo antes de enseñar la página, con 8 segundos de espera como mucho. Una app abierta más de 10 días sin recargarse se recarga al volver a ella tras 8 horas fuera, si no hay nada a medias (`v1/base/pwa.js`).
- Secuencia de los metrónomos: al sonar, la vista Compás muestra la secuencia con el mismo dibujo que en Secuencia: colores, números, minutos y aguja.
- Secuencia de los metrónomos: botón «Cancelar», que cierra la secuencia abierta sin guardarla. Un enlace de secuencia compartido abre directamente la pantalla Secuencia.
- Secuencia de los metrónomos, rediseñada (`v1/metronomo/secuencia.js` y `.css`): portada con las plantillas dibujadas, por uso, y las guardadas en «Mías»; la secuencia abierta se ve como una línea de tiempo (ancho = duración, alto = velocidad) y se ajusta un tramo cada vez con − y +. Al sonar, una aguja marca por dónde va. Textos nuevos en `secuencia-i18n/`. Lo guardado y los enlaces compartidos siguen valiendo.
- `utilidades/acordes-audio.js`: saca los acordes (mayor, menor, séptima y menor séptima) de una guitarra grabada sola, con el momento de cada cambio. Lo usa «Pasar a notas» de Practica.
- `v1/base/iconos.js` y `v1/fuentes/iconos/` (la carga `sello.js`): los emojis de los botones salen a trazo y del color del texto en todas las apps, sin tocar los textos. Se hacen con `herramientas/iconos-trazo.py`.
- Metrónomos (`movil.css`): marcajes compactos, con la descripción solo en el elegido.
- `v1/base/cabecera.js` (la carga `sello.js`): el mismo menú arriba en las 8 apps. «Rutinas» y «Mi práctica» a la vista; en ☰, entrar, idioma, cuaderno de alumnos, copia de seguridad, instalar, las otras apps, créditos y privacidad. El pie no cambia.
- Metrónomos (`v1/metronomo/mandos.js`): en el móvil, menú debajo del play con Compás, Marcajes, Secuencia y Sonidos, una pantalla cada vez, con el aspecto de Afina, Practica y Directo. Empezar, velocidad y Tap siguen a mano en todas y nada se para al cambiar.
- Vista escenario de los metrónomos: cada instrumento lo toca un palito (los personajes de los reels), que da el golpe a compás. `v1/base/palitos.js` es común y sirve para cualquier app.
- `utilidades/menu-abajo.js` y `.css`: una utilidad por pantalla en las webs de `montar.js` (`MusicaApp.menuAbajo`), con menú fijo abajo en el móvil y el índice como pestañas en el ordenador. Todas siguen vivas al cambiar: lo que suena o se graba no se corta. Lo usan Afina, Practica y Directo. `Musica.enviar`, los atajos, los audios recibidos y el vídeo en pequeño abren la utilidad que toca.
- `utilidades/una-a-una.js` y `.css`: una sección cada vez en las webs de `montar.js` (`MusicaApp.unaAUna`), con volver a la lista, anterior / siguiente y «Seguir donde lo dejaste»; cada sección se crea al abrirla. Lo usa Aprende. `montar.js` emite `montado`, y el atajo «Seguir con la lección» abre la lección.
- Metrónomos (`v1/metronomo/mandos.js`, común a los cuatro): en el móvil, barra fija abajo con empezar, −, velocidad, + y Tap (− y + pulsados van de 5 en 5); las opciones del compás en cuatro grupos (Practicar, Grabar, Compartir, Ajustes); el marcaje elegido junto al compás con «Cambiar», y cabecera y palos más bajos.
- `utilidades/cuadrar.js`: lleva a compás una melodía grabada con metrónomo. `Tablatura` conoce ocho afinaciones y escribe barras de compás, `Posturas` busca acordes en cualquier afinación y `Armonizar` prefiere cambiar de acorde al empezar el compás.
- `utilidades/midi-archivo.js` (hace archivos .mid), `Tablatura.texto` (la tablatura escrita con letras) y `Grabacion.biblioteca.anotar` (apunta datos junto a una grabación sin tocar el audio).
- `acordes.js` reconoce los renglones de tablatura (`e|--3--0--|`) dentro de un cifrado.
- `utilidades/armonizar.js` (tonos en los que cabe una melodía y acordes que le van), `utilidades/posturas.js` (posturas de guitarra y su dibujo) y `utilidades/quintas.js` (círculo de quintas para marcar tonos); los usa «Pasar a notas» de Practica.
- Botón «Volver arriba», siempre visible, como pieza común (`v1/base/volver-arriba.js`); lo usa Aprende.

### Corregido
- `utilidades/acordes.js`: los acordes con texto delante («Intro: Am G F», «Break x2 | Am | G |») también se transportan y suenan al tocarlos.
- Rider técnico y programa de audición: el título y la cabecera ya no se montan sobre el plano o la primera actuación (chocaban con la clase `cab` de `cabecera.js`).
- «Mis grabaciones»: el botón dice «Parar» mientras suena, también si la lista se actualiza o la grabación tarda en cargar; «Compartir» y «Grabar encima» paran lo que esté sonando.
- Metrónomos con el móvil tumbado: el compás vuelve a ir a la izquierda y los mandos a la derecha, y el círculo cabe en la pantalla.
- iPhone: el micrófono no se abría si antes había sonado la app («AudioSession category is not compatible with audio capture»), en «Revisa tu compás», grabar, afinar y los retos (`v1/base/micro.js`). Si el micro falla por otra causa, el aviso sale claro y en el idioma de la app.
- Metrónomos en el móvil (`v1/metronomo/movil.css`, nuevo y común a los cuatro): ya no se salen de la pantalla en alemán o tamil, etiquetas y velocidad elegida con más contraste, botones más grandes para el dedo y «Entrar» se queda en la cabecera en vez de flotar sobre los mandos.
- Cabecera: si «Rutinas» y «Entrar» no caben juntos, «Rutinas» se queda en su icono.
- `melodia.js`: un golpe fuerte o una voz floja dejaban la melodía sin notas; ahora el volumen se ajusta a los trozos cantados y se filtran graves y soplido.
- Espejo: en grande no se veía cómo volver. Ahora hay un botón «Cerrar» arriba, y también vale tocar la imagen o el botón atrás del móvil.
- El pitido de cuadrar se quedaba dentro de la toma con más de 0,8 s de retraso (altavoces Bluetooth): ahora se busca hasta 1,5 s.
- Una toma podía quedar guardada dos veces en «Mis grabaciones».
- Aviso para practicar: el texto dice ahora de qué app es y el objetivo del día, y las apps ya instaladas se ponen al día antes de activarlo (`updateViaCache: 'none'`), para que no llegue sin texto.
- Copia de seguridad: al recuperar, cuenta también cuándo se cambió lo que en Directo es solo de cada músico.
- El código QR de una rutina salía detrás del panel de Rutinas y no se veía: `Enlaces.mostrarQR` va ahora por encima de todo.

### Añadido
- Notas de una melodía (`v1/utilidades/melodia.js`): de una voz sola o una guitarra nota a nota saca las notas, con su tiempo y el desvío respecto al La 440. Y tablatura (`v1/utilidades/tablatura.js`): el recorrido con menos saltos por el mástil, con cejilla, afinación y zona. Los usa Practica.
- El icono de la app y el sello «Creada por Lito», pequeños como el logo de una cadena de televisión, en todos los vídeos (arriba a la derecha) y en la imagen del plano de escenario (`v1/base/marca.js`). Sale la app que hizo el vídeo aunque se abra en otra. La imagen se vuelve a codificar siempre, como mucho a 720p; si el aparato no puede, el vídeo sale sin la marca.
- El metrónomo dentro del vídeo, «En círculo» o «En fila», arriba a la izquierda (`v1/base/compas-video.js`): al grabarse en vídeo se apunta la hora de cada golpe y la vista se dibuja al montar el vídeo, a tiempo con el sonido. Se ve también sobre la cámara y se pone o se quita antes de grabar o después, en el panel. `Video.montar` admite `encima`.
- Los avisos cortos (`Musica.aviso`) no se veían a pantalla completa, como en el escenario de Directo.
- Rutinas en Aprende: los botones principales salían oscuros sobre fondo oscuro y no se leían.
- Al abrir una app se renuevan también los archivos comunes que solo se cargan al usarlos (`v1/base/sw-base.js`): la cámara y el dibujo del metrónomo en el vídeo se quedaban en la versión anterior aunque se abriera la app dos veces.
- Cámara en un recuadro pequeño para grabarse sin dejar de usar la app (`mini` en `camara.js` y `video-solo.js`) y `Grabacion.guardarVideo`; los usa el escenario de Directo.
- Vídeo del día en las rutinas (`v1/base/video-solo.js`): al terminar una rutina, un vídeo de hasta 3 minutos con la cámara y el micro, sin metrónomo. Queda en «Mis grabaciones», y en Rutinas hay una lista con «Comparar vídeos».
- «Comparar vídeos» en «Mis grabaciones» (`v1/base/comparar.js`): dos vídeos uno al lado del otro, a la vez y empezando en el primer tiempo de compás, con el sonido del que se elija. De serie, el último y el más antiguo del mismo palo.
- El metrónomo «En círculo» dentro del vídeo, arriba a la izquierda (`v1/base/compas-video.js`): al grabarse en vídeo se apunta la hora de cada golpe y la vista se dibuja al montar el vídeo, a tiempo con el sonido. Se ve también sobre la cámara y se pone o se quita antes de grabar o después, en el panel. `Video.montar` admite `encima`.
- «Grabar en vídeo» en los metrónomos (`v1/base/camara.js` + `camara-i18n/`): graba con la cámara mientras suena el metrónomo, con cuenta atrás, cámara de delante o de detrás y 480p o 720p. La imagen se cuadra sola con el sonido y sale un MP4 para compartir o guardar; queda también en «Mis grabaciones» (base aparte, `musica-imagenes`). Nada sale del aparato. La copia de seguridad lleva el sonido, no la imagen. `Video.montar` admite `margen`.
- Índice en grupos plegables (`v1/utilidades/montar.js` + `indice-grupos.css`): si los grupos de `config.js` llevan `color` e `icono`, el índice sale por grupos, sin deslizar de lado, y cada sección recibe el color del suyo. Lo usa Aprende.
- Espejo (`v1/utilidades/espejo.js` + `espejo-i18n/`): la cámara en directo para verse las manos mientras se toca, con cámara de delante o de detrás, vuelta de la imagen, congelar y ver en grande. No graba ni envía nada, y se apaga al cerrarlo o al salir. Lo usa Aprende. Párrafo de la cámara en la página legal.
- `Video.montar` y `Video.panel` (`v1/base/video.js`): ponen otro sonido a un vídeo y lo dejan listo para compartir en MP4. Si es un trozo seguido copia la imagen sin tocarla; con saltos o vueltas la vuelve a codificar, a 720p como mucho. Todo en el aparato. Lo usa Practica.
- Vídeo (`v1/base/video.js` + `video-i18n/`): `Video.visor` enseña la imagen de un vídeo siguiendo al sonido, que va por Web Audio (frenado, saltos y bucles), con pantalla grande y miniatura al bajar por la página; `Video.sonido` saca el audio de vídeos grandes sin cargarlos enteros, con Mediabunny (`v1/base/lib/mediabunny/`), que solo se carga entonces. Lo usa Practica. `recibir.js` entrega los vídeos compartidos tal cual a la app que sabe abrirlos.
- Tira de ritmo (`v1/utilidades/tira-ritmo.js` + `tira-ritmo.css`): un compás en casillas con acentos, flechas o números, por voces, que se ilumina mientras suena; reloj propio, golpe seco y casillas pulsables. La usa Aprende.
- Pitido para cuadrar las grabaciones (`Eco.pitido`, `Eco.buscarPitido`, `Grabacion.pitido`): un chirrido corto antes y después de cada toma mide el retraso del micro, corrige la deriva y se recorta solo. Funciona con el altavoz y también acercando un auricular al micro; se puede apagar. Lo usan los metrónomos, «Grabar encima» y Practica.
- Clic en un oído (`v1/utilidades/pista.js` + `pista-i18n/`, `v1/utilidades/pulso.js`): la música en mono por un lado y el clic por el otro, con compases de cuenta, encima de una grabación de tempo fijo. `Pulso.analizar` saca el tempo y dónde cae el pulso, y avisa si el tempo cambia. Descarga en WAV y prueba de los dos oídos. El clic se guarda con la canción de Practica. Lo usan Practica y Directo.
- Marcajes complejos (`v1/metronomo/complejos.js` + `complejos-i18n/`): once clases (ritmos cruzados, tres contra dos, remate y silencio…) con nombre, descripción y traducciones comunes; cada metrónomo pone los golpes en su `js/marcajes.js` con `MusicaComplejos.poner`.
- Partituras y fotos (`v1/utilidades/partituras.js` + `partituras-i18n/`): guarda en el aparato las páginas de un PDF o fotos, ya reducidas y sin márgenes, y las enseña para tocar pasando páginas. Usa PDF.js (`v1/base/lib/pdfjs/`), que solo se carga al abrir un PDF. Entra en la copia de seguridad. Lo usa Directo.
- «Audición de alumnos» (`v1/base/audicion.js` + `audicion-i18n/`, `#audicion`), para profesores: turnos con alumno, obra, autor, instrumento, duración y qué preparar; a qué hora sale cada uno; programa de mano y guion en papel, PDF o texto; y pantalla para la sala con «Ahora», «Siguiente» y «Que se prepare», que se puede llevar a un proyector en otra ventana. De serie solo se ve el nombre de pila. Se abre desde Directo y desde el cuaderno de alumnos. Solo en el aparato; entra en la copia de seguridad.
- `PanelKit.abrir` y `Hoja.abrir` aceptan `alCerrar`, y `PanelKit.variables` está disponible para otras pantallas.
- Rider técnico y plano de escenario (`v1/utilidades/plano.js`, `v1/utilidades/rider.js` + `rider-i18n/`): se colocan los músicos arrastrando dibujos y de ahí salen solos la lista de canales, los monitores y el material. En papel, PDF, imagen o texto. No guarda nada por su cuenta: lo hace la app. Lo usa Directo.
- «Cuaderno de alumnos» en todas las apps (`v1/base/cuaderno.js` + `cuaderno-i18n/`), para profesores: obras de cada alumno con estado, tempo actual y objetivo, notas de clase y deberes. Los deberes son una rutina que se manda por enlace o QR, sin el nombre del alumno. Solo en el aparato; entra en la copia de seguridad. Está en el pie y en Rutinas. `Rutina.editar`, `pasos`, `compartir` y `qr` se pueden usar desde otras piezas.
- Tarjeta «Hoy te propongo» (`v1/utilidades/propuesta.js` + `propuesta-i18n/`): una lección al día por sorteo con pesos (nueva, reto sin superar, repaso o sorpresa), con «Otra» y «Ocultar», sin cuenta ni servidor. La usa Aprende.
- «Reloj MIDI» en los cuatro metrónomos (`v1/metronomo/reloj-midi.js`): una caja de ritmos, un teclado o un pedal de eco conectado sigue el tempo, y empieza y para con el metrónomo. El evento `programado` del motor dice ahora cuánto dura cada paso.
- `v1/base/midi.js` + `midi-i18n/`: elegir un aparato MIDI y mandarle mensajes. Lo usan los metrónomos y Directo (cambio de sonido en cada canción).
- Recordatorio para practicar en «Mi práctica» de todas las apps (`v1/base/avisos.js`): días y hora, en el calendario (Google Calendar o archivo .ics) o con una notificación aunque la app esté cerrada (`supabase/avisos.sql`, función `avisos-practica` y `push` en `sw-base.js`). La notificación solo se ofrece cuando el servidor está montado.
- «Silencios al azar» en los metrónomos (`v1/metronomo/silencios.js`): de vez en cuando el motor calla un compás entero (`Motor.silencios`, evento `callado`) para comprobar si se mantiene el pulso.
- Utilidad «Tus cuerdas» (`v1/utilidades/cuerdas.js`): octavación con el micrófono y aviso de cambio de cuerdas por instrumento. La usa Afina.
- «Rutinas preparadas» en el panel de Rutinas de todas las apps (`v1/base/rutina.js`): diez rutinas listas para empezar o guardar y cambiar, con las de la app abierta primero; en los metrónomos usan el estilo elegido.
- `v1/utilidades/montar.js`: con `MusicaApp.grupos` la página y el índice se parten en grupos con título. Lo usa Aprende.
- `v1/utilidades/afinar.js` + `afinar-i18n/`: afinador pequeño para meter dentro de otra pantalla. Lo usa Directo en el escenario.
- `v1/base/comprobar.js`: mira si lo que usa una app está guardado para funcionar sin conexión (y guarda lo que falte), si la pantalla puede quedarse encendida y la batería. Lo usa Directo en «¿Todo listo?». `Nylon.archivos` da las direcciones de sus muestras.
- `v1/base/hoja.js`: hojas para imprimir o guardar en PDF, con vista previa, copiar el texto y descargar en CSV. Lo usa Directo.
- «Mi práctica» no cuenta como práctica las pausas del concierto en Directo.
- Atajos del icono (`v1/base/atajos.js`): recibe los `shortcuts` del manifest de cada app (palo o estilo, próximo concierto, seguir con la lección).
- «Copia de seguridad» en todas las apps (`v1/base/copia.js`): guarda en un archivo ajustes, sonidos, marcajes, secuencias, rutinas, repertorio, lecciones, diario y, si se quiere, canciones y grabaciones; lo recupera en este u otro aparato sin borrar ni duplicar nada. Con pocos datos, también por código QR.
- «Mi práctica» en todas las apps (`v1/base/diario.js`): apunta solo, en el aparato, cuánto se practica y qué; racha, objetivo diario, semana, mes y el tempo más rápido con una prueba limpia de «Revisa tu compás». Botón de calendario arriba y enlace al pie.
- «Descargar audio» en los cuatro metrónomos (`v1/metronomo/exportar.js`): crea en segundos un archivo con lo que suena ahora (1-10 min) o con la secuencia entera, y lo deja en «Mis grabaciones».
- `v1/utilidades/nylon.js` + `v1/utilidades/nylon/`: guitarra española con muestras de cuerdas de nailon (FluidR3_GM, CC BY 3.0). `Acordes.tocar` la usa si la app carga `nylon.js` (Directo).
- Licencia 0BSD y documentación del Open Source Starter Kit.
- `v1/utilidades/acordes.js`: leer, transportar y hacer sonar acordes (antes solo en Directo; ahora lo usan Directo y Aprende).
- Aprende en la lista de apps del pie (`sello.js`), en Créditos (tipografías, sonidos, YIN) y en la página de métricas.
- Créditos: guitarra española de Aprende (muestras de nailon FluidR3_GM, CC BY 3.0), en 61 idiomas.
