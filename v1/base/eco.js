/*
 * eco.js — Quita de la pista del micrófono lo que sonó por el altavoz (nivel 1, código común).
 *
 * Al grabar con un metrónomo (o con una grabación de base) y sin auriculares, el micro oye también el
 * altavoz, con retardo y con el sonido de la habitación. Pero esa señal la conocemos exacta (la pista
 * digital), así que se calcula cómo llega al micro y se resta:
 *   1. Retardo grueso: correlación (GCC-PHAT) entre la pista digital y el micro, 0 a 0,6 s.
 *   2. Respuesta del altavoz+habitación: promedio de espectros por trozos (Welch) de lo que el micro
 *      oye respecto de la pista digital, ya alineados (regularizado), y se pasa a un filtro de 4096 muestras.
 *   3. Se filtra la pista digital entera con ese filtro y se resta del micro.
 * Si no hay eco (auriculares) o no se reduce al menos 0,5 dB, no toca nada.
 *
 *   Eco.limpiar(fuente, mic, sr, alProgreso) -> Promise<{mic: Float32Array, reduccionDb, retardoMs} | null>
 *   Eco.medir(fuente, mic, sr, previsto) -> {seg, confianza} | null
 *     Retraso real del micro respecto de lo que sonó (salida + altavoz + aire + entrada), sacado de lo que
 *     el micro oyó del altavoz. Es justo lo que hay que adelantar el micro para que lo tocado encima cuadre
 *     con la base. null si el micro no oyó la base (auriculares). Si hay varios picos parecidos (un clic
 *     que se repite igual), se queda con el más cercano al retraso previsto.
 *   Eco.pitido(sr) -> Float32Array   chirrido corto (0,22 s: uno que sube y otro que baja, de 1,5 a 7 kHz) para
 *     cuadrar pistas: se toca justo antes y justo después de lo que se graba y luego se recorta.
 *   Eco.buscarPitido(mic, sr, i0, min, max, digital) -> {seg, confianza} | null
 *     Cuánto tardó en llegar al micro el pitido que sonó en la muestra i0 (entre min y max segundos). Se
 *     oye aunque llegue unos 45 dB por debajo de la voz: basta con acercar un auricular al micro. Los dos
 *     chirridos tienen que dar lo mismo; si no, null (mejor nada que un retraso falso).
 *     digital: se busca en la pista digital (vale un retraso de 0).
 */
(function () {
  'use strict';
  const T = 4096;            // muestras del filtro
  const L = 8192;           // trozo de análisis (la FFT es el doble, con ceros)

  const tablas = {};
  function tabla(n) {
    if (tablas[n]) return tablas[n];
    const rev = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    return (tablas[n] = { rev, cos, sin });
  }
  function fft(re, im, inv) {
    const n = re.length, t = tabla(n);
    for (let i = 0; i < n; i++) { const j = t.rev[i]; if (j > i) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
    for (let len = 2; len <= n; len <<= 1) {
      const m = len >> 1, paso = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0, k = 0; j < m; j++, k += paso) {
          const wr = t.cos[k], wi = inv ? t.sin[k] : -t.sin[k];
          const a = i + j, b = a + m;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const pot2 = n => { let p = 1; while (p < n) p <<= 1; return p; };
  const cede = () => new Promise(ok => setTimeout(ok, 0));

  // retardo grueso (muestras) con GCC-PHAT suavizado; devuelve {lag, confianza}
  function retardo(F, M, sr, seg) {
    const largo = Math.min(F.length, M.length, Math.round(sr * (seg || 20)));
    const N = pot2(largo * 2), fr = new Float64Array(N), fi = new Float64Array(N), mr = new Float64Array(N), mi = new Float64Array(N);
    for (let i = 0; i < largo; i++) { fr[i] = F[i]; mr[i] = M[i]; }
    fft(fr, fi, false); fft(mr, mi, false);
    let medio = 0; for (let i = 0; i < N; i++) medio += Math.hypot(fr[i], fi[i]) * Math.hypot(mr[i], mi[i]);
    medio /= N;
    const cr = new Float64Array(N), ci = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      // M · conj(F)
      const r = mr[i] * fr[i] + mi[i] * fi[i], im = mi[i] * fr[i] - mr[i] * fi[i];
      const w = Math.sqrt(Math.hypot(fr[i], fi[i]) * Math.hypot(mr[i], mi[i])) + 1e-3 * Math.sqrt(medio) + 1e-12;
      cr[i] = r / (w * w); ci[i] = im / (w * w);
      // PHAT pleno: r/|r|; mezcla: dividir por |r|^0.5·... (suaviza el ruido de bandas vacías)
      const a = Math.hypot(r, im) + 1e-12, p = Math.pow(a, 0.75);
      cr[i] = r / p; ci[i] = im / p;
    }
    fft(cr, ci, true);
    const max = Math.min(Math.round(sr * 0.6), N >> 1);
    let mejor = 0, v = -1, suma = 0;
    for (let k = 0; k < max; k++) { const x = Math.abs(cr[k]); suma += x; if (x > v) { v = x; mejor = k; } }
    return { lag: mejor, confianza: v / (suma / max + 1e-12), cr, max, pico: v };
  }

  function medir(F, M, sr, previsto) {
    const n = Math.min(F.length, M.length);
    if (n < sr * 1.5) return null;
    // sin base que suene (silencio) no hay nada que buscar
    let e = 0; for (let i = 0; i < n; i += 4) e = Math.max(e, Math.abs(F[i]));
    if (e < 1e-3) return null;
    // 10 s bastan para el retraso (y se calcula en la mitad de tiempo que con 20)
    const rt = retardo(F, M, sr, 10);
    if (rt.confianza < 15) return null;   // más exigente que limpiar: un retraso falso descuadra la toma
    // picos casi tan altos como el mejor (clic que se repite igual): candidatos
    const cand = [], sep = Math.round(sr * 0.012), cr = rt.cr;
    for (let k = 1; k < rt.max - 1; k++) {
      const x = Math.abs(cr[k]);
      if (x < rt.pico * 0.8 || x < Math.abs(cr[k - 1]) || x < Math.abs(cr[k + 1])) continue;
      const otro = cand.find(c => Math.abs(c.k - k) < sep);
      if (otro) { if (x > otro.x) { otro.k = k; otro.x = x; } } else cand.push({ k, x });
    }
    let lag = rt.lag;
    // Con un clic que se repite igual, el pico real y los que están un golpe antes o después son casi
    // iguales. Lo que los distingue es el arranque: antes del primer golpe de la base el micro no oye nada
    // de ella. El candidato bueno es el menor en el que el micro «arranca» justo ahí.
    let s0 = -1, pf = 0;
    for (let i = 0; i < n; i++) pf = Math.max(pf, Math.abs(F[i]));
    for (let i = 0; i < n; i++) if (Math.abs(F[i]) > pf * 0.2) { s0 = i; break; }
    const ene = (a, b) => { a = Math.max(0, a); b = Math.min(n, b); let e = 0; for (let i = a; i < b; i++) e += M[i] * M[i]; return b > a ? e / (b - a) : 0; };
    const arranca = c => ene(s0 + c.k, s0 + c.k + sr * 0.03) > 3 * ene(s0 + c.k - sr * 0.08, s0 + c.k - sr * 0.01) + 1e-9;
    const buenos = cand.length > 1 && s0 > sr * 0.05 ? cand.filter(arranca).sort((a, b) => a.k - b.k) : [];
    if (buenos.length) lag = buenos[0].k;
    else if (cand.length > 1 && previsto != null) {
      // el navegador suele quedarse corto: se mira un poco por encima de lo que dice
      const obj = (previsto + 0.02) * sr;
      lag = cand.reduce((a, c) => (Math.abs(c.k - obj) < Math.abs(a.k - obj) ? c : a)).k;
    }
    if (lag < sr * 0.002) return null;   // menos de 2 ms no puede ser un altavoz y un micro
    return { seg: lag / sr, confianza: rt.confianza };
  }

  async function limpiar(F, M, sr, alProgreso) {
    const n = Math.min(F.length, M.length);
    if (n < sr * 2) return null;
    const rt = retardo(F, M, sr);
    if (rt.confianza < 6) return null;                         // no se encuentra el clic en el micro: auriculares
    const margen = Math.round(sr * 0.005);
    const tau = Math.max(0, rt.lag - margen);                   // el micro, adelantado tau muestras
    const NF = L * 2;

    // trozos con energía en la pista digital
    const trozos = [];
    for (let s = 0; s + L + T <= n - tau; s += L) {
      let e = 0; for (let i = s; i < s + L; i++) e += F[i] * F[i];
      trozos.push({ s, e });
    }
    const ord = trozos.slice().sort((a, b) => b.e - a.e);
    const media = trozos.reduce((a, t) => a + t.e, 0) / (trozos.length || 1);
    const uso = ord.filter(t => t.e > media * 0.3).slice(0, 160).sort((a, b) => a.s - b.s);
    if (uso.length < 3) return null;

    const sfr = new Float64Array(NF), sff = new Float64Array(NF), sfm_r = new Float64Array(NF), sfm_i = new Float64Array(NF);
    const ar = new Float64Array(NF), ai = new Float64Array(NF), br = new Float64Array(NF), bi = new Float64Array(NF);
    let k = 0;
    for (const t of uso) {
      ar.fill(0); ai.fill(0); br.fill(0); bi.fill(0);
      for (let i = 0; i < L; i++) ar[i] = F[t.s + i];
      for (let i = 0; i < NF && t.s + tau + i < n; i++) br[i] = M[t.s + tau + i];
      // mínimos cuadrados ponderados: los trozos donde el micro oye mucho más que el eco (voz, guitarra)
      // pesan menos, porque lo que no viene del altavoz es ruido para esta medida
      let em = 0; for (let i = 0; i < NF; i++) em += br[i] * br[i];
      t.em = em;
      const peso = 1 / (em + 1e-9);
      fft(ar, ai, false); fft(br, bi, false);
      for (let i = 0; i < NF; i++) {
        sff[i] += peso * (ar[i] * ar[i] + ai[i] * ai[i]);
        sfm_r[i] += peso * (br[i] * ar[i] + bi[i] * ai[i]);   // M · conj(F)
        sfm_i[i] += peso * (bi[i] * ar[i] - br[i] * ai[i]);
      }
      if (++k % 8 === 0) { if (alProgreso) alProgreso(0.3 * k / uso.length); await cede(); }
    }
    let medioFF = 0; for (let i = 0; i < NF; i++) medioFF += sff[i]; medioFF /= NF;
    const hr = new Float64Array(NF), hi = new Float64Array(NF);
    for (let i = 0; i < NF; i++) {
      const d = sff[i] + 1e-3 * medioFF + 1e-12;
      hr[i] = sfm_r[i] / d; hi[i] = sfm_i[i] / d;
    }
    fft(hr, hi, true);
    const h = new Float64Array(T);
    for (let i = 0; i < T; i++) h[i] = hr[i];
    // suavizado de la cola (los últimos 512 bajan a 0)
    for (let i = T - 512; i < T; i++) h[i] *= (T - 1 - i) / 511;

    // filtrar toda la pista digital con h (solapar-sumar, bloques de T) y restar del micro
    const B = T, NB = B + T;                                     // FFT de 8192 (bloque 4096 + filtro 4096)
    const Hr = new Float64Array(NB), Hi = new Float64Array(NB);
    for (let i = 0; i < T; i++) Hr[i] = h[i];
    fft(Hr, Hi, false);
    const eco = new Float32Array(n);                             // eco estimado, en el tiempo del micro
    const xr = new Float64Array(NB), xi = new Float64Array(NB);
    let bloques = 0, total = Math.ceil((n - tau) / B);
    for (let s = 0; s < n - tau; s += B) {
      xr.fill(0); xi.fill(0);
      const fin = Math.min(B, n - tau - s);
      for (let i = 0; i < fin; i++) xr[i] = F[s + i];
      fft(xr, xi, false);
      for (let i = 0; i < NB; i++) { const r = xr[i] * Hr[i] - xi[i] * Hi[i], im = xr[i] * Hi[i] + xi[i] * Hr[i]; xr[i] = r; xi[i] = im; }
      fft(xr, xi, true);
      for (let i = 0; i < NB; i++) { const j = s + tau + i; if (j < n) eco[j] += xr[i]; }
      if (++bloques % 64 === 0) { if (alProgreso) alProgreso(0.3 + 0.7 * bloques / total); await cede(); }
    }
    // cuánto baja el micro en los trozos analizados
    let e0 = 0, e1 = 0;
    // se mide en el cuarto de trozos donde el micro oye menos aparte del altavoz (ahí se ve lo que se quita)
    const mejores = uso.slice().sort((a, b) => a.em - b.em).slice(0, Math.max(3, Math.round(uso.length / 4)));
    for (const t of mejores) for (let i = 0; i < L; i++) { const j = t.s + tau + T + i; if (j >= n) break; const m = M[j], r = m - eco[j]; e0 += m * m; e1 += r * r; }
    const red = 10 * Math.log10((e0 + 1e-12) / (e1 + 1e-12));
    if (!(red >= 0.5)) return null;
    const out = new Float32Array(M.length);
    for (let i = 0; i < M.length; i++) out[i] = i < n ? M[i] - eco[i] : M[i];
    return { mic: out, reduccionDb: red, retardoMs: Math.round(rt.lag * 1000 / sr) };
  }

  // ---------- pitido para cuadrar ----------
  const P_DUR = 0.09, P_HUECO = 0.04, P_F0 = 1500, P_F1 = 7000;
  function chirridos(sr) {
    const n = Math.round(sr * P_DUR), r = Math.round(sr * 0.008), sube = new Float32Array(n), baja = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr, w = Math.min(1, i / r, (n - 1 - i) / r);
      sube[i] = w * Math.sin(2 * Math.PI * (P_F0 * t + (P_F1 - P_F0) * t * t / (2 * P_DUR)));
      baja[i] = w * Math.sin(2 * Math.PI * (P_F1 * t - (P_F1 - P_F0) * t * t / (2 * P_DUR)));
    }
    return { sube, baja, salto: n + Math.round(sr * P_HUECO) };
  }
  function pitido(sr) {
    const c = chirridos(sr), x = new Float32Array(c.salto + c.baja.length);
    x.set(c.sube, 0); x.set(c.baja, c.salto);
    return x;
  }
  function buscarPitido(M, sr, i0, min, max, digital) {
    min = min || 0; max = max || 0.8;
    const c = chirridos(sr), a0 = Math.max(0, i0 + Math.round(min * sr)), K = Math.round((max - min) * sr);
    const W = K + c.salto + c.baja.length, N = pot2(W + c.sube.length);
    if (a0 + c.salto + c.baja.length > M.length) return null;
    const mr = new Float64Array(N), mi = new Float64Array(N);
    for (let i = 0; i < W && a0 + i < M.length; i++) mr[i] = M[a0 + i];
    fft(mr, mi, false);
    // cada banda pesa según lo limpia que esté: la voz o la guitarra que suenen a la vez estorban menos
    const ac = new Float64Array(N + 1), R = 64;
    for (let i = 0; i < N; i++) ac[i + 1] = ac[i] + mr[i] * mr[i] + mi[i] * mi[i];
    if (!(ac[N] > 0)) return null;
    const suelo = ac[N] / N * 1e-6 + 1e-20;
    const peso = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - R), b = Math.min(N, i + R + 1);
      peso[i] = 1 / Math.sqrt((ac[b] - ac[a]) / (b - a) + suelo);
      mr[i] *= peso[i]; mi[i] *= peso[i];
    }
    // energía del micro (ya igualada) alrededor de cada punto: sin dividir por ella, un golpe o una voz que
    // arranca dentro de la ventana parecería un pitido
    const er = Float64Array.from(mr), ei = Float64Array.from(mi), ae = new Float64Array(N + 1), n = c.sube.length;
    fft(er, ei, true);
    for (let i = 0; i < N; i++) ae[i + 1] = ae[i] + er[i] * er[i];
    const filtrar = (ch, salto) => {
      const cr = new Float64Array(N), ci = new Float64Array(N);
      cr.set(ch); fft(cr, ci, false);
      for (let i = 0; i < N; i++) {
        const w = peso[i], r = (mr[i] * cr[i] + mi[i] * ci[i]) * w, m = (mi[i] * cr[i] - mr[i] * ci[i]) * w;
        cr[i] = r; ci[i] = m;
      }
      fft(cr, ci, true);
      const x = new Float64Array(K), suelo2 = ae[N] / N * n * 0.01 + 1e-30;
      let e = 0;
      for (let i = 0; i < K; i++) { x[i] = Math.abs(cr[i + salto]) / Math.sqrt(ae[i + salto + n] - ae[i + salto] + suelo2); e += x[i] * x[i]; }
      e = Math.sqrt(e / K) + 1e-30;
      for (let i = 0; i < K; i++) x[i] /= e;
      return x;
    };
    const s = filtrar(c.sube, 0), b = filtrar(c.baja, c.salto);
    // los dos a la vez: en cada retraso manda el peor de los dos (con 0,25 ms de margen)
    const g = Math.max(1, Math.round(sr * 0.00025)), junto = new Float64Array(K);
    let pico = 0, k = 0;
    for (let i = 0; i < K; i++) {
      let x = 0, y = 0;
      for (let j = Math.max(0, i - g); j <= Math.min(K - 1, i + g); j++) { if (s[j] > x) x = s[j]; if (b[j] > y) y = b[j]; }
      junto[i] = Math.min(x, y);
      if (junto[i] > pico) { pico = junto[i]; k = i; }
    }
    // el siguiente mejor, lejos del pico (más allá de los rebotes de la habitación)
    const lejos = Math.min(Math.round(sr * 0.04), K >> 2);
    let otro = 0;
    for (let i = 0; i < K; i++) if (Math.abs(i - k) > lejos && junto[i] > otro) otro = junto[i];
    const confianza = pico / (otro + 1e-30);
    if (pico < 6 || confianza < 2) return null;
    // si un rebote llega más fuerte que el sonido directo, vale el primero
    for (let i = Math.max(0, k - Math.round(sr * 0.02)); i < k; i++) if (junto[i] > pico * 0.6) { k = i; break; }
    let fin = k;
    for (let i = k; i <= Math.min(K - 1, k + 2 * g); i++) if (s[i] + b[i] > s[fin] + b[fin]) fin = i;
    const seg = (a0 - i0 + fin) / sr;
    return seg < 0.002 && !digital ? null : { seg, confianza };
  }

  const Eco = { limpiar, medir, pitido, buscarPitido };
  if (typeof window !== 'undefined') window.Eco = Eco;
  if (typeof module !== 'undefined') module.exports = Eco;
})();
