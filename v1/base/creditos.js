/*
 * creditos.js — Créditos: todo lo que usa cada app, con su licencia y enlace (nivel 1: todas las apps).
 *
 * No hace falta cargarlo en las webs: sello.js pone «Créditos» en el pie (enlace a #creditos) y carga este
 * archivo cuando alguien lo abre. También se puede abrir con window.Creditos.abrir().
 * Se pinta encima de la app con sus propios colores y letras (los lee de la página), así que cada app lo
 * ve con su diseño. Solo sale lo que usa la app que lo abre (lista USOS más abajo).
 * Textos en otros idiomas: creditos-i18n/<idioma>.js (inglés a mano; el resto, traducción automática
 * desde el inglés). Lo que no se traduce: nombres, licencias y títulos de las grabaciones.
 *
 * Al añadir algo a una app (librería, tipografía, sonido, servicio…), añádelo aquí.
 */
(function () {
  'use strict';
  if (window.Creditos) return;

  const BASE = ((document.currentScript && document.currentScript.src) || location.href).replace(/[^/]*$/, '');
  const APP = location.pathname.split('/').filter(Boolean)[0] || '';
  const METRONOMOS = ['metronomo-flamenco', 'metronomo-latino', 'metronomo-cancion-autor', 'metronomo-estilos'];
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);

  const LIC = {
    ofl: ['SIL OFL 1.1', 'https://openfontlicense.org/'],
    mit: ['MIT', 'https://opensource.org/license/mit'],
    apache: ['Apache 2.0', 'https://www.apache.org/licenses/LICENSE-2.0'],
    mpl2: ['MPL-2.0', 'https://www.mozilla.org/MPL/2.0/'],
    lgpl21: ['LGPL-2.1', 'https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html'],
    lgpl: ['LGPL-3.0', 'https://www.gnu.org/licenses/lgpl-3.0.html'],
    cc0: ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    ccby3: ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/']
  };

  // Tipografías de cada app (Google Fonts) y para qué se usan
  const LETRAS = {
    'metronomo-flamenco': [['Gloock', 'Títulos'], ['Figtree', 'Texto']],
    'metronomo-latino': [['Alfa Slab One', 'Títulos'], ['Figtree', 'Texto']],
    'metronomo-cancion-autor': [['Fraunces', 'Títulos'], ['Figtree', 'Texto']],
    'metronomo-estilos': [['Bricolage Grotesque', 'Títulos'], ['DM Sans', 'Texto']],
    afina: [['Young Serif', 'Títulos'], ['Atkinson Hyperlegible', 'Texto']],
    practica: [['Bricolage Grotesque', 'Títulos'], ['Instrument Sans', 'Texto'], ['DM Mono', 'Números']],
    directo: [['Anton', 'Títulos'], ['Figtree', 'Texto'], ['DM Mono', 'Números']],
    aprende: [['Fraunces', 'Títulos'], ['DM Sans', 'Texto'], ['DM Mono', 'Números']]
  };

  // Voz que cuenta (metrónomos): la voz de cada idioma (musica-comun/v1/metronomo/voz/<idioma>.json)
  const VOCES = {
    es: 'es-ES-AlvaroNeural', en: 'en-US-AndrewNeural', zh: 'zh-CN-YunyangNeural', 'zh-TW': 'zh-TW-YunJheNeural',
    hi: 'hi-IN-MadhurNeural', ar: 'ar-SA-HamedNeural', fr: 'fr-FR-YvesNeural', bn: 'bn-BD-PradeepNeural',
    pt: 'pt-BR-AntonioNeural', ru: 'ru-RU-DmitryNeural', ur: 'ur-PK-AsadNeural', id: 'id-ID-ArdiNeural',
    de: 'de-DE-ChristophNeural', ja: 'ja-JP-KeitaNeural', mr: 'mr-IN-ManoharNeural', te: 'te-IN-MohanNeural',
    tr: 'tr-TR-AhmetNeural', ta: 'ta-IN-ValluvarNeural', vi: 'vi-VN-NamMinhNeural', ko: 'ko-KR-InJoonNeural',
    tl: 'fil-PH-AngeloNeural', fa: 'fa-IR-FaridNeural', sw: 'sw-KE-RafikiNeural', jv: 'jv-ID-DimasNeural',
    it: 'it-IT-DiegoNeural', gu: 'gu-IN-NiranjanNeural', th: 'th-TH-NiwatNeural', kn: 'kn-IN-GaganNeural',
    am: 'am-ET-AmehaNeural', yo: 'en-NG-AbeoNeural', ig: 'en-NG-AbeoNeural', ms: 'ms-MY-OsmanNeural',
    ps: 'ps-AF-GulNawazNeural', my: 'my-MM-ThihaNeural', pl: 'pl-PL-MarekNeural', ml: 'ml-IN-MidhunNeural',
    uz: 'uz-UZ-SardorNeural', uk: 'uk-UA-OstapNeural', su: 'su-ID-JajangNeural', ne: 'ne-NP-SagarNeural',
    az: 'az-AZ-BabekNeural', zu: 'zu-ZA-ThembaNeural', nl: 'nl-NL-MaartenNeural', ca: 'ca-ES-EnricNeural',
    gl: 'gl-ES-RoiNeural', sv: 'sv-SE-MattiasNeural', fi: 'fi-FI-HarriNeural', da: 'da-DK-JeppeNeural',
    no: 'nb-NO-FinnNeural', el: 'el-GR-NestorasNeural', cs: 'cs-CZ-AntoninNeural', hu: 'hu-HU-TamasNeural',
    ro: 'ro-RO-EmilNeural', he: 'he-IL-AvriNeural', eu: 'google', ha: 'google', pa: 'google'
  };
  const CERCANO = { or: 'hi', bho: 'hi', mai: 'hi', sd: 'ur', ceb: 'tl' };

  // Grabaciones de percusión de serie (por si la web no trae js/sonidos-reales.js con sus créditos)
  const INSTRUMENTO = {
    palmaClara: 'Palmas', palmaSorda: 'Palmas', cajonBajo: 'Cajón', cajonAgudo: 'Cajón', nudillo: 'Golpe en madera'
  };

  // Directo toca los compases de los metrónomos con sus sonidos (compases.js), sin cargar sus archivos en la página
  const DE_LOS_METRONOMOS = [
      { autor: "kbeezy88", instrumento: "palmaClara", licencia: 'CC0 1.0', titulo: "Flamenco_Claps_A-01.wav", url: "https://freesound.org/people/kbeezy88/sounds/507247/" },
      { autor: "kbeezy88", instrumento: "palmaClara", licencia: 'CC0 1.0', titulo: "Flamenco_Claps_A-03.wav", url: "https://freesound.org/people/kbeezy88/sounds/507245/" },
      { autor: "kbeezy88", instrumento: "palmaClara", licencia: 'CC0 1.0', titulo: "Flamenco_Claps_A-05.wav", url: "https://freesound.org/people/kbeezy88/sounds/507248/" },
      { autor: "kbeezy88", instrumento: "palmaSorda", licencia: 'CC0 1.0', titulo: "Flamenco_Clap_A-04.wav", url: "https://freesound.org/people/kbeezy88/sounds/507244/" },
      { autor: "kbeezy88", instrumento: "palmaSorda", licencia: 'CC0 1.0', titulo: "Flamenco_Claps_A-02.wav", url: "https://freesound.org/people/kbeezy88/sounds/507246/" },
      { autor: "MirandaViscous", instrumento: "cajonBajo", licencia: 'CC0 1.0', titulo: "Cajon Bass Druim  02.wav", url: "https://freesound.org/people/MirandaViscous/sounds/642476/" },
      { autor: "bikesnbassboi", instrumento: "cajonBajo", licencia: 'CC0 1.0', titulo: "cajonbass.wav", url: "https://freesound.org/people/bikesnbassboi/sounds/517523/" },
      { autor: "MirandaViscous", instrumento: "cajonAgudo", licencia: 'CC0 1.0', titulo: "Cajon Snare 02.wav", url: "https://freesound.org/people/MirandaViscous/sounds/642477/" },
      { autor: "bikesnbassboi", instrumento: "cajonAgudo", licencia: 'CC0 1.0', titulo: "cajonsnare.wav", url: "https://freesound.org/people/bikesnbassboi/sounds/517522/" },
      { autor: "NoisyRedFox", instrumento: "nudillo", licencia: 'CC0 1.0', titulo: "SingleKnock_Wood", url: "https://freesound.org/people/NoisyRedFox/sounds/742356/" },
      { autor: "UberBosser", instrumento: "nudillo", licencia: 'CC0 1.0', titulo: "knock.wav", url: "https://freesound.org/people/UberBosser/sounds/421585/" }
  ];

  // Cada entrada: [grupo, nombre, para qué, licencia (clave de LIC o texto), enlace, apps (omitido = todas)]
  function lista() {
    const L = [];
    const met = METRONOMOS;
    L.push(['Hecha por', 'Lito', 'Idea, diseño y pruebas', '', 'https://github.com/rvillalba1983']);
    L.push(['Hecha por', 'Claude Code (Anthropic)', 'Asistente de programación', '', 'https://claude.com/claude-code']);
    if (APP === 'metronomo-flamenco') L.push(['Voces', 'Lito', 'Jaleos grabados con su voz', '', '']);
    L.push(['Voces', tr('Personas que usan la app'), 'Grabaciones que suben con su cuenta: son de quien las sube', '', '', met]);
    // Voz que cuenta
    const lv = VOCES[LANG] ? LANG : (CERCANO[LANG] || 'es');
    if (VOCES[lv] === 'google')
      L.push(['Voces', tr('Google Traductor'), 'Voz que cuenta en este idioma (generada y guardada en la app)', '',
        'https://translate.google.com/', met]);
    else
      L.push(['Voces', 'Microsoft Azure · ' + VOCES[lv], 'Voz que cuenta en este idioma (generada y guardada en la app)', '',
        'https://learn.microsoft.com/azure/ai-services/speech-service/language-support', met]);
    // Percusión: lo que trae la propia web en js/sonidos-reales.js
    const sr = APP === 'directo' ? DE_LOS_METRONOMOS : window.FlamencoSonidosReales && window.FlamencoSonidosReales.creditos;
    if (sr && sr.length) {
      const porAutor = {};
      sr.forEach(c => {
        const k = c.autor + '|' + (INSTRUMENTO[c.instrumento] || c.instrumento);
        (porAutor[k] = porAutor[k] || []).push(c);
      });
      Object.keys(porAutor).forEach(k => {
        const [autor, inst] = k.split('|'), cs = porAutor[k];
        L.push(['Sonidos', autor + ' · Freesound', inst, /CC0/.test(cs[0].licencia) ? 'cc0' : cs[0].licencia,
          'https://freesound.org/people/' + encodeURIComponent(autor) + '/', null, cs.map(c => [c.titulo, c.url])]);
      });
      L.push(['Sonidos', 'Lito', 'El resto de sonidos se crean en el propio navegador, sin grabaciones', '', '', met]);
    }
    L.push(['Sonidos', 'Lito', 'Los sonidos de la app se crean en el propio navegador, sin grabaciones', '', '', ['afina']]);
    // Aprende: guitarra española con muestras de nailon (Lito, 20-dic); lo demás, sintetizado
    L.push(['Sonidos', 'Frank Wen · FluidR3_GM (gleitz/midi-js-soundfonts)', 'Guitarra española: muestras de cuerdas de nailon', 'ccby3',
      'https://github.com/gleitz/midi-js-soundfonts', ['aprende', 'directo', 'practica']]);
    L.push(['Sonidos', 'Lito', 'El resto de sonidos se crean en el propio navegador, sin grabaciones', '', '', ['aprende', 'directo']]);
    // Tipografías
    (LETRAS[APP] || []).forEach(([f, uso]) =>
      L.push(['Tipografías', f, uso, 'ofl', 'https://fonts.google.com/specimen/' + f.replace(/ /g, '+')]));
    // Librerías
    L.push(['Librerías', 'supabase-js', 'Conexión con la base de datos', 'mit', 'https://github.com/supabase/supabase-js', met]);
    L.push(['Librerías', 'lamejs 1.2.1 (lame.min.js)', 'Guardar las grabaciones en MP3 cuando el navegador no sabe hacerlo de otra forma', 'lgpl',
      'https://github.com/zhuker/lamejs', met.concat('afina', 'directo'),
      [[tr('Código fuente'), 'https://github.com/zhuker/lamejs'], [tr('Licencia'), BASE + 'lib/LEEME-lamejs.txt']]]);
    L.push(['Librerías', 'PDF.js (Mozilla)', 'Abrir los PDF de las partituras', 'apache', 'https://mozilla.github.io/pdf.js/', ['directo'],
      [[tr('Licencia'), BASE + 'lib/pdfjs/LICENSE'], ['Foxit', BASE + 'lib/pdfjs/standard_fonts/LICENSE_FOXIT'], ['Liberation', BASE + 'lib/pdfjs/standard_fonts/LICENSE_LIBERATION']]]);
    L.push(['Librerías', 'Mediabunny 1.66.8', 'Leer y montar los vídeos', 'mpl2', 'https://github.com/Vanilagy/mediabunny', ['practica'],
      [[tr('Licencia'), BASE + 'lib/mediabunny/LICENSE']]]);
    L.push(['Librerías', '@mediabunny/aac-encoder 1.66.8 · FFmpeg', 'Leer y montar los vídeos', 'lgpl21', 'https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder', ['practica'],
      [['FFmpeg', 'https://ffmpeg.org/'], [tr('Licencia'), BASE + 'lib/mediabunny/LEEME.txt']]]);
    L.push(['Librerías', 'Signalsmith Stretch', 'Cambiar la velocidad sin cambiar el tono, y el tono sin cambiar la velocidad', 'mit',
      'https://signalsmith-audio.co.uk/code/stretch/', ['practica']]);
    // Ideas y métodos
    L.push(['Ideas y métodos', 'Philip McLeod, Geoff Wyvill · MPM', 'Detectar la nota que suena', '',
      'https://www.cs.otago.ac.nz/research/publications/oucs-2008-03.pdf', ['afina', 'practica']]);
    L.push(['Ideas y métodos', 'Kevin Karplus, Alex Strong', 'Sonido de cuerda pulsada', '',
      'https://en.wikipedia.org/wiki/Karplus%E2%80%93Strong_string_synthesis', ['afina', 'directo', 'aprende']]);
    L.push(['Ideas y métodos', 'Alain de Cheveigné, Hideki Kawahara · YIN', 'Reconocer la nota que tocas en los retos', '',
      'https://doi.org/10.1121/1.1458024', ['aprende']]);
    // Servicios
    L.push(['Servicios', 'GitHub Pages', 'Alojamiento de la web', '', 'https://pages.github.com/']);
    // Google Fonts solo si la página carga de verdad sus tipografías de allí
    if (document.querySelector('link[href*="fonts.googleapis.com"]'))
      L.push(['Servicios', 'Google Fonts', 'Tipografías', '', 'https://fonts.google.com/']);
    L.push(['Servicios', 'Supabase', 'Base de datos, archivos y entrar con Google', '', 'https://supabase.com/', met]);
    L.push(['Servicios', 'jsDelivr', 'Sirve la librería de Supabase', '', 'https://www.jsdelivr.com/', met]);
    // Traducciones
    L.push(['Traducciones', 'Español', 'Texto original', '', '']);
    L.push(['Traducciones', 'English', 'Traducido a mano', '', '']);
    L.push(['Traducciones', tr('Google Traductor'), 'Los demás idiomas: traducción automática desde el inglés', '',
      'https://translate.google.com/']);
    return L.filter(e => !e[5] || e[5].indexOf(APP) >= 0);
  }
  const GRUPOS = ['Hecha por', 'Tipografías', 'Sonidos', 'Voces', 'Librerías', 'Ideas y métodos', 'Servicios', 'Traducciones'];

  // ---------- diseño: lo toma de la página que lo abre
  function color(el, prop) {
    for (; el; el = el.parentElement) {
      const c = getComputedStyle(el)[prop];
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return '';
  }
  function diseno() {
    const raiz = getComputedStyle(document.documentElement), cuerpo = getComputedStyle(document.body);
    const v = n => raiz.getPropertyValue(n).trim();
    const h = document.querySelector('h1') || document.querySelector('h2');
    return {
      fondo: color(document.body, 'backgroundColor') || color(document.documentElement, 'backgroundColor') || '#fff',
      tinta: cuerpo.color || '#222',
      letra: cuerpo.fontFamily,
      titulo: h ? getComputedStyle(h).fontFamily : cuerpo.fontFamily,
      acento: v('--almagra') || v('--cinta') || v('--madera') || cuerpo.color
    };
  }

  const CSS = `
.creditos{position:fixed;inset:0;z-index:2147482000;overflow:auto;-webkit-overflow-scrolling:touch;
  background:var(--cr-fondo);color:var(--cr-tinta);font-family:var(--cr-letra);line-height:1.45;
  animation:creditos-entra .25s ease}
@keyframes creditos-entra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.creditos{animation:none}}
.creditos-caja{max-width:760px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 20px max(40px,env(safe-area-inset-bottom))}
.creditos-cab{position:sticky;top:0;display:flex;align-items:center;gap:12px;padding:12px 0;margin-bottom:6px;
  background:var(--cr-fondo);border-bottom:2px solid var(--cr-acento);z-index:1}
.creditos-cab h2{flex:1;margin:0;font:400 clamp(1.6rem,6vw,2.3rem)/1.1 var(--cr-titulo);color:inherit}
.creditos-cerrar{flex:none;min-width:44px;min-height:44px;padding:0 14px;border-radius:999px;cursor:pointer;
  border:2px solid currentColor;background:transparent;color:inherit;font:600 1rem var(--cr-letra)}
.creditos-cerrar:hover,.creditos-cerrar:focus-visible{background:var(--cr-acento);border-color:var(--cr-acento);color:var(--cr-fondo)}
.creditos-intro{margin:12px 0 4px;opacity:.8}
.creditos h3{margin:26px 0 8px;font:400 1.25rem/1.2 var(--cr-titulo);color:var(--cr-acento)}
.creditos ul{list-style:none;margin:0;padding:0}
.creditos li{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:10px 0;
  border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.creditos .cr-nombre{font-weight:700;overflow-wrap:anywhere}
.creditos .cr-nombre a,.creditos .cr-trozos a,.creditos .cr-lic a{color:inherit;text-decoration:underline;
  text-decoration-color:var(--cr-acento);text-underline-offset:3px}
.creditos .cr-lic{grid-column:2;grid-row:1;align-self:start;font-size:.8rem;white-space:nowrap;padding:2px 8px;
  border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:999px}
.creditos .cr-uso{grid-column:1/-1;opacity:.82;font-size:.95rem}
.creditos .cr-trozos{grid-column:1/-1;font-size:.82rem;opacity:.75;overflow-wrap:anywhere}
.creditos .cr-trozos a{display:inline-block;margin-inline-end:10px}
html.creditos-abierto,html.creditos-abierto body{overflow:hidden}`;

  let capa = null, conHistoria = false, foco = null;

  function pintar() {
    const d = diseno();
    if (!document.getElementById('creditos-css')) {
      const s = document.createElement('style');
      s.id = 'creditos-css';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    capa = document.createElement('div');
    capa.className = 'creditos';
    capa.setAttribute('role', 'dialog');
    capa.setAttribute('aria-modal', 'true');
    capa.setAttribute('aria-labelledby', 'creditos-titulo');
    capa.style.cssText = `--cr-fondo:${d.fondo};--cr-tinta:${d.tinta};--cr-letra:${d.letra};--cr-titulo:${d.titulo};--cr-acento:${d.acento}`;
    const caja = document.createElement('div');
    caja.className = 'creditos-caja';
    const cab = document.createElement('div');
    cab.className = 'creditos-cab';
    const h2 = document.createElement('h2');
    h2.id = 'creditos-titulo';
    h2.textContent = tr('Créditos');
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'creditos-cerrar';
    cerrar.textContent = '✕ ' + tr('Cerrar');
    cerrar.addEventListener('click', () => cerrarCreditos(true));
    cab.append(h2, cerrar);
    const intro = document.createElement('p');
    intro.className = 'creditos-intro';
    intro.textContent = tr('Todo lo que usa esta app, con su licencia. Gracias a quienes lo han hecho posible.');
    caja.append(cab, intro);
    const L = lista();
    GRUPOS.forEach(g => {
      const items = L.filter(e => e[0] === g);
      if (!items.length) return;
      const h3 = document.createElement('h3');
      h3.textContent = tr(g);
      const ul = document.createElement('ul');
      items.forEach(([, nombre, uso, lic, url, , trozos]) => {
        const li = document.createElement('li');
        const n = document.createElement('div');
        n.className = 'cr-nombre';
        // El nombre con su propia dirección (latino dentro de una app en árabe), sin mover el renglón
        const b = document.createElement(url ? 'a' : 'bdi');
        b.dir = 'auto';
        b.textContent = nombre;
        if (url) { b.href = url; b.target = '_blank'; b.rel = 'noopener'; }
        n.appendChild(b);
        li.appendChild(n);
        if (lic) {
          const l = document.createElement('span');
          l.className = 'cr-lic';
          const [txt, enlace] = LIC[lic] || [lic, ''];
          if (enlace) { const a = document.createElement('a'); a.href = enlace; a.target = '_blank'; a.rel = 'noopener'; a.textContent = txt; l.appendChild(a); }
          else l.textContent = txt;
          li.appendChild(l);
        }
        const u = document.createElement('div');
        u.className = 'cr-uso';
        u.textContent = tr(uso);
        li.appendChild(u);
        if (trozos) {
          const t = document.createElement('div');
          t.className = 'cr-trozos';
          trozos.forEach(([titulo, enlace]) => {
            const a = document.createElement('a');
            a.href = enlace; a.target = '_blank'; a.rel = 'noopener'; a.textContent = titulo.trim();
            t.appendChild(a);
          });
          li.appendChild(t);
        }
        ul.appendChild(li);
      });
      caja.append(h3, ul);
    });
    capa.appendChild(caja);
    capa.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrarCreditos(true); }
      if (e.key === 'Tab') {   // el foco no sale del panel
        const f = capa.querySelectorAll('a[href],button');
        if (!f.length) return;
        const pri = f[0], ult = f[f.length - 1];
        if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
        else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
      }
    });
    document.body.appendChild(capa);
    document.documentElement.classList.add('creditos-abierto');
    cerrar.focus({ preventScroll: true });
  }

  // Los textos de este idioma (creditos-i18n/<idioma>.js), antes de pintar
  let textos = null;
  function cargarTextos() {
    if (textos) return textos;
    textos = new Promise(ok => {
      if (LANG === 'es' || !window.I18N) return ok();
      const s = document.createElement('script');
      s.charset = 'utf-8';
      s.src = BASE + 'creditos-i18n/' + LANG + '.js';
      s.onload = s.onerror = () => ok();
      document.head.appendChild(s);
    });
    return textos;
  }

  function abrir(historia) {
    if (capa) return;
    foco = document.activeElement;
    conHistoria = !!historia;
    capa = 'cargando';
    cargarTextos().then(pintar);
  }
  function cerrarCreditos(boton) {
    if (!capa || capa === 'cargando') return;
    capa.remove();
    capa = null;
    document.documentElement.classList.remove('creditos-abierto');
    if (location.hash === '#creditos') {
      if (boton && conHistoria) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
    }
    if (foco && foco.focus) try { foco.focus({ preventScroll: true }); } catch (e) {}
  }

  // #creditos en la dirección abre el panel; al volver atrás se cierra
  addEventListener('hashchange', () => {
    if (location.hash === '#creditos') abrir(true);
    else if (capa) cerrarCreditos(false);
  });

  window.Creditos = { abrir: historia => abrir(historia), cerrar: () => cerrarCreditos(true), lista };
})();
