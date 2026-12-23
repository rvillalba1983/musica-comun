/*
 * posturas.js — Nivel 2 «utilidades» (necesita nucleo.js): posturas de guitarra de los acordes habituales y su dibujo.
 * Las tablas son las de Aprende (js/guitarra.js), que conserva las suyas porque su mástil es otro.
 *
 * Posturas.de(pc, q)            -> [6ª … 1ª] trastes, -1 = no se toca (abierta si la hay; si no, con cejilla)
 * Posturas.nombre(pc, q)        -> «Lam», «Sol7»… en la notación elegida
 * Posturas.midis(p, cejilla)    -> notas de la postura con la cejilla puesta, de grave a aguda
 * Posturas.dibujo(p)            -> SVG (texto) con la postura; hereda el color de la letra
 */
window.Posturas = (function () {
  'use strict';
  const M = window.Musica, X = -1, AIRE = [40, 45, 50, 55, 59, 64];
  const mod = n => ((n % 12) + 12) % 12;
  const ABIERTAS = {
    '0': [X, 3, 2, 0, 1, 0], '07': [X, 3, 2, 3, 1, 0],
    '2': [X, X, 0, 2, 3, 2], '2m': [X, X, 0, 2, 3, 1], '27': [X, X, 0, 2, 1, 2], '2m7': [X, X, 0, 2, 1, 1],
    '4': [0, 2, 2, 1, 0, 0], '4m': [0, 2, 2, 0, 0, 0], '47': [0, 2, 0, 1, 0, 0], '4m7': [0, 2, 0, 0, 0, 0],
    '7': [3, 2, 0, 0, 0, 3], '77': [3, 2, 0, 0, 0, 1],
    '9': [X, 0, 2, 2, 2, 0], '9m': [X, 0, 2, 2, 1, 0], '97': [X, 0, 2, 0, 2, 0], '9m7': [X, 0, 2, 0, 1, 0],
    '117': [X, 2, 1, 2, 0, 2]
  };
  const FORMA_E = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0] };
  const FORMA_A = { '': [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], 7: [X, 0, 2, 0, 2, 0], m7: [X, 0, 2, 0, 1, 0] };

  function de(pc, q) {
    pc = mod(pc); q = q || '';
    if (ABIERTAS[pc + q]) return ABIERTAS[pc + q].slice();
    const fe = mod(pc - 4) || 12, fa = mod(pc - 9) || 12;
    return (fe <= fa ? FORMA_E[q] : FORMA_A[q]).map(x => (x < 0 ? X : x + Math.min(fe, fa)));
  }
  // con bemoles donde se suelen escribir así (Si♭, Mi♭, La♭; Sol♯m y Do♯m con sostenido)
  function nombre(pc, q) {
    pc = mod(pc);
    return M.notas.clase(pc, /^m/.test(q || '') ? pc === 3 || pc === 10 : pc === 3 || pc === 8 || pc === 10) + (q || '');
  }
  const midis = (p, cejilla) => p.map((t, i) => (t < 0 ? 0 : AIRE[i] + t + (cejilla || 0))).filter(Boolean);

  function dibujo(p) {
    const usados = p.filter(t => t > 0), bajo = Math.max(...p) <= 4 ? 1 : Math.min(...usados);
    const x = i => 14 + i * 10, y = f => 16 + f * 13;
    let s = `<svg viewBox="0 0 74 74" width="74" height="74" aria-hidden="true" stroke="currentColor" fill="currentColor">`;
    for (let i = 0; i < 6; i++) s += `<path d="M${x(i)} 16V68" stroke-width="1" opacity=".6"/>`;
    for (let f = 0; f < 5; f++) s += `<path d="M14 ${y(f)}H64" stroke-width="${f === 0 && bajo === 1 ? 3 : 1}" opacity="${f === 0 && bajo === 1 ? 1 : 0.6}"/>`;
    if (bajo > 1) s += `<text x="0" y="${y(0.5) + 4}" font-size="11" stroke="none">${bajo}</text>`;
    p.forEach((t, i) => {
      s += t > 0 ? `<circle cx="${x(i)}" cy="${y(t - bajo + 0.5)}" r="4.2" stroke="none"/>`
        : t === 0 ? `<circle cx="${x(i)}" cy="8" r="3" fill="none" stroke-width="1.3"/>`
          : `<path d="M${x(i) - 3} 5l6 6m0-6l-6 6" stroke-width="1.3"/>`;
    });
    return s + '</svg>';
  }
  return { de, nombre, midis, dibujo };
})();
