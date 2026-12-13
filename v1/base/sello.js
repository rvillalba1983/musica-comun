/*
 * sello.js — Sello de cera «Creada por Lito» al arrancar (nivel 1: todas las apps).
 *
 * Se carga en <head>, justo después de i18n.js:
 *   <script src="/musica-comun/v1/base/sello.js"></script>
 *
 * - Sale una vez por visita (sessionStorage), cae como un sello sobre lacre y se va solo en ~2 s.
 * - No estorba: no recoge toques (pointer-events: none) y cualquier toque o tecla lo quita al momento.
 * - Con «reducir movimiento» del sistema aparece y se va sin animación.
 * - ?sello=1 lo fuerza (para probar); ?sello=0 lo salta.
 * - El anillo del sello dice «CREADA POR LITO» (es la marca, como un contraste); debajo,
 *   en los demás idiomas, la frase traducida.
 */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search).get('sello');
  const CLAVE = 'musica-sello-visto';
  if (q === '0') return;
  try {
    if (q !== '1' && sessionStorage.getItem(CLAVE)) return;
    sessionStorage.setItem(CLAVE, '1');
  } catch (e) { /* sin sessionStorage: se muestra siempre */ }

  const NOMBRE = 'Lito';
  // «Creada por Lito» en los 62 idiomas de i18n.js ({n} = el nombre)
  const FRASE = {
    en: 'Created by {n}', zh: '由{n}创作', 'zh-TW': '由{n}創作', hi: '{n} द्वारा निर्मित',
    ar: 'من إبداع {n}', fr: 'Créée par {n}', bn: '{n} দ্বারা নির্মিত', pt: 'Criada por {n}',
    ru: 'Создано: {n}', ur: '{n} کی تخلیق', id: 'Dibuat oleh {n}', de: 'Erstellt von {n}',
    ja: '制作：{n}', mr: '{n} यांनी बनवले', te: '{n} రూపొందించారు', tr: '{n} tarafından yapıldı',
    ta: '{n} உருவாக்கியது', vi: 'Tạo bởi {n}', ko: '{n} 제작', tl: 'Ginawa ni {n}',
    fa: 'ساختهٔ {n}', ha: '{n} ne ya ƙirƙira', sw: 'Imetengenezwa na {n}', jv: 'Digawe dening {n}',
    it: 'Creata da {n}', pa: '{n} ਵੱਲੋਂ ਬਣਾਈ', gu: '{n} દ્વારા બનાવેલ', th: 'สร้างโดย {n}',
    kn: '{n} ರಚಿಸಿದ್ದು', bho: '{n} के बनावल', am: 'በ{n} የተሰራ', yo: 'Láti ọwọ́ {n}',
    ms: 'Dicipta oleh {n}', ps: 'د {n} جوړونه', my: '{n} ဖန်တီးသည်', or: '{n} ଦ୍ୱାରା ନିର୍ମିତ',
    pl: 'Stworzone przez {n}', ml: '{n} നിർമ്മിച്ചത്', mai: '{n} द्वारा निर्मित',
    uz: '{n} tomonidan yaratilgan', sd: '{n} جي ٺاهيل', uk: 'Створено: {n}', su: 'Dijieun ku {n}',
    ig: '{n} mere ya', ne: '{n} द्वारा निर्मित', az: '{n} tərəfindən yaradılıb', zu: 'Kwenziwe ngu-{n}',
    ceb: 'Gihimo ni {n}', nl: 'Gemaakt door {n}', ca: 'Creada per {n}', eu: '{n}k sortua',
    gl: 'Creada por {n}', sv: 'Skapad av {n}', fi: 'Tekijä: {n}', da: 'Skabt af {n}',
    no: 'Laget av {n}', el: 'Δημιουργία: {n}', cs: 'Vytvořil {n}', hu: 'Készítette: {n}',
    ro: 'Creată de {n}', he: 'נוצר על ידי {n}'
  };
  const lang = (window.I18N && I18N.lang) || document.documentElement.lang || 'es';
  const frase = FRASE[lang] ? FRASE[lang].replace('{n}', NOMBRE) : '';
  const quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Borde del lacre: un círculo irregular (siempre el mismo) con dos goterones
  function borde() {
    const n = 72, pts = [];
    let s = 7;
    const azar = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let r = 92 + Math.sin(a * 5 + 1) * 2.2 + Math.sin(a * 11) * 1.4 + (azar() - 0.5) * 2.6;
      r += 9 * Math.exp(-Math.pow((a - 0.75) / 0.13, 2));   // goterón abajo a la derecha
      r += 6 * Math.exp(-Math.pow((a - 3.75) / 0.11, 2));   // otro arriba a la izquierda
      r += 4 * Math.exp(-Math.pow((a - 2.2) / 0.09, 2));
      pts.push([100 + r * Math.cos(a), 100 + r * Math.sin(a)]);
    }
    // Curva suave (Catmull-Rom → Bézier)
    let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + c1.map(v => v.toFixed(1)).join(' ') + ' ' + c2.map(v => v.toFixed(1)).join(' ') +
        ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + 'Z';
  }

  const SVG = `
<svg viewBox="-6 -6 212 212" width="100%" height="100%" aria-hidden="true">
  <defs>
    <radialGradient id="sl-cera" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="#C8323A"/>
      <stop offset=".45" stop-color="#9A1622"/>
      <stop offset="1" stop-color="#5C0A12"/>
    </radialGradient>
    <radialGradient id="sl-hueco" cx="60%" cy="66%" r="70%">
      <stop offset="0" stop-color="#8E1622"/>
      <stop offset="1" stop-color="#650A13"/>
    </radialGradient>
    <filter id="sl-textura" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="ruido"/>
      <feColorMatrix in="ruido" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .16 0" result="grano"/>
      <feComposite in="grano" in2="SourceGraphic" operator="in" result="g2"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g2"/></feMerge>
    </filter>
    <filter id="sl-relieve" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation=".7" result="b"/>
      <feOffset in="b" dx="-1" dy="-1" result="luz"/>
      <feOffset in="b" dx="1.3" dy="1.5" result="sombra"/>
      <feFlood flood-color="#FFB4A8" flood-opacity=".85"/><feComposite in2="luz" operator="in" result="L"/>
      <feFlood flood-color="#2A0306" flood-opacity=".75"/><feComposite in2="sombra" operator="in" result="S"/>
      <feMerge><feMergeNode in="S"/><feMergeNode in="L"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <path id="sl-anillo" d="M100 100m-58 0a58 58 0 1 1 116 0a58 58 0 1 1-116 0"/>
  </defs>
  <path d="${borde()}" fill="url(#sl-cera)" filter="url(#sl-textura)"/>
  <ellipse cx="72" cy="58" rx="34" ry="16" fill="#fff" opacity=".10" transform="rotate(-30 72 58)"/>
  <g filter="url(#sl-relieve)">
    <circle cx="100" cy="100" r="74" fill="url(#sl-hueco)"/>
    <circle cx="100" cy="100" r="70" fill="none" stroke="#B42C38" stroke-width="1.6"/>
    <circle cx="100" cy="100" r="46" fill="none" stroke="#B42C38" stroke-width="1.4"/>
    <text font-family="'Cormorant Garamond','Young Serif',Georgia,'Times New Roman',serif" font-size="15.5"
      font-weight="700" letter-spacing="2.2" fill="#C23440">
      <textPath href="#sl-anillo" startOffset="25%" text-anchor="middle">✦ CREADA POR LITO ✦</textPath>
    </text>
    <text font-family="Georgia,'Times New Roman',serif" font-size="12" fill="#C23440">
      <textPath href="#sl-anillo" startOffset="75%" text-anchor="middle">❦</textPath>
    </text>
    <text x="100" y="121" text-anchor="middle" font-family="Georgia,'Times New Roman',serif"
      font-style="italic" font-weight="700" font-size="62" fill="#C23440">L</text>
    <path d="M70 128q30 10 60 0" fill="none" stroke="#C23440" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;

  const css = `
.sello-lito{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:14px;pointer-events:none;background:radial-gradient(circle at 50% 46%,
  rgba(20,8,6,.42),rgba(20,8,6,.18) 60%,rgba(20,8,6,0) 85%);animation:sello-fondo 2.3s ease forwards}
.sello-lito .sello-cera{width:min(46vmin,220px);aspect-ratio:1;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45));
  animation:sello-cae 2.3s cubic-bezier(.2,.9,.3,1.15) forwards;transform-origin:50% 50%}
.sello-lito .sello-frase{font:600 italic clamp(15px,3.6vmin,20px)/1.2 Georgia,'Times New Roman',serif;color:#FFF4E6;
  text-shadow:0 1px 3px rgba(0,0,0,.7);letter-spacing:.02em;animation:sello-frase 2.3s ease forwards}
.sello-lito.fuera{opacity:0!important;transition:opacity .25s ease}
@keyframes sello-fondo{0%{opacity:0}12%{opacity:1}75%{opacity:1}100%{opacity:0}}
@keyframes sello-cae{0%{transform:scale(1.7) rotate(-14deg);opacity:0}
  22%{transform:scale(.94) rotate(-7deg);opacity:1}30%{transform:scale(1.02) rotate(-8deg)}
  38%,72%{transform:scale(1) rotate(-8deg);opacity:1}100%{transform:scale(.96) rotate(-8deg);opacity:0}}
@keyframes sello-frase{0%,25%{opacity:0;transform:translateY(6px)}40%,72%{opacity:1;transform:none}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.sello-lito,.sello-lito .sello-cera,.sello-lito .sello-frase{animation:none}
  .sello-lito .sello-cera{transform:rotate(-8deg)}}`;

  const estilo = document.createElement('style');
  estilo.textContent = css;
  const capa = document.createElement('div');
  capa.className = 'sello-lito';
  capa.setAttribute('role', 'img');
  capa.setAttribute('aria-label', frase || 'Creada por ' + NOMBRE);
  capa.innerHTML = '<div class="sello-cera">' + SVG + '</div>' +
    (frase ? '<div class="sello-frase" dir="auto"></div>' : '');
  if (frase) capa.lastChild.textContent = frase;

  // Se pone cuando ya hay página que pintar (si no, la animación correría con la pantalla en blanco)
  function poner() {
    requestAnimationFrame(() => {
      document.head.appendChild(estilo);
      document.body.appendChild(capa);
      ['pointerdown', 'keydown', 'wheel'].forEach(t => addEventListener(t, toque, true));
      setTimeout(() => quitar(false), quieto ? 1600 : 2350);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner, { once: true });
  else poner();

  let ido = false;
  function quitar(rapido) {
    if (ido) return;
    ido = true;
    ['pointerdown', 'keydown', 'wheel'].forEach(t => removeEventListener(t, toque, true));
    const fin = () => { capa.remove(); estilo.remove(); };
    if (rapido) { capa.classList.add('fuera'); setTimeout(fin, 260); } else fin();
  }
  function toque() { quitar(true); }
})();
