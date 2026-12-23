/*
 * midi-archivo.js — Nivel 2 «utilidades»: hace un archivo MIDI (.mid) que abren MuseScore, TuxGuitar, GarageBand…
 * (base/midi.js es otra cosa: manda y recibe MIDI en directo).
 *
 * MidiArchivo.crear({nombre, bpm, compas: [4, 4], pistas: [{nombre, programa, notas: [{t, d, m, v}]}]}) -> Blob
 *   t y d en segundos, m nota MIDI entera, v volumen 1-127 (90 de serie); programa 0-127 (24 = guitarra de nailon)
 *   bpm (120 de serie) solo cambia cómo se reparte en compases: el tiempo real de las notas es el mismo.
 */
window.MidiArchivo = (function () {
  'use strict';
  const PPQ = 480;
  const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  function vlq(n) { const r = [n & 127]; while ((n >>= 7)) r.unshift(n & 127 | 128); return r; }
  const texto = (tipo, s) => { const b = [...new TextEncoder().encode(s || '')]; return [0, 255, tipo, ...vlq(b.length), ...b]; };
  const pista = b => { const x = [...b, 0, 255, 47, 0]; return [77, 84, 114, 107, ...u32(x.length), ...x]; };

  function crear(o) {
    const bpm = o.bpm || 120, us = Math.round(6e7 / bpm), tic = s => Math.max(0, Math.round(s * bpm / 60 * PPQ));
    const out = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, 0, o.pistas.length + 1, PPQ >> 8, PPQ & 255,
      ...pista([...texto(3, o.nombre), 0, 255, 81, 3, us >> 16 & 255, us >> 8 & 255, us & 255,
        ...(o.compas ? [0, 255, 88, 4, o.compas[0], Math.log2(o.compas[1]), o.compas[1] === 8 ? 36 : 24, 8] : [])])];
    o.pistas.forEach((p, i) => {
      const canal = i < 9 ? i : i + 1, ev = [];          // el 10 es el de la batería
      p.notas.forEach(n => {
        const a = tic(n.t);
        ev.push([a, 1, 144 | canal, n.m, n.v || 90], [Math.max(a + 1, tic(n.t + n.d)), 0, 128 | canal, n.m, 0]);
      });
      ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);     // a la vez, primero se sueltan
      const b = [...texto(3, p.nombre), 0, 192 | canal, p.programa || 0];
      let antes = 0;
      ev.forEach(e => { b.push(...vlq(e[0] - antes), e[2], e[3], e[4]); antes = e[0]; });
      out.push(...pista(b));
    });
    return new Blob([new Uint8Array(out)], { type: 'audio/midi' });
  }
  return { crear };
})();
