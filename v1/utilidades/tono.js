/*
 * tono.js — Nivel 2 «utilidades». Detector de la nota que suena (método de McLeod, «MPM»), común al afinador,
 * al bordón y a lo que venga (cantar afinado, didáctica…).
 *
 * Tono.detectar(buf, sr, {min, max}) -> {frec, claridad, nivel} o null
 * Tono.escuchar(fuente, ctx, cada(r), {min, max}) -> parar()   (fuente: AudioNode)
 */
window.Tono = (function () {
  'use strict';

  function detectar(buf, sr, o) {
    o = o || {};
    const n = buf.length;
    let rms = 0;
    for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / n);
    if (rms < (o.umbral || 0.006)) return { frec: 0, claridad: 0, nivel: rms };

    const minF = o.min || 27, maxF = o.max || 2100;
    const maxTau = Math.min(n - 2, Math.floor(sr / minF)), minTau = Math.max(2, Math.floor(sr / maxF));
    // NSDF: 2·r(τ) / m(τ)
    const nsdf = new Float32Array(maxTau + 1);
    for (let t = minTau; t <= maxTau; t++) {
      let ac = 0, m = 0;
      for (let i = 0, j = t; j < n; i++, j++) { const a = buf[i], b = buf[j]; ac += a * b; m += a * a + b * b; }
      nsdf[t] = m > 0 ? 2 * ac / m : 0;
    }
    // picos positivos entre cruces por cero
    const picos = [];
    let t = minTau;
    while (t < maxTau && nsdf[t] > 0) t++;          // salir del primer lóbulo
    while (t < maxTau) {
      while (t < maxTau && nsdf[t] <= 0) t++;
      let best = t;
      while (t < maxTau && nsdf[t] > 0) { if (nsdf[t] > nsdf[best]) best = t; t++; }
      if (best < maxTau && nsdf[best] > 0) picos.push(best);
    }
    if (!picos.length) return { frec: 0, claridad: 0, nivel: rms };
    let max = 0;
    picos.forEach(p => { if (nsdf[p] > max) max = nsdf[p]; });
    const corte = max * (o.k || 0.9);
    const p = picos.find(q => nsdf[q] >= corte);
    // interpolación parabólica
    const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1];
    const d = (a - 2 * b + c);
    const desp = d !== 0 ? 0.5 * (a - c) / d : 0;
    const tau = p + desp;
    return { frec: sr / tau, claridad: b, nivel: rms };
  }

  // Escucha un nodo y llama a cada({frec, claridad, nivel}) unas 20-30 veces por segundo.
  function escuchar(fuente, ctx, cada, o) {
    o = o || {};
    const an = ctx.createAnalyser();
    an.fftSize = o.tam || 4096;
    an.smoothingTimeConstant = 0;
    fuente.connect(an);
    const buf = new Float32Array(an.fftSize);
    // para graves, se baja la frecuencia de muestreo efectiva diezmando por 2 (más rápido y estable)
    const sr = ctx.sampleRate;
    const dz = sr > 32000 ? 2 : 1;
    const corto = new Float32Array(Math.floor(buf.length / dz));
    let vivo = true, id = 0;
    function paso() {
      if (!vivo) return;
      an.getFloatTimeDomainData(buf);
      if (dz === 2) for (let i = 0; i < corto.length; i++) corto[i] = 0.5 * (buf[2 * i] + buf[2 * i + 1]);
      const r = detectar(dz === 2 ? corto : buf, sr / dz, o);
      cada(r);
      id = setTimeout(paso, o.cada || 40);
    }
    paso();
    return function parar() { vivo = false; clearTimeout(id); try { fuente.disconnect(an); } catch (e) {} };
  }

  return { detectar, escuchar };
})();
