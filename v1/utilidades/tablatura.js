/*
 * tablatura.js — Nivel 2 «utilidades»: dónde tocar una melodía en el mástil (acordes.js y Guitarra son para acordes).
 *
 * Tablatura.digitar(midis, {afinacion, cejilla, zona, trastes}) -> [{c, f}…] | null si alguna nota no cabe
 *   c: cuerda, 0 = la 1.ª (la más aguda); f: traste contando desde la cejilla
 *   afinacion: MIDI de las cuerdas al aire, de la 1.ª a la última (de serie, guitarra estándar)
 *   zona: 'abajo' (primeros trastes y cuerdas al aire) | 'medio' (hacia el traste 5) | 'pocas' (cambiar poco de cuerda)
 * Tablatura.octava(midis, {afinacion, cejilla, trastes}) -> octavas que hay que subir o bajar para que quepa (null: no cabe)
 * Tablatura.texto(notas, digitos, {acordes, ancho, nombres}) -> la tablatura escrita con letras, para copiar o guardar
 *   notas [{t, d}] en segundos (el hueco entre trastes sigue el tiempo); acordes [{t, nombre}]; ancho: columnas por renglón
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

  function texto(notas, dig, o) {
    o = o || {};
    const ancho = o.ancho || 60, nombres = o.nombres || ['e', 'B', 'G', 'D', 'A', 'E'], margen = Math.max(...nombres.map(n => n.length)) + 1;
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
  return { digitar, octava, texto, GUITARRA };
})();
