# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[SemVer](https://semver.org/lang/es/).

## [Sin publicar]

### Corregido
- Una toma podía quedar guardada dos veces en «Mis grabaciones».
- Aviso para practicar: el texto dice ahora de qué app es y el objetivo del día, y las apps ya instaladas se ponen al día antes de activarlo (`updateViaCache: 'none'`), para que no llegue sin texto.
- Copia de seguridad: al recuperar, cuenta también cuándo se cambió lo que en Directo es solo de cada músico.
- El código QR de una rutina salía detrás del panel de Rutinas y no se veía: `Enlaces.mostrarQR` va ahora por encima de todo.

### Añadido
- Marcajes complejos (`v1/metronomo/complejos.js` + `complejos-i18n/`): once clases (ritmos cruzados, tres contra dos, remate y silencio…) con nombre, descripción y traducciones comunes; cada metrónomo pone los golpes en su `js/marcajes.js` con `MusicaComplejos.poner`.
