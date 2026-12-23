/*
 * quintas.js — Nivel 2 «utilidades» (necesita nucleo.js): el círculo de quintas para marcar tonos (fuera, mayores;
 * dentro, su relativo menor). El color lo pone la app con las clases.
 *
 * Quintas.pintar(caja, {clase(pc, menor) -> '' | 'cabe' | 'elegido'…, nombre(pc, menor), alPulsar(pc, menor), etiqueta})
 *   Cada tono es un <g class="qt …" data-pc data-menor role="button">. Las clases van tal cual.
 */
window.Quintas = (function () {
  'use strict';
  const C = 160, R = [154, 104, 58];
  const punto = (r, a) => (C + r * Math.sin(a)).toFixed(1) + ' ' + (C - r * Math.cos(a)).toFixed(1);
  function sector(r1, r2, i) {
    const a = (i - 0.5) * Math.PI / 6, b = (i + 0.5) * Math.PI / 6;
    return `M${punto(r1, a)}A${r1} ${r1} 0 0 1 ${punto(r1, b)}L${punto(r2, b)}A${r2} ${r2} 0 0 0 ${punto(r2, a)}Z`;
  }
  function pintar(caja, o) {
    let s = `<svg viewBox="0 0 320 320" role="group" translate="no">`;
    for (let i = 0; i < 12; i++) [false, true].forEach(menor => {
      const pc = (i * 7 + (menor ? 9 : 0)) % 12, k = menor ? 1 : 0, cl = o.clase(pc, menor) || '';
      const [x, y] = punto((R[k] + R[k + 1]) / 2, i * Math.PI / 6).split(' ');
      s += `<g class="qt ${menor ? 'menor' : 'mayor'} ${cl}" data-pc="${pc}" data-menor="${menor ? 1 : ''}" role="button" tabindex="0" aria-pressed="${/elegido/.test(cl)}">`
        + `<path d="${sector(R[k], R[k + 1], i)}"/><text x="${x}" y="${+y + 5}" text-anchor="middle">${o.nombre(pc, menor)}</text></g>`;
    });
    caja.innerHTML = s + '</svg>';
    const svg = caja.firstChild;
    if (o.etiqueta) svg.setAttribute('aria-label', o.etiqueta);
    const pulsa = e => { const g = e.target.closest('.qt'); if (g && o.alPulsar) o.alPulsar(+g.dataset.pc, !!g.dataset.menor); };
    svg.addEventListener('click', pulsa);
    svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pulsa(e); } });
  }
  return { pintar };
})();
