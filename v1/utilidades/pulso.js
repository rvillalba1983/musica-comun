/*
 * pulso.js — Saca el tempo de una grabación y dice si es fijo (nivel 2: utilidades). Todo en el aparato, sin librerías.
 *
 * Se pasa a mono a ~11 kHz, se calcula la «novedad espectral» (cuánto crece la energía en cada banda, trozos de 46 ms cada
 * 11,6 ms), se le quita la media local y se busca por autocorrelación el periodo que más se repite entre 40 y 240 BPM, con
 * preferencia suave por tempos medios (alrededor de 110). Después se compara ese pulso con la canción entera, trozo a trozo,
 * y se ajusta una recta: así el error no se acumula y un clic puesto encima cuadra también al final.
 *
 * window.Pulso.analizar(buffer, {cerca}) -> Promise<null | {bpm, beat0, claridad, uno, fijo, desvio}>
 *   cerca     tempo aproximado que ya se sabe: solo se busca alrededor (±4 %)
 *   beat0     segundo del primer pulso contando desde el principio del archivo;  uno: el primero en el que ya hay música
 *   claridad  por debajo de 1,6 el resultado es dudoso
 *   fijo      si el tempo no cambia;  desvio: cuánto se separa la música del pulso (segundos, media cuadrática)
 *
 * window.Pulso.curva(buffer, {cerca}) -> Promise<null | [{t, bpm, claro}]>   el tempo cada 2 s, para ver si alguien corre o se
 *   frena. cerca: el tempo de la canción (se busca a ±18 %);  claro: 0..1, por debajo de 0,12 no hay un pulso que seguir
 */
(function () {
  'use strict';
  if (window.Pulso) return;
  const N = 512, H = 128;             // ventana y salto, a ~11 kHz
  const ATAQUE = 0.009;               // el pico de la novedad sale este poco antes del golpe (medido con golpes sintéticos)
  const pausa = () => new Promise(r => setTimeout(r, 0));

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let j = 0; j < len / 2; j++) {
          const a = i + j, b = a + len / 2;
          const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }

  // novedad espectral sin su media local (~0,6 s)
  async function novedad(buf) {
    const sr0 = buf.sampleRate, d = Math.max(1, Math.round(sr0 / 11025)), sr = sr0 / d;
    const ch = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) ch.push(buf.getChannelData(c));
    const n = Math.floor(buf.length / d), x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const i0 = i * d;
      for (let k = 0; k < d; k++) for (let c = 0; c < ch.length; c++) s += ch[c][i0 + k];
      x[i] = s / (d * ch.length);
    }
    await pausa();
    const frames = Math.floor((n - N) / H);
    if (frames < 200) return null;
    const win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const re = new Float32Array(N), im = new Float32Array(N);
    const B = N / 2, prev = new Float32Array(B), nov = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const o = f * H;
      for (let i = 0; i < N; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; }
      fft(re, im);
      let s = 0;
      for (let k = 1; k < B; k++) {
        const m = Math.log(1 + 100 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
        const dlt = m - prev[k];
        if (dlt > 0) s += dlt;
        prev[k] = m;
      }
      nov[f] = s;
      if (f % 4000 === 3999) await pausa();
    }
    const fps = sr / H, ven = Math.round(fps * 0.3), env = new Float32Array(frames), pref = new Float64Array(frames + 1);
    for (let i = 0; i < frames; i++) pref[i + 1] = pref[i] + nov[i];
    for (let i = 0; i < frames; i++) {
      const a = Math.max(0, i - ven), b = Math.min(frames, i + ven + 1), v = nov[i] - (pref[b] - pref[a]) / (b - a);
      env[i] = v > 0 ? v : 0;
    }
    await pausa();
    return { env, fps, sr, frames };
  }

  // Afina el periodo buscando, alrededor del candidato, el que mejor alinea un peine de pulsos en toda la canción
  function afinar(env, L) {
    let mejor = -1, mL = L;
    for (let c = L * 0.985; c <= L * 1.015; c += L * 0.0005) {
      let top = 0;
      for (let ph = 0; ph < c; ph += 1) {
        let s = 0;
        for (let t = ph; t < env.length; t += c) s += env[Math.round(t)] || 0;
        if (s > top) top = s;
      }
      if (top > mejor) { mejor = top; mL = c; }
    }
    return mL;
  }

  // Recta de los pulsos: posición(k) = fase + k·L (en trozos). Cada 8 pulsos se mira cuánto se separa la música de la recta
  // y se corrige; primero con el cuarto inicial, luego con la mitad y al final con todo, para no perder la cuenta por el camino.
  function recta(env, L, fase) {
    const val = p => { const i = Math.floor(p), f = p - i; return i < 0 || i + 1 >= env.length ? 0 : env[i] * (1 - f) + env[i + 1] * f; };
    let r = { L, fase, desvio: 0 };
    const vuelta = (parte, G) => {
      const total = Math.floor((env.length * parte - r.fase) / r.L), pts = [], ancho = r.L * 0.25;
      for (let k = 0; k + G <= total; k += G) {
        let mejor = -1, dm = 0, suma = 0, n = 0;
        const nota = d => { let s = 0; for (let j = 0; j < G; j++) s += val(r.fase + (k + j) * r.L + d); return s; };
        for (let d = -ancho; d <= ancho; d += 0.5) { const s = nota(d); suma += s; n++; if (s > mejor) { mejor = s; dm = d; } }
        const a = nota(dm - 0.5), c = nota(dm + 0.5), den = a - 2 * mejor + c;
        if (den < 0) dm += 0.25 * (a - c) / den;
        const peso = Math.max(0, mejor - 1.5 * suma / n);      // un trozo sin golpes claros no cuenta
        if (peso > 0) pts.push([k + (G - 1) / 2, dm, peso]);
      }
      if (pts.length < 3) return;
      let usar = pts, m = 0, b = 0;
      for (let v = 0; v < 2; v++) {
        let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        usar.forEach(([x, y, w]) => { sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; });
        const det = sw * sxx - sx * sx;
        m = det ? (sw * sxy - sx * sy) / det : 0; b = (sy - m * sx) / sw;
        const res = pts.map(([x, y]) => Math.abs(y - b - m * x)), med = res.slice().sort((p, q) => p - q)[res.length >> 1];
        if (!v) { const q = pts.filter((p, i) => res[i] <= Math.max(1, med * 3)); if (q.length >= 3) usar = q; }
        else { let sr = 0, sp = 0; pts.forEach(([x, y, w], i) => { sr += w * res[i] * res[i]; sp += w; }); r.desvio = Math.sqrt(sr / sp); }
      }
      r.L += m; r.fase += b;
    };
    [0.25, 0.5, 1, 1].forEach(p => vuelta(p, 8));
    vuelta(1, 4);                       // de cuatro en cuatro se ven también los cambios de tempo rápidos
    while (r.fase < 0) r.fase += r.L;
    while (r.fase >= r.L) r.fase -= r.L;
    return r;
  }

  async function analizar(buf, o) {
    const nv = await novedad(buf);
    if (!nv) return null;
    const { env, fps, sr, frames } = nv, cerca = o && o.cerca;
    // autocorrelación en los periodos de 40 a 240 BPM (y hasta el doble para los armónicos)
    const lMin = Math.floor(fps * 60 / 240), lMax = Math.ceil(fps * 60 / 40);
    const ac = new Float32Array(2 * lMax + 2);
    for (let l = lMin; l < ac.length; l++) {
      let s = 0;
      for (let i = 0; i + l < frames; i++) s += env[i] * env[i + l];
      ac[l] = s / (frames - l);
    }
    await pausa();
    let mejor = -1, mejorL = 0, media = 0, cnt = 0;
    const pesos = [];
    for (let l = lMin; l <= lMax; l++) {
      const bpm = 60 * fps / l, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 110) / 0.9, 2));
      const v = (ac[l] + 0.5 * (ac[2 * l] || 0) + 0.25 * (ac[Math.round(l / 2)] || 0)) * w;
      pesos[l] = v; media += v; cnt++;
      if (cerca && Math.abs(bpm / cerca - 1) > 0.04 && Math.abs(l - 60 * fps / cerca) > 1) continue;
      if (v > mejor) { mejor = v; mejorL = l; }
    }
    if (!(mejor > 0)) return null;
    const y0 = pesos[mejorL - 1] || 0, y1 = pesos[mejorL], y2 = pesos[mejorL + 1] || 0, den = y0 - 2 * y1 + y2;
    const L = afinar(env, mejorL + (den < 0 ? 0.5 * (y0 - y2) / den : 0));
    // fase: dónde cae el primer pulso
    let fase = 0, mf = -1;
    for (let ph = 0; ph < L; ph += 0.5) {
      let s = 0;
      for (let t = ph; t < frames; t += L) s += env[Math.round(t)] || 0;
      if (s > mf) { mf = s; fase = ph; }
    }
    await pausa();
    const r = recta(env, L, fase), seg = p => (p * H + N / 2) / sr + ATAQUE;
    let bpm = 60 * fps / r.L, beat0 = seg(r.fase);
    // casi todas las bases se hacen a un tempo redondo: si no se nota en toda la canción, se deja redondo
    const red = Math.round(bpm), dif = Math.abs(1 / red - 1 / bpm) * bpm * buf.duration;
    if (dif < 0.02) { beat0 += (60 / bpm - 60 / red) * (buf.duration * bpm / 120); bpm = red; }
    const T = 60 / bpm;
    while (beat0 >= T) beat0 -= T;
    while (beat0 < 0) beat0 += T;
    // el primer pulso con música: donde el golpe ya se parece a los demás
    const golpe = t => { const c = Math.round(((t - ATAQUE) * sr - N / 2) / H); let m = 0; for (let i = c - 3; i <= c + 3; i++) m = Math.max(m, env[i] || 0); return m; };
    const golpes = []; for (let t = beat0; t < buf.duration; t += T) golpes.push(golpe(t));
    const alto = golpes.slice().sort((a, b) => b - a)[Math.floor(golpes.length / 4)] || 0, k = golpes.findIndex(g => g >= alto * 0.35);
    const desvio = r.desvio / fps;
    return { bpm, beat0, claridad: mejor / (media / cnt), uno: beat0 + Math.max(0, k) * T, fijo: desvio < 0.022, desvio };
  }

  // El tempo a lo largo de una grabación tocada sin claqueta. En ventanas de 8 s se mide cuánto se repite la música a cada
  // tempo posible (uno, dos, tres y cuatro pulsos después) y se elige el camino más claro que no dé saltos entre ventanas.
  async function curva(buf, o) {
    o = o || {};
    const nv = await novedad(buf);
    if (!nv) return null;
    const { env, fps, frames } = nv, W = Math.round(8 * fps), P = Math.round(2 * fps);
    if (frames < W + P) return null;
    let centro = o.cerca;
    if (!centro) { const g = await analizar(buf); if (!g) return null; centro = g.bpm; }
    const PASO = 0.004, K = 45, bpms = Array.from({ length: 2 * K + 1 }, (x, i) => centro * Math.exp((i - K) * PASO));      // ±18 %
    const notas = [], claro = [];
    for (let v = 0; v * P + W <= frames; v++) {
      const a = v * P, x = new Float32Array(W); let media = 0;
      for (let i = 0; i < W; i++) media += env[a + i];
      media /= W;
      for (let i = 0; i < W; i++) x[i] = env[a + i] - media;
      const lMax = Math.min(W - 2, Math.ceil(4 * 60 * fps / bpms[0]) + 2), ac = new Float32Array(lMax + 2);
      let e0 = 0; for (let i = 0; i < W; i++) e0 += x[i] * x[i];
      for (let l = Math.floor(60 * fps / bpms[2 * K]) - 2; l <= lMax; l++) { let s = 0; for (let i = 0; i + l < W; i++) s += x[i] * x[i + l]; ac[l] = e0 > 0 ? s / e0 * W / (W - l) : 0; }
      const n = bpms.map(b => { let s = 0; for (let k = 1; k <= 4; k++) { const l = k * 60 * fps / b, i = Math.floor(l), f = l - i; if (i + 1 < ac.length) s += ac[i] * (1 - f) + ac[i + 1] * f; } return s / 4; });
      notas.push(n);
      claro.push(Math.max(...n));
      if (v % 20 === 19) await pausa();
    }
    // el mejor camino (Viterbi): cambiar de tempo entre ventanas cuesta
    const N1 = bpms.length, de = [], cuesta = d => 0.004 * d * d;
    let mejor = notas[0].slice();
    for (let v = 1; v < notas.length; v++) {
      const sig = new Array(N1), por = new Int16Array(N1);
      for (let i = 0; i < N1; i++) {
        let m = -Infinity;
        for (let j = Math.max(0, i - 10); j <= Math.min(N1 - 1, i + 10); j++) { const c = mejor[j] - cuesta(i - j); if (c > m) { m = c; por[i] = j; } }
        sig[i] = m + notas[v][i];
      }
      de.push(por); mejor = sig;
    }
    let i = mejor.indexOf(Math.max(...mejor));
    const camino = [i];
    for (let v = de.length - 1; v >= 0; v--) camino.unshift(i = de[v][i]);
    return camino.map((c, v) => {
      const n = notas[v], a = n[c - 1], b = n[c], d = n[c + 1], den = a - 2 * b + d, fino = den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - d) / den)) : 0;
      return { t: (v * P + W / 2) / fps, bpm: centro * Math.exp((c - K + (isFinite(fino) ? fino : 0)) * PASO), claro: claro[v] };
    });
  }

  window.Pulso = { analizar, curva };
})();
