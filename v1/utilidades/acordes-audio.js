/*
 * acordes-audio.js — Nivel 2 «utilidades»: saca los acordes de una guitarra grabada sola (rasgueo o arpegio).
 * Todo en el aparato, sin librerías. No está hecho para canciones con más instrumentos; una voz encima lo empeora.
 *
 * AcordesAudio.analizar(pcm, sr, {progreso(0…1)}) -> Promise<{acordes, desvio, seg}>
 *   acordes  [{t, d, pc, q}]  segundo en que empieza, duración, tónica (0 = Do) y calidad: '' | 'm' | '7' | 'm7'
 *   desvio   semitonos (−0,5…0,5) que la guitarra está por encima del La 440
 *
 * 1. Cada 93 ms se miran los picos del sonido y se juntan por nota (Do, Do♯…), aparte los graves, que dicen la tónica.
 * 2. Se compara con cada acorde, contando los armónicos que suenan aunque no se toquen. 3. Se busca el reparto en acordes
 * que mejor encaja, pagando por cada cambio, y menos si cae en un golpe. 4. El cambio se lleva al golpe más cercano.
 */
window.AcordesAudio = (function () {
  'use strict';
  const N = 4096, H = 1024;               // ventana (~0,37 s a 11 kHz) y paso
  const INT = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
  const P = { pot: 0.5, dec: 0.6, cambio: 6, golpe: 3, k: 14, sep: 0.03, bajo: 0.35, fmax: 1400, rep: 0.2 };
  const mod = n => ((n % 12) + 12) % 12;
  const respiro = () => new Promise(r => setTimeout(r, 0));

  const COS = new Float64Array(N / 2), SEN = new Float64Array(N / 2), VEN = new Float32Array(N);
  for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SEN[i] = -Math.sin(2 * Math.PI * i / N); }
  for (let i = 0; i < N; i++) VEN[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  function fft(re, im) {
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const m = len / 2, s = N / len;
      for (let i = 0; i < N; i += len) for (let j = 0; j < m; j++) {
        const c = COS[j * s], d = SEN[j * s], a = i + j, b = a + m, xr = re[b] * c - im[b] * d, xi = re[b] * d + im[b] * c;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }

  // picos de cada trozo: [nota MIDI con decimales, fuerza]
  async function mirar(pcm, sr, progreso) {
    const k = Math.max(1, Math.round(sr / 11025)), s = sr / k, n = Math.floor(pcm.length / k), x = new Float32Array(n + N);
    for (let i = 0; i < n; i++) { let a = 0; for (let j = 0; j < k; j++) a += pcm[i * k + j]; x[i + N / 2] = a / k; }
    const re = new Float64Array(N), im = new Float64Array(N), mag = new Float32Array(N / 2), T = [];
    const b0 = Math.floor(75 * N / s), b1 = Math.min(N / 2 - 2, Math.ceil(P.fmax * N / s));
    let hasta = performance.now() + 30;
    for (let c = 0; c * H < n; c++) {
      for (let i = 0; i < N; i++) { re[i] = x[c * H + i] * VEN[i]; im[i] = 0; }
      fft(re, im);
      let max = 0, e = 0;
      for (let b = b0 - 1; b <= b1 + 1; b++) { mag[b] = Math.hypot(re[b], im[b]); if (mag[b] > max) max = mag[b]; e += mag[b] * mag[b]; }
      const picos = [];
      for (let b = b0; b <= b1; b++) {
        const y = mag[b];
        if (y < max * 0.015 || y < mag[b - 1] || y <= mag[b + 1]) continue;
        const l = Math.log(mag[b - 1] + 1e-12), m = Math.log(y + 1e-12), r = Math.log(mag[b + 1] + 1e-12), q = l - 2 * m + r, f = (b + (q < 0 ? 0.5 * (l - r) / q : 0)) * s / N;
        picos.push([69 + 12 * Math.log2(f / 440), y]);
      }
      T.push({ picos, e: Math.sqrt(e) });
      if (performance.now() > hasta) { if (progreso) progreso(c * H / n); await respiro(); hasta = performance.now() + 30; }
    }
    return { T, x, s, n };
  }

  function desviar(T) {
    let a = 0, b = 0;
    T.forEach(t => t.picos.forEach(([m, y]) => { if (m < 80) { const w = Math.sqrt(y); a += w * Math.cos(2 * Math.PI * m); b += w * Math.sin(2 * Math.PI * m); } }));
    return Math.atan2(b, a) / (2 * Math.PI);
  }

  // golpes de cuerda: segundos en los que sube de pronto la energía (trozos de 12 ms, con más peso a lo agudo)
  function golpes(x, s, n) {
    const h = 128, E = [];
    for (let i = N / 2; i + h <= N / 2 + n; i += h) { let e = 0; for (let j = 0; j < h; j++) { const d = x[i + j] - 0.9 * x[i + j - 1]; e += d * d; } E.push(Math.log(e + 1e-7)); }
    const sube = E.map((e, i) => { let a = 0, b = 0; for (let j = 1; j <= 4; j++) { a += E[i - j] === undefined ? E[0] : E[i - j]; b += E[i + j - 1] === undefined ? e : E[i + j - 1]; } return Math.max(0, (b - a) / 4); });
    const R = [];
    sube.forEach((v, i) => {
      if (v < 0.35) return;
      for (let j = Math.max(0, i - 6); j <= i + 6; j++) if (sube[j] > v || (sube[j] === v && j < i)) return;
      R.push({ t: i * h / s, v });
    });
    return R;
  }

  // lo que suena de cada nota al tocar un acorde: la nota y sus armónicos 2 a 6
  function molde(pc, q) {
    const v = new Float64Array(12);
    INT[q].forEach((i, k) => [0, 12, 19, 24, 28, 31].forEach((a, h) => { v[mod(pc + i + a)] += Math.pow(P.dec, h) * (k === 3 ? 0.7 : 1); }));
    const m = v.reduce((a, b) => a + b) / 12, r = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0));
    return v.map(a => (a - m) / r);
  }

  async function analizar(pcm, sr, o) {
    const { T, x, s, n } = await mirar(pcm, sr, o && o.progreso), seg = pcm.length / sr;
    const fuerte = T.map(t => t.e).sort((a, b) => a - b)[Math.floor(T.length * 0.9)] || 0;
    if (fuerte < 0.02) return { acordes: [], desvio: 0, seg };
    const desvio = desviar(T), G = golpes(x, s, n), A = [];
    for (let pc = 0; pc < 12; pc++) Object.keys(INT).forEach(q => A.push({ pc, q, v: molde(pc, q) }));
    const paso = H / s, NA = A.length;
    const golpeEn = new Uint8Array(T.length + 1); G.forEach(g => { golpeEn[Math.round(g.t / paso)] = 1; });
    // cuánto se parece cada trozo a cada acorde
    const V = T.map(t => {
      const c = new Float64Array(12), g = new Float64Array(12);
      t.picos.forEach(([m, y]) => {
        const r = Math.round(m - desvio), w = Math.pow(y, P.pot) * Math.max(0, 1 - 2 * Math.abs(m - desvio - r));
        c[mod(r)] += w; if (r < 53) g[mod(r)] += w;
      });
      const m = c.reduce((a, b) => a + b) / 12, z = Math.sqrt(c.reduce((a, b) => a + (b - m) * (b - m), 0)) || 1, gm = Math.max(...g) || 1;
      const vol = Math.min(1, t.e / (fuerte * 0.15));
      return A.map(a => {
        let v = 0; for (let j = 0; j < 12; j++) v += a.v[j] * (c[j] - m) / z;
        return (v + P.bajo * g[a.pc] / gm - (a.q.includes('7') ? P.sep : 0)) * vol;
      });
    });
    function recorrer(gusto) {
      let mejor = new Float64Array(NA + 1);
      const de = [];
      V.forEach((v, i) => {
        const nuevo = new Float64Array(NA + 1), d = new Int16Array(NA + 1);
        let max = -Infinity, cual = 0;
        for (let k = 0; k <= NA; k++) if (mejor[k] > max) { max = mejor[k]; cual = k; }
        const pago = P.cambio - (golpeEn[i] || golpeEn[i + 1] ? P.golpe : 0);
        for (let k = 0; k <= NA; k++) {
          const sigue = mejor[k] >= max - pago;
          nuevo[k] = (sigue ? mejor[k] : max - pago) + (k === NA ? 0.45 : v[k] + gusto[k]) * P.k * paso;
          d[k] = sigue ? k : cual;
        }
        de.push(d); mejor = nuevo;
      });
      let k = 0; mejor.forEach((v, i) => { if (v > mejor[k]) k = i; });
      const r = [];
      for (let i = T.length - 1; i >= 0; i--) { r[i] = k; k = de[i][k]; }
      return r;
    }
    // segunda vuelta: los acordes que ya han salido en la grabación son más probables (las ruedas se repiten)
    let camino = recorrer(new Float64Array(NA));
    if (P.rep) {
      const h = new Float64Array(NA + 1); camino.forEach(k => { h[k] += 1 / camino.length; });
      camino = recorrer(A.map((a, k) => P.rep * Math.sqrt(h[k])));
    }
    const R = [];
    camino.forEach((q, i) => {
      const u = R[R.length - 1];
      if (u && u.k === q) return;
      let t = i * paso, cerca = null;
      G.forEach(g => { const f = Math.abs(g.t - t); if (f < 0.25 && (!cerca || g.v - f * 6 > cerca.p)) cerca = { p: g.v - f * 6, t: g.t }; });
      if (cerca) t = cerca.t;
      R.push({ k: q, t });
    });
    const acordes = [];
    R.forEach((r, i) => {
      const fin = R[i + 1] ? R[i + 1].t : seg;
      if (r.k === NA || fin - r.t < 0.15) return;
      acordes.push({ t: r.t, d: fin - r.t, pc: A[r.k].pc, q: A[r.k].q });
    });
    return { acordes, desvio, seg };
  }
  return { analizar };
})();
