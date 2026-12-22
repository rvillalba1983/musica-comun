/*
 * melodia.js — Nivel 2 «utilidades» (necesita tono.js): saca las notas de una voz sola o de una guitarra nota a nota.
 * Todo en el aparato, sin librerías. No sirve para canciones mezcladas ni para varias notas a la vez.
 *
 * Melodia.analizar(pcm, sr, {progreso(0…1)}) -> Promise<{notas, desvio, linea, paso, inicio, seg}>
 *   notas    [{t, d, m}]   segundo en que empieza, duración y nota MIDI
 *   desvio   semitonos (−0,5…0,5) que la voz va por encima del La 440: sumándolo, un instrumento suena afinado con ella
 *   linea    [midi | 0…]   la voz tal cual, una medida cada `paso` segundos desde `inicio` (0 = no hay nota)
 *
 * 1. El detector del afinador (tono.js) mide el tono cada 10 ms. 2. Se busca el reparto en notas que menos se separa de lo
 * medido, pagando un precio por cada nota nueva (así un vibrato no se parte). 3. Se quitan resbalones y se corrigen las
 * notas que caen fuera de la escala de la propia melodía. Dos notas iguales muy ligadas salen como una sola.
 */
window.Melodia = (function () {
  'use strict';
  const N = 512, SALTO = 0.01;            // ventana (~46 ms a 11 kHz) y paso
  const GRAVE = 36, NOTAS = 73;           // de Do2 a Do8
  const NUEVA = 5;                        // precio de empezar una nota: más alto, menos notas y más largas
  const MAYOR = [0, 2, 4, 5, 7, 9, 11], MENOR = [0, 2, 3, 5, 7, 8, 10];
  const respiro = () => new Promise(r => setTimeout(r, 0));

  // filtro de 2.º orden (Butterworth): quita ruidos graves y viento por debajo, y soplido por encima
  function filtrar(x, s, frec, alto) {
    const w = Math.tan(Math.PI * frec / s), d = 1 + Math.SQRT2 * w + w * w, b = (alto ? 1 : w * w) / d;
    const a1 = 2 * (w * w - 1) / d, a2 = (1 - Math.SQRT2 * w + w * w) / d, m = alto ? -2 : 2;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b * (v + m * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  }

  async function medir(pcm, sr, progreso) {
    const k = Math.max(1, Math.round(sr / 11025)), s = sr / k, n = Math.floor(pcm.length / k), x = new Float32Array(n);
    for (let i = 0; i < n; i++) { let a = 0; for (let j = 0; j < k; j++) a += pcm[i * k + j]; x[i] = a / k; }
    filtrar(x, s, 70, true); filtrar(x, s, 1500, false);
    // el volumen se ajusta a los trozos en los que se canta, no al pico: un golpe al tocar el móvil lo dejaría todo bajo
    const v = [];
    for (let i = 0; i + N <= n; i += N) { let e = 0; for (let j = 0; j < N; j++) e += x[i + j] * x[i + j]; v.push(Math.sqrt(e / N)); }
    v.sort((a, b) => a - b);
    const fuerte = v.length ? v[Math.floor((v.length - 1) * 0.9)] : 0;
    if (fuerte < 0.0001) return [];
    for (let i = 0; i < n; i++) x[i] = Math.max(-1, Math.min(1, x[i] * 0.2 / fuerte));
    const F = [];
    let hasta = performance.now() + 30;
    for (let c = 0; ; c++) {
      const i = Math.round(c * SALTO * s);
      if (i + N >= n) break;
      const r = Tono.detectar(x.subarray(i, i + N), s, { min: 70, max: 1000, umbral: 0.004 });
      F.push({ t: (i + N / 2) / s, m: r.frec ? 69 + 12 * Math.log2(r.frec / 440) : 0, c: r.claridad, db: 20 * Math.log10(r.nivel + 1e-6) });
      if (performance.now() > hasta) { if (progreso) progreso(i / n); await respiro(); hasta = performance.now() + 30; }
    }
    return F;
  }

  // cuánto se separa del La 440 quien canta: media circular de lo que sobra a cada medida
  function desviar(F) {
    let a = 0, b = 0;
    F.forEach(f => { if (f.m && f.c > 0.8) { a += Math.cos(2 * Math.PI * f.m); b += Math.sin(2 * Math.PI * f.m); } });
    return Math.atan2(b, a) / (2 * Math.PI);
  }

  // reparto en notas de menor coste (programación dinámica); el silencio no cuesta
  function repartir(F, desvio) {
    const vuelta = [];
    let hueco = 0, mejor = new Float64Array(NOTAS).fill(1e9);
    for (let i = 0; i < F.length; i++) {
      const f = F[i];
      let alto = -200;
      for (let j = Math.max(0, i - 7); j < Math.min(F.length, i + 8); j++) alto = Math.max(alto, F[j].db);
      const bajon = Math.max(0, alto - f.db - 4);
      const c = Math.min(0.99, Math.max(0.01, f.m ? (f.c - 0.45) / 0.5 : 0));
      const base = -Math.log(c / (1 - c)) * 0.6 + bajon * 0.25;
      let min = hueco, cual = -1;
      for (let k = 0; k < NOTAS; k++) if (mejor[k] < min) { min = mejor[k]; cual = k; }
      const nuevo = new Float64Array(NOTAS), de = new Int16Array(NOTAS + 1);
      for (let k = 0; k < NOTAS; k++) {
        const e = base + (f.m ? c * Math.min(Math.abs(f.m - desvio - GRAVE - k), 2) : 0);
        const sigue = mejor[k] <= min + NUEVA;
        nuevo[k] = (sigue ? mejor[k] : min + NUEVA) + e;
        de[k] = sigue ? k : cual;
      }
      de[NOTAS] = cual;
      vuelta.push(de); mejor = nuevo; hueco = min;
    }
    let k = -1, min = hueco;
    for (let q = 0; q < NOTAS; q++) if (mejor[q] < min) { min = mejor[q]; k = q; }
    const P = [];
    for (let i = F.length - 1; i >= 0; i--) { P[i] = k; k = vuelta[i][k < 0 ? NOTAS : k]; }
    const R = [];
    for (let i = 1, s = 0; i <= F.length; i++) {
      if (i < F.length && P[i] === P[s]) continue;
      if (P[s] >= 0 && i - s >= 6) R.push({ t: F[s].t, fin: F[i - 1].t, m: P[s] + GRAVE });
      s = i;
    }
    return R;
  }

  // la escala (mayor o menor) en la que mejor caben las notas
  function escala(R) {
    const h = new Array(12).fill(0);
    R.forEach(n => { h[n.m % 12] += Math.min(1, n.fin - n.t); });
    let mejor = null;
    for (let t = 0; t < 12; t++) [MAYOR, MENOR].forEach(E => {
      let s = 0.35 * h[t] + 0.2 * h[(t + 7) % 12] + 0.15 * h[(t + E[2]) % 12];
      for (let p = 0; p < 12; p++) s += E.includes((p - t + 12) % 12) ? h[p] : -h[p];
      if (!mejor || s > mejor.s) mejor = { s, t, E };
    });
    return m => mejor.E.includes((m - mejor.t + 12) % 12);
  }

  function limpiar(R, F, desvio) {
    if (!R.length) return R;
    const cabe = escala(R);
    R = R.filter((n, i) => {
      const d = n.fin - n.t, sig = R[i + 1], ant = R[i - 1];
      const pegS = sig && sig.t - n.fin < 0.05, pegA = ant && n.t - ant.fin < 0.1;
      if (d < 0.1 && (pegS || pegA)) return false;                                        // resbalón entre dos notas
      if (cabe(n.m) || d >= 0.25) return true;
      if (pegS && Math.abs(sig.m - n.m) === 1) { sig.t = n.t; return false; }             // entrada a la nota desde al lado
      if (pegA && Math.abs(ant.m - n.m) === 1) { ant.fin = n.fin; return false; }
      return true;
    });
    R.forEach(n => {
      if (cabe(n.m)) return;
      const v = F.filter(f => f.t >= n.t && f.t <= n.fin && f.m && f.c > 0.8).map(f => f.m - desvio).sort((a, b) => a - b);
      const medio = v.length ? v[v.length >> 1] : n.m;
      n.m += medio >= n.m ? 1 : -1;
    });
    return R;
  }

  async function analizar(pcm, sr, o) {
    const F = await medir(pcm, sr, o && o.progreso);
    const desvio = desviar(F);
    const R = limpiar(repartir(F, desvio), F, desvio);
    return {
      notas: R.map(n => ({ t: n.t, d: n.fin - n.t, m: n.m })), desvio,
      linea: F.map(f => (f.m && f.c > 0.8 && f.db > -45 ? f.m : 0)), paso: SALTO, inicio: F.length ? F[0].t : 0, seg: pcm.length / sr
    };
  }
  return { analizar };
})();
