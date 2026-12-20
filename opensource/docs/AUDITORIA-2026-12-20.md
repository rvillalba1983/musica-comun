# Informe de auditoría de las 8 apps (20-dic-2026)

Parte de la revisión legal del 14-dic (privacidad, créditos, fuentes locales) y la completa con
`audit-project.sh`/`.ps1` (mismo resultado en Bash y PowerShell en los 8 repos) y Gitleaks 8.21.2
sobre todo el historial. Ningún repo se ha publicado ni cambiado de visibilidad: los 8 ya eran públicos.

## Resumen

| Repo | CRÍTICO | ALTO | Notas |
|---|---|---|---|
| afina (piloto, con el kit) | 0 | 0 | Carga Google Fonts (ver abajo) |
| practica | 1 (sin LICENSE) | 1 | Signalsmith Stretch (MIT) |
| musica-comun | 1 (sin LICENSE) | 2 | lamejs (LGPL), tipografías OFL, voces |
| metronomo-flamenco / latino / cancion-autor / estilos | 1 (sin LICENSE) | 1 | samples Freesound CC0 incrustados |
| directo | 1 (sin LICENSE) | 0 | en `main` solo hay README; la app está en una rama |

El único CRÍTICO común es la **falta de LICENSE**: hoy, legalmente, nadie puede reutilizar el código.
Se resuelve instalando el kit.

## Por categorías

**Código propio** (JS/CSS/HTML de las apps y de musica-comun): pasa a 0BSD al instalar el kit.

**Material generado o asistido por IA** — MEDIO: casi todo el código se escribió con Claude
(commits con «Co-Authored-By: Claude»). Lito lo revisa, lo asume y lo publica como propio. No hay
indicios de fragmentos copiados de proyectos ajenos, pero no se ha hecho una búsqueda exhaustiva.

**Dependencias / código de terceros** (NO pasan a 0BSD):
- ALTO · `musica-comun/v1/base/lib/lame.min.js` — lamejs, **LGPL-3.0**. Debe conservar su licencia y
  aviso (ya están: LICENSE-lamejs, LGPL-3.0.txt, GPL-3.0.txt, LEEME) y seguir siendo un archivo
  separado y sustituible. Es compatible con publicar el resto bajo 0BSD.
- MEDIO · `practica/js/lib/signalsmith-stretch.js` — **MIT**: conservar su aviso (ya está).

**Recursos de terceros** (NO pasan a 0BSD):
- BAJO · 10 familias tipográficas en `musica-comun/v1/fuentes/` — **OFL-1.1**, con su OFL.txt.
- MEDIO · samples de palmas/cajón/nudillos en `js/sonidos-reales.js` de los 4 metrónomos —
  **CC0** de Freesound (comprobados el 14-dic; créditos en la cabecera del archivo).
- ALTO · voces que cuentan en `musica-comun/v1/metronomo/voz/` (57 idiomas) — generadas con
  Microsoft Azure y, en algunos idiomas, Google Translate TTS. Su reutilización depende de los
  términos de esos servicios (sin licencia clara para redistribuir). Declararlas como «no 0BSD» y,
  si Lito quiere, regenerarlas con Azure o voces Piper (CC0/CC BY).
- BAJO · iconos e imágenes de `img/`: propios.

**Servicios externos** — MEDIO: Supabase (login, grabaciones, métricas), Google Fonts (solo Afina),
Azure/Google TTS (voces ya generadas). Un fork debe crear su propio proyecto de Supabase.

**Secretos y credenciales** — BAJO: Gitleaks marca la clave de Supabase en `nube.js`,
`metricas.js`, `metricas/index.html` y el antiguo `js/nube.js`. Decodificada, es la clave **`anon`**
(pública por diseño; la protección son las políticas RLS ya revisadas). No hay `service_role`,
tokens ni claves privadas. Al instalar el kit en esos repos hay que añadir sus *fingerprints* a
`.gitleaksignore` para que el workflow no falle.

**Datos personales** — MEDIO: el correo de Lito aparece en `legal.html` y en `SECURITY.md` (público con
su permiso, 14-dic). Los `.sql` de `supabase/` son esquemas y políticas, sin datos de usuarios.

**Propiedad intelectual sin acreditar** — MEDIO: Afina enlaza tipografías desde
`fonts.googleapis.com`, contra la regla del 14-dic de servirlas desde `/musica-comun/v1/fuentes/`
(envía la IP del visitante a Google). Arreglo propuesto: un PR aparte (cambia la app).
(En musica-comun el aviso de Google Fonts es un falso positivo: `creditos.js` solo lo menciona.)

## Decisión de licencia

Lito eligió **0BSD** (20-dic). 0BSD no concede patentes de forma expresa; en estas apps el riesgo es
bajo (técnicas publicadas como McLeod o Karplus–Strong, cuya patente caducó), así que no se
recomienda Apache-2.0 salvo que una empresa lo pida.

## Lo que falta para cada repo

1. Instalar el kit (como en Afina), rellenar THIRD-PARTY-NOTICES y añadir `.gitleaksignore`.
2. Lito revisa y aprueba el PR.
3. Ninguna release se publica sola: `release.yml` solo crea borradores.
