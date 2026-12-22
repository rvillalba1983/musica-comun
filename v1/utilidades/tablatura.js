/*
 * tablatura.js — Nivel 2 «utilidades»: dónde tocar una melodía en el mástil (acordes.js y Guitarra son para acordes).
 *
 * Tablatura.digitar(midis, {afinacion, cejilla, zona, trastes}) -> [{c, f}…] | null si alguna nota no cabe
 *   c: cuerda, 0 = la 1.ª (la más aguda); f: traste contando desde la cejilla
 *   afinacion: MIDI de las cuerdas al aire, de la 1.ª a la última (de serie, guitarra estándar)
 *   zona: 'abajo' (primeros trastes y cuerdas al aire) | 'medio' (hacia el traste 5) | 'pocas' (cambiar poco de cuerda)
 * Tablatura.octava(midis, {afinacion, cejilla, trastes}) -> octavas que hay que subir o bajar para que quepa (null: no cabe)
 * Se elige el recorrido entero con menos saltos, no nota a nota.
 */
window.Tablatura = (function () {
  'use strict';
  const GUITARRA = [64, 59, 55, 50, 45, 40];
  const LUGAR = {
    abajo: f => f * 0.35,
    medio: f => (f ? Math.max(0, Math.abs(f - 6) - 1) * 1.2 : 4),
    pocas: f => f * 0.05
  };

  function sitios(m, o) {
    const cej = o.cejilla || 0, max = (o.trastes || 15) - cej;
    return (o.afinacion || GUITARRA).map((a, c) => ({ c, f: m - a - cej })).filter(p => p.f >= 0 && p.f <= max);
  }

  function digitar(midis, o) {
    o = o || {};
    const lugar = LUGAR[o.zona] || LUGAR.abajo, cambio = o.zona === 'pocas' ? 6 : 0.5, pasos = [];
    for (const m of midis) {
      const antes = pasos[pasos.length - 1];
      const aqui = sitios(m, o).map(p => {
        let k = 0, de = -1;
        if (antes) {
          k = Infinity;
          antes.forEach((q, j) => {
            const v = q.k + Math.abs(p.c - q.c) * cambio + (p.f && q.f ? Math.abs(p.f - q.f) * 0.4 : 0);
            if (v < k) { k = v; de = j; }
          });
        }
        return { c: p.c, f: p.f, k: k + lugar(p.f), de };
      });
      if (!aqui.length) return null;
      pasos.push(aqui);
    }
    if (!pasos.length) return [];
    let j = 0;
    const fin = pasos[pasos.length - 1];
    fin.forEach((p, i) => { if (p.k < fin[j].k) j = i; });
    const r = [];
    for (let i = pasos.length - 1; i >= 0; i--) { const p = pasos[i][j]; r[i] = { c: p.c, f: p.f }; j = p.de; }
    return r;
  }

  function octava(midis, o) {
    o = o || {};
    for (const n of [0, 1, -1, 2, -2, 3, -3]) if (midis.every(m => sitios(m + 12 * n, o).length)) return n;
    return null;
  }
  return { digitar, octava, GUITARRA };
})();
