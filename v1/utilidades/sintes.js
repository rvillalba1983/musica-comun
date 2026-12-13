/*
 * sintes.js — Nivel 2 «utilidades» (necesita nucleo.js). Sonidos con nota para referencia (aquí sí hay notas: afinador, bordón, voz).
 *
 * Sintes.pulsar(frec, {vol, dur, brillo, t})   cuerda pulsada (Karplus-Strong), suena y se apaga sola
 * Sintes.sostener(frec, {tipo, vol})           nota continua -> {parar(), frec(f), vol(v)}
 *     tipo: 'puro' (sinusoidal), 'organo', 'cuerdas', 'voz' (vocal «aaa»)
 * Sintes.tanpura(frecs, {vol, ciclo})          ciclo de cuerdas pulsadas (bordón indio / guitarra al aire) -> {parar(), vol(v)}
 * Todo sale por Musica.salida.
 */
window.Sintes = (function () {
  'use strict';
  const M = window.Musica;
  const cache = new Map();

  // Cuerda pulsada precalculada (se guarda por frecuencia y brillo)
  function bufferCuerda(ctx, f, dur, brillo) {
    const k = Math.round(f * 10) + ':' + dur + ':' + brillo;
    if (cache.has(k)) return cache.get(k);
    const sr = ctx.sampleRate, n = Math.floor(sr * dur);
    const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const per = sr / f, L = Math.floor(per), frac = per - L;
    const lin = new Float32Array(L + 2);
    // excitación: ruido filtrado según el brillo
    let prev = 0;
    for (let i = 0; i < lin.length; i++) { const r = Math.random() * 2 - 1; prev = prev + brillo * (r - prev); lin[i] = prev; }
    let p = 0;
    // pérdida por vuelta: los graves duran más
    const perdida = Math.pow(0.001, 1 / (f * Math.min(dur, 2.5 + 160 / f)));
    let ult = 0;
    for (let i = 0; i < n; i++) {
      const a = lin[p], bb = lin[(p + 1) % L];
      const s = a * (1 - frac) + bb * frac;
      const nuevo = perdida * 0.5 * (s + ult);
      ult = s;
      lin[p] = nuevo;
      d[i] = a;
      p = (p + 1) % L;
    }
    // quitar continua y suavizar principio y final
    let media = 0; for (let i = 0; i < n; i++) media += d[i]; media /= n;
    let pico = 0;
    for (let i = 0; i < n; i++) { d[i] -= media; pico = Math.max(pico, Math.abs(d[i])); }
    const fin = Math.floor(sr * 0.08);
    for (let i = 0; i < n; i++) {
      let g = 1 / (pico || 1);
      if (i < 32) g *= i / 32;
      if (i > n - fin) g *= (n - i) / fin;
      d[i] *= g;
    }
    if (cache.size > 80) cache.delete(cache.keys().next().value);
    cache.set(k, b);
    return b;
  }

  function pulsar(f, o) {
    o = o || {};
    const ctx = M.ctx();
    const src = ctx.createBufferSource();
    src.buffer = bufferCuerda(ctx, f, o.dur || 3, o.brillo || 0.6);
    const g = ctx.createGain(); g.gain.value = o.vol == null ? 0.5 : o.vol;
    src.connect(g); g.connect(o.destino || M.salida);
    src.start(o.t || ctx.currentTime);
    return { parar() { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); src.stop(ctx.currentTime + 0.2); } catch (e) {} } };
  }

  // formas de onda periódicas
  const ondas = {};
  function onda(ctx, tipo) {
    if (ondas[tipo] && ondas[tipo].ctx === ctx) return ondas[tipo].w;
    const N = 32, re = new Float32Array(N), im = new Float32Array(N);
    for (let h = 1; h < N; h++) {
      let a = 0;
      if (tipo === 'organo') a = [0, 1, 0.55, 0.32, 0.22, 0.12, 0.09, 0.05, 0.05, 0.03][h] || 0;
      else if (tipo === 'cuerdas') a = 1 / h * (h % 2 ? 1 : 0.8);
      else if (tipo === 'voz') {             // formantes de la «a» (unos 800 y 1200 Hz) sobre un tono de unos 200 Hz
        a = 1 / Math.pow(h, 1.1) * (1 + 2.2 * Math.exp(-Math.pow((h * 200 - 800) / 250, 2)) + 1.4 * Math.exp(-Math.pow((h * 200 - 1200) / 300, 2)));
      }
      im[h] = a;
    }
    const w = ctx.createPeriodicWave(re, im, { disableNormalization: false });
    ondas[tipo] = { ctx, w };
    return w;
  }

  function sostener(f, o) {
    o = o || {};
    const ctx = M.ctx(), t = ctx.currentTime;
    const tipo = o.tipo || 'organo';
    const g = ctx.createGain(); g.gain.value = 0;
    const vol = o.vol == null ? 0.35 : o.vol;
    g.gain.setTargetAtTime(vol, t, 0.08);
    const filtro = ctx.createBiquadFilter(); filtro.type = 'lowpass';
    filtro.frequency.value = tipo === 'cuerdas' ? Math.min(9000, f * 6) : 12000;
    filtro.Q.value = 0.5;
    filtro.connect(g); g.connect(o.destino || M.salida);
    const oscs = [];
    const voces = tipo === 'cuerdas' ? [-6, 0, 6] : tipo === 'puro' ? [0] : [-2, 2];
    voces.forEach(cents => {
      const os = ctx.createOscillator();
      if (tipo === 'puro') os.type = 'sine'; else os.setPeriodicWave(onda(ctx, tipo));
      os.frequency.value = f;
      os.detune.value = cents;
      const gv = ctx.createGain(); gv.gain.value = 1 / voces.length;
      os.connect(gv); gv.connect(filtro);
      os.start(t);
      oscs.push(os);
    });
    // movimiento lento para que no canse (salvo el puro)
    let lfo = null;
    if (tipo !== 'puro') {
      lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
      const lg = ctx.createGain(); lg.gain.value = vol * 0.08;
      lfo.connect(lg); lg.connect(g.gain); lfo.start(t);
    }
    return {
      frec(nf) { oscs.forEach(os => os.frequency.setTargetAtTime(nf, ctx.currentTime, 0.02)); if (tipo === 'cuerdas') filtro.frequency.setTargetAtTime(Math.min(9000, nf * 6), ctx.currentTime, 0.02); },
      vol(v) { g.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
      parar() {
        const ahora = ctx.currentTime;
        g.gain.cancelScheduledValues(ahora);
        g.gain.setTargetAtTime(0, ahora, 0.08);
        oscs.forEach(os => os.stop(ahora + 0.6));
        if (lfo) lfo.stop(ahora + 0.6);
      }
    };
  }

  // Bordón de cuerdas pulsadas en ciclo (Pa Sa Sa Sa, como una tanpura)
  function tanpura(frecs, o) {
    o = o || {};
    const ctx = M.ctx();
    const g = ctx.createGain(); g.gain.value = o.vol == null ? 0.45 : o.vol;
    g.connect(M.salida);
    const ciclo = o.ciclo || 3.2;
    let siguiente = ctx.currentTime + 0.05, vivo = true, i = 0, id = 0;
    const sonando = [];
    function programar() {
      if (!vivo) return;
      while (siguiente < ctx.currentTime + 0.4) {
        const f = frecs[i % frecs.length];
        const src = ctx.createBufferSource();
        src.buffer = bufferCuerda(ctx, f, 5, 0.85);
        const gv = ctx.createGain(); gv.gain.value = i % frecs.length === 0 ? 0.9 : 0.7;
        src.connect(gv); gv.connect(g);
        src.start(siguiente);
        sonando.push(src);
        if (sonando.length > 8) sonando.shift();
        siguiente += ciclo / frecs.length;
        i++;
      }
      id = setTimeout(programar, 120);
    }
    programar();
    return {
      vol(v) { g.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
      parar() {
        vivo = false; clearTimeout(id);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        sonando.forEach(s => { try { s.stop(ctx.currentTime + 0.8); } catch (e) {} });
      }
    };
  }

  return { pulsar, sostener, tanpura };
})();
