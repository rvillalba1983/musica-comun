/*
 * iconos.js — Los emojis de los botones, dibujados a trazo y del color del texto (nivel 1). Lo carga sello.js.
 *
 * No toca los textos (los emojis forman parte de las claves de traducción): añade a cada fuente de la app una fuente
 * que solo tiene esos dibujos (fuentes/iconos/iconos.woff2, hecha con herramientas/iconos-trazo.py). El navegador coge
 * de ahí el emoji y de la fuente de siempre lo demás; si no puede, se ve el emoji de antes.
 * Para que salga el dibujo, escribir el emoji sin el selector U+FE0F detrás («🎚», no «🎚️»).
 * Los de celebrar (🎉 🔥 🏅) se quedan en color a propósito.
 */
(function () {
  'use strict';
  const yo = document.currentScript;
  if (!yo || !window.FontFace || !document.fonts || !document.fonts.add) return;
  const URL_FUENTE = new URL('../fuentes/iconos/iconos.woff2', yo.src).href;
  const RANGO = 'U+23ED, U+23EE, U+23F1, U+23F8, U+23F9, U+23FA, U+26A1, U+2702, U+270B, U+270E, U+2726, U+2B06, U+2B07, '
    + 'U+1F399, U+1F39A, U+1F39B, U+1F3A4, U+1F3A5, U+1F3A7, U+1F3AC, U+1F3AD, U+1F3AF, U+1F3B5, U+1F3B8, U+1F3BC, U+1F442, '
    + 'U+1F4BE, U+1F4C2, U+1F4C5, U+1F4D3, U+1F4D6, U+1F4DD, U+1F4F3, U+1F507, U+1F50A, U+1F512, U+1F514, U+1F515, U+1F517, '
    + 'U+1F5A8, U+1F5D1, U+1F5E3, U+1F92B, U+1F941, U+1FA87, U+1FA98';
  const hechas = new Set();
  function poner() {
    [...document.fonts].forEach(f => {
      const clave = [f.family.replace(/["']/g, ''), f.weight, f.style, f.stretch].join('|');
      if (hechas.has(clave)) return;
      hechas.add(clave);
      try {
        document.fonts.add(new FontFace(f.family, 'url("' + URL_FUENTE + '") format("woff2")',
          { weight: f.weight, style: f.style, stretch: f.stretch, unicodeRange: RANGO, display: 'block' }));
      } catch (e) { /* se queda el emoji */ }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner, { once: true }); else poner();
  addEventListener('load', poner, { once: true });      // fuentes que hayan llegado después
})();
