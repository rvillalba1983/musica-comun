/*
 * tablatura.js — Nivel 2 «utilidades»: dónde tocar una melodía en el mástil (acordes.js y Guitarra son para acordes).
 *
 * Tablatura.digitar(midis, {afinacion, cejilla, zona, trastes}) -> [{c, f}…] | null si alguna nota no cabe
 *   c: cuerda, 0 = la 1.ª (la más aguda); f: traste contando desde la cejilla
 *   afinacion: MIDI de las cuerdas al aire, de la 1.ª a la última (de serie, guitarra estándar)
 *   zona: 'abajo' (primeros trastes y cuerdas al aire) | 'medio' (hacia el traste 5) | 'pocas' (cambiar poco de cuerda)
 * Tablatura.octava(midis, {afinacion, cejilla, trastes}) -> octavas que hay que subir o bajar para que quepa (null: no cabe)
 * Tablatura.AFINACIONES -> [[id, nombre, cuerdas al aire de la 1.ª a la 6.ª]…]  (los mismos id que Directo); Tablatura.afinacion(id) -> cuerdas
 * Tablatura.letras(afinacion) -> cómo se llaman las cuerdas en una tablatura escrita: e B G D A E
 * Tablatura.texto(notas, digitos, {acordes, ancho, nombres, compas}) -> la tablatura escrita con letras, para copiar o guardar
 *   notas [{t, d}] en segundos (el hueco entre trastes sigue el tiempo); acordes [{t, nombre}]; ancho: columnas por renglón
 *   compas {uno, compas, unidad} en segundos, con las notas ya cuadradas (cuadrar.js): escribe las barras de compás
 * Se elige el recorrido entero con menos saltos, no nota a nota.
 */
window.Tablatura = (function () {
  'use strict';
  const GUITARRA = [64, 59, 55, 50, 45, 40];
  const AFINACIONES = [['', 'Normal', GUITARRA], ['dropd', 'Drop D', [64, 59, 55, 50, 45, 38]], ['medio', 'Medio tono abajo', [63, 58, 54, 49, 44, 39]],
    ['tono', 'Un tono abajo', [62, 57, 53, 48, 43, 38]], ['dadgad', 'DADGAD', [62, 57, 55, 50, 45, 38]], ['opend', 'Open D', [62, 57, 54, 50, 45, 38]],
    ['openg', 'Open G', [62, 59, 55, 50, 43, 38]], ['opene', 'Open E', [64, 59, 56, 52, 47, 40]]];
  const afinacion = id => (AFINACIONES.find(a => a[0] === (id || '')) || AFINACIONES[0])[2];
  const letras = af => af.map((m, i) => { const l = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][m % 12]; return i ? l : l[0].toLowerCase() + l.slice(1); });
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

  function texto(notas, dig, o) {
    o = o || {};
    const ancho = o.ancho || 60, nombres = o.nombres || ['e', 'B', 'G', 'D', 'A', 'E'], margen = Math.max(...nombres.map(n => n.length)) + 1;
    if (o.compas) return conCompas(notas, dig, o, ancho, nombres, margen);
    const acordes = (o.acordes || []).slice(), out = [];
    let cab = '', filas = null, tope = 0;                // tope: primera columna libre en la línea de acordes
    const abrir = () => { cab = ' '.repeat(margen); tope = 0; filas = nombres.map(n => n.padEnd(margen - 1) + '|-'); };
    const cerrar = () => { if (cab.trim()) out.push(cab.trimEnd()); filas.forEach(f => out.push(f + '|')); out.push(''); };
    abrir();
    notas.forEach((n, i) => {
      const f = String(dig[i].f), sig = notas[i + 1];
      const suyos = []; while (acordes.length && (acordes[0].t <= n.t + 1e-3 || !sig)) suyos.push(acordes.shift().nombre);
      const ac = suyos.length ? suyos[suyos.length - 1] : '';
      const hueco = Math.max(f.length + 1, Math.min(8, Math.round((sig ? sig.t - n.t : n.d) * 6)));
      const falta = ac ? Math.max(0, tope - filas[0].length) : 0;
      if (filas[0].length > margen + 1 && filas[0].length + falta + Math.max(hueco, ac.length) > margen + ancho) { cerrar(); abrir(); }
      else if (falta) filas = filas.map(x => x + '-'.repeat(falta));
      if (ac) { cab = cab.padEnd(filas[0].length) + ac; tope = cab.length + 1; }
      filas = filas.map((x, c) => x + (c === dig[i].c ? f : '').padEnd(hueco, '-'));
    });
    if (notas.length) cerrar();
    return out.join('\n').trimEnd();
  }
  function conCompas(notas, dig, o, ancho, nombres, margen) {
    const c = o.compas, n = Math.round(c.compas / c.unidad), pos = t => Math.round((t - c.uno) / c.unidad), ks = notas.map(x => pos(x.t));
    // un guion por unidad si caben así todos los trastes; si no, dos o tres
    let cada = 1;
    notas.forEach((x, i) => { const largo = String(dig[i].f).length; if (i < ks.length - 1) while ((ks[i + 1] - ks[i]) * cada <= largo) cada++; });
    const de = Math.floor(ks[0] / n), a = Math.floor(ks[ks.length - 1] / n), barras = [];
    for (let b = de; b <= a; b++) {
      let cab = '', filas = nombres.map(() => '-');
      notas.forEach((x, i) => {
        if (Math.floor(ks[i] / n) !== b) return;
        const col = 1 + (ks[i] - b * n) * cada;
        filas = filas.map((f, s) => f.padEnd(col, '-') + (s === dig[i].c ? dig[i].f : ''));
      });
      (o.acordes || []).forEach(x => { const k = pos(x.t); if (Math.floor(k / n) === b) cab = cab.padEnd(Math.max(1 + (k - b * n) * cada, cab ? cab.length + 1 : 0)) + x.nombre; });
      const largo = Math.max(1 + n * cada, cab.length + 1, ...filas.map(f => f.length));
      barras.push({ cab: cab.padEnd(largo), filas: filas.map(f => f.padEnd(largo, '-')) });
    }
    const out = [];
    while (barras.length) {
      let cab = ' '.repeat(margen), filas = nombres.map(x => x.padEnd(margen - 1) + '|');
      do { const b = barras.shift(); cab += b.cab + ' '; filas = filas.map((f, s) => f + b.filas[s] + '|'); }
      while (barras.length && filas[0].length + barras[0].filas[0].length + 1 <= margen + ancho + 2);
      if (cab.trim()) out.push(cab.trimEnd());
      out.push(...filas, '');
    }
    return out.join('\n').trimEnd();
  }
  return { digitar, octava, texto, letras, afinacion, AFINACIONES, GUITARRA };
})();
