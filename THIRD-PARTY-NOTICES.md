# Avisos de terceros

El código propio está bajo 0BSD (ver `LICENSE`). Los componentes de esta lista
**no** están bajo 0BSD: conservan su licencia y sus condiciones. Las técnicas
publicadas que se usan (algoritmo McLeod, síntesis Karplus–Strong) tienen implementación propia.

| Componente | Tipo | Licencia | Origen | Dónde |
|---|---|---|---|---|
| lamejs (codificar grabaciones en MP3) | dependencia | LGPL-3.0 | https://github.com/zhuker/lamejs | `v1/base/lib/lame.min.js`; licencia y aviso en `v1/base/lib/` (LICENSE-lamejs.txt, LGPL-3.0.txt, GPL-3.0.txt, LEEME-lamejs.txt). Archivo separado y sustituible. |
| qrcode-generator (código QR de los enlaces) | dependencia | MIT | https://github.com/kazuhikoarase/qrcode-generator | `v1/base/lib/qrcode.js`; licencia en `v1/base/lib/LICENSE-qrcode-generator.txt`. Se carga solo al pedir un QR. |
| Mediabunny 1.66.8 (leer y montar vídeos) | dependencia | MPL-2.0 | https://github.com/Vanilagy/mediabunny | `v1/base/lib/mediabunny/` (LICENSE, LEEME.txt), copia sin modificar. Se carga solo cuando hace falta. |
| @mediabunny/aac-encoder 1.66.8, con FFmpeg dentro (sonido AAC de los vídeos) | dependencia | MPL-2.0 y LGPL-2.1-or-later | https://github.com/Vanilagy/mediabunny, https://ffmpeg.org | `v1/base/lib/mediabunny/` (LICENSE, LICENSE-ffmpeg-LGPL-2.1.txt, LEEME.txt), copia sin modificar en archivo aparte. Se carga solo si el navegador no codifica AAC. |
| PDF.js (abrir los PDF de las partituras) | dependencia | Apache-2.0 | https://github.com/mozilla/pdf.js | `v1/base/lib/pdfjs/` (LICENSE, LEEME.txt). Se carga solo al abrir un PDF. |
| Foxit Fonts y Liberation Fonts (letras de los PDF que no traen las suyas) | recurso (tipografía) | BSD-3-Clause y OFL-1.1 | con PDF.js | `v1/base/lib/pdfjs/standard_fonts/` (LICENSE_FOXIT, LICENSE_LIBERATION) |
| Alfa Slab One | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/alfa-slab-one/` (con OFL.txt) |
| Anton | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/anton/` (con OFL.txt) |
| Atkinson Hyperlegible | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/atkinson-hyperlegible/` (con OFL.txt) |
| Bricolage Grotesque | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/bricolage-grotesque/` (con OFL.txt) |
| DM Mono | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/dm-mono/` (con OFL.txt) |
| DM Sans | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/dm-sans/` (con OFL.txt) |
| Figtree | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/figtree/` (con OFL.txt) |
| Fraunces | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/fraunces/` (con OFL.txt) |
| Gloock | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/gloock/` (con OFL.txt) |
| Instrument Sans | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/instrument-sans/` (con OFL.txt) |
| Young Serif | recurso (tipografía) | OFL-1.1 | Google Fonts | `v1/fuentes/young-serif/` (con OFL.txt) |
| Voces que cuentan en voz alta (57 idiomas) | recurso (audio) | sin licencia de redistribución clara: términos de Microsoft Azure Speech y Google Translate | generadas con esos servicios | `v1/metronomo/voz/` |
| Supabase | servicio | Términos de Supabase | https://supabase.com | `v1/metronomo/nube.js`, `v1/base/metricas.js`, `metricas/`; clave `anon` pública; un fork debe usar su propio proyecto |
| Código asistido por IA (Claude) | IA | revisado y asumido por el autor; publicado como propio bajo 0BSD | commits con «Co-Authored-By: Claude» | todo el repo |
