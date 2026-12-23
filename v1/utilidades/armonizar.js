/*
 * armonizar.js — Nivel 2 «utilidades»: para qué tonos sirve una melodía y qué acordes le van. Solo cálculo, sin dibujo ni sonido.
 *
 * notas: [{t, d, m}] (segundo, duración y MIDI, como las da Melodia.analizar)
 * Armonizar.tonos(notas) -> [{pc, menor, cabe, faltan, p}…]  los 24 tonos, del más probable al menos
 *   cabe    todas las notas de la melodía están en su escala (menor: natural o con la séptima subida)
 *   faltan  cuántas notas distintas quedan fuera
 * Armonizar.acordes(notas, tono, estilo, compas) -> [{t, pc, q}…]  un acorde desde cada segundo t
 *   estilo  'sencillo' (los tres principales) | 'color' (menores, relativos y dominantes de paso)
 *   compas  opcional, {uno, compas, pulso} en segundos: los acordes prefieren cambiar al empezar un compás
 * Armonizar.opciones(tono) -> [{pc, q}…]  acordes entre los que elegir en ese tono
 *
 * Los acordes se eligen todos a la vez (programación dinámica): cuenta que contengan las notas largas, que no cambien
 * a cada rato, que cambien al empezar una frase y que unos lleven a otros (dominante a su tónica…).
 */
window.Armonizar = (function () {
  'use strict';
  const mod = n => ((n % 12) + 12) % 12;
  const MAYOR = [0, 2, 4, 5, 7, 9, 11], MENOR = [0, 2, 3, 5, 7, 8, 10, 11];
  // peso de cada grado en un tono (Krumhansl y Kessler, 1982)
  const K_MAYOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const K_MENOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const INT = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };

  // [grado, calidad, gusto, resuelve en (grado) o nada]
  const MAY = {
    sencillo: [[0, '', 0.5], [5, '', 0.2], [7, '7', 0.2, 0]],
    color: [[0, '', 0.3], [2, 'm7', 0.25, 7], [4, 'm', 0.1, 9], [5, '', 0.15], [7, '7', 0.2, 0], [9, 'm', 0.35], [4, '7', -0.35, 9], [9, '7', -0.35, 2], [0, '7', -0.35, 5]]
  };
  const MEN = {
    sencillo: [[0, 'm', 0.5], [5, 'm', 0.2], [7, '7', 0.2, 0]],
    color: [[0, 'm', 0.3], [3, '', 0.25], [5, 'm', 0.1], [8, '', 0.3], [10, '', 0.2, 3], [7, '7', 0.2, 0], [0, '7', -0.35, 5]]
  };

  function tonos(notas) {
    const h = new Array(12).fill(0);
    let total = 0;
    notas.forEach(n => { const d = Math.min(1.5, n.d); h[mod(n.m)] += d; total += d; });
    if (!total) return [];
    // una nota suelta y muy corta no decide el tono
    const usa = h.map((v, pc) => v > total * 0.04 || notas.some(n => mod(n.m) === pc && n.d >= 0.15));
    const media = total / 12, r = [];
    for (let pc = 0; pc < 12; pc++) [false, true].forEach(menor => {
      const K = menor ? K_MENOR : K_MAYOR, E = menor ? MENOR : MAYOR, mk = K.reduce((a, b) => a + b) / 12;
      let xy = 0, xx = 0, yy = 0, faltan = 0;
      for (let g = 0; g < 12; g++) {
        const a = h[mod(pc + g)] - media, b = K[g] - mk;
        xy += a * b; xx += a * a; yy += b * b;
        if (usa[mod(pc + g)] && !E.includes(g)) faltan++;
      }
      let p = xx ? xy / Math.sqrt(xx * yy) : 0;
      const fin = mod(notas[notas.length - 1].m - pc);
      p += fin === 0 ? 0.15 : 0;                          // se suele acabar en casa
      r.push({ pc, menor, cabe: !faltan, faltan, p: p - faltan * 0.35 + (menor ? 0 : 0.04) });
    });
    return r.sort((a, b) => b.p - a.p);
  }

  function lista(tono, estilo) {
    return (tono.menor ? MEN : MAY)[estilo].map(a => ({ pc: mod(tono.pc + a[0]), q: a[1], gusto: a[2], va: a[3] == null ? -1 : mod(tono.pc + a[3]), g: a[0] }));
  }
  function opciones(tono) {
    const v = [];
    ['sencillo', 'color'].forEach(e => lista(tono, e).forEach(a => { if (!v.some(b => b.pc === a.pc && b.q === a.q)) v.push({ pc: a.pc, q: a.q }); }));
    return v;
  }

  // lo que cuesta cambiar de acorde en ese momento del compás
  function enCompas(t, c) {
    if (!c) return 0;
    const cerca = largo => { const x = (t - c.uno) / largo; return Math.abs(x - Math.round(x)) * largo < 0.02; };
    return cerca(c.compas) ? -0.45 : cerca(c.pulso) ? 0.5 : 1.8;
  }

  function recorrer(notas, tono, estilo, evitar, compas) {
    const A = lista(tono, estilo), filas = [];
    notas.forEach((n, i) => {
      const ant = notas[i - 1], hueco = ant ? n.t - (ant.t + ant.d) : 9, frase = hueco > 0.35;
      const peso = 1.25 * Math.min(1.2, n.d) * (frase ? 1.2 : 1);
      const antes = filas[i - 1];
      filas.push(A.map((a, k) => {
        const dentro = INT[a.q].indexOf(mod(n.m - a.pc));
        let v = dentro < 0 ? -2.2 * peso : (dentro === 3 ? 0.3 : 1) * peso;
        v += a.gusto * peso * 0.6;
        if (evitar && i && i < notas.length - 1 && evitar[i].pc === a.pc && evitar[i].q === a.q) v -= 0.5 * peso;
        if (!antes) return { v: v + (a.g === 0 && a.q !== '7' ? 0.6 : 0), de: -1, desde: n.t };
        let mejor = null;
        antes.forEach((b, j) => {
          let w = b.v;
          if (j !== k) {
            const dura = n.t - b.desde;
            w -= 0.6 + (dura < 0.7 ? 1.6 : 0) + (n.d < 0.22 ? 0.6 : 0) - (frase && !compas ? 0.35 : 0) + enCompas(n.t, compas);
            if (A[j].va === a.pc) w += 0.45; else if (A[j].gusto < 0) w -= 1.5;      // la dominante de paso tiene que resolver
          }
          if (!mejor || w > mejor.v) mejor = { v: w, de: j, desde: j === k ? b.desde : n.t };
        });
        mejor.v += v;
        return mejor;
      }));
    });
    const u = filas[filas.length - 1];
    let k = 0, max = -Infinity;
    u.forEach((x, i) => { const v = x.v + (A[i].g === 0 && A[i].q !== '7' ? 1.6 : A[i].gusto < 0 ? -2 : 0); if (v > max) { max = v; k = i; } });
    const r = [];
    for (let i = filas.length - 1; i >= 0; i--) { r[i] = A[k]; k = filas[i][k].de; }
    return r;
  }

  function acordes(notas, tono, estilo, compas) {
    if (!notas.length) return [];
    const base = recorrer(notas, tono, 'sencillo', null, compas), r = estilo === 'color' ? recorrer(notas, tono, 'color', base, compas) : base, s = [];
    r.forEach((a, i) => { const u = s[s.length - 1]; if (!u || u.pc !== a.pc || u.q !== a.q) s.push({ t: notas[i].t, pc: a.pc, q: a.q }); });
    return s;
  }
  return { tonos, acordes, opciones };
})();
