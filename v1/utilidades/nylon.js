/*
 * nylon.js — Nivel 2 «utilidades» (necesita nucleo.js; sintes.js si se quiere respaldo): guitarra española
 * con muestras reales de cuerdas de nailon (FluidR3_GM, CC BY 3.0, en v1/utilidades/nylon/<midi>.mp3,
 * una cada 3 semitonos, afinadas al vuelo con playbackRate).
 *
 * Nylon.pulsar(midi, {t, vol, dur, destino}) -> {parar()}   una cuerda pulsada
 * Nylon.cargar()                                         -> Promise (empieza sola con el primer toque)
 * Nylon.archivos                                         direcciones de las muestras (para guardarlas sin conexión)
 * Mientras cargan (o si fallan) suena la cuerda sintética de Sintes, para que nunca se quede mudo.
 * Si está cargado, Acordes.tocar() lo usa solo (Lito, 20-dic: «prefiero cuerdas de guitarra española»).
 */
window.Nylon = (function () {
  'use strict';
  const M = window.Musica;
  const RAIZ = (document.currentScript && document.currentScript.src || '/musica-comun/v1/utilidades/nylon.js').replace(/nylon\.js(\?.*)?$/, 'nylon/');
  const MUESTRAS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79, 82, 85, 88];
  const bufs = {};
  let cargando = null, ctxCarga = null;

  function recortar(ctx, b) {                      // quita el silencio del principio y deja el pico en 1
    const d = b.getChannelData(0);
    let pico = 0; for (let i = 0; i < d.length; i++) pico = Math.max(pico, Math.abs(d[i]));
    let i0 = 0; while (i0 < d.length && Math.abs(d[i0]) < pico * 0.02) i0++;
    i0 = Math.max(0, i0 - 48);
    const n = d.length - i0, out = ctx.createBuffer(1, n, b.sampleRate), o = out.getChannelData(0);
    for (let i = 0; i < n; i++) o[i] = d[i + i0] / (pico || 1);
    return out;
  }
  function cargar() {
    const ctx = M.ctx();
    if (cargando && ctxCarga === ctx) return cargando;
    ctxCarga = ctx;
    cargando = Promise.all(MUESTRAS.map(m => fetch(RAIZ + m + '.mp3')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => new Promise((ok, mal) => ctx.decodeAudioData(ab, ok, mal)))
      .then(b => { bufs[m] = recortar(ctx, b); })
      .catch(() => {})));
    return cargando;
  }
  // al primer toque en la página empieza a cargar (el audio solo puede arrancar con un gesto)
  addEventListener('pointerdown', function primero() { removeEventListener('pointerdown', primero, true); try { cargar(); } catch (e) {} }, true);

  function pulsar(m, o) {
    o = o || {};
    const ctx = M.ctx();
    cargar();
    let s = null;
    for (const k of MUESTRAS) if (bufs[k] && (s == null || Math.abs(k - m) < Math.abs(s - m))) s = k;
    const vol = o.vol == null ? 0.42 : o.vol, dur = o.dur || 2.6;
    if (s == null || Math.abs(s - m) > 6) {
      if (!window.Sintes) return { parar() {} };
      return Sintes.pulsar(M.notas.frec(m, 440), { t: o.t, vol, dur, brillo: o.brillo || 0.6, destino: o.destino });
    }
    const t = o.t || ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = bufs[s];
    src.playbackRate.value = Math.pow(2, (m - s) / 12);
    const g = ctx.createGain();
    const v = vol * 0.95;
    g.gain.setValueAtTime(v, t);
    g.gain.setValueAtTime(v, t + Math.max(0.05, dur - 0.35));
    g.gain.setTargetAtTime(0, t + Math.max(0.05, dur - 0.35), 0.1);
    src.connect(g); g.connect(o.destino || M.salida);
    src.start(t); src.stop(t + dur + 0.4);
    return { parar() { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); src.stop(ctx.currentTime + 0.2); } catch (e) {} } };
  }
  return { pulsar, cargar, archivos: MUESTRAS.map(m => RAIZ + m + '.mp3'), get listo() { return MUESTRAS.every(k => bufs[k]); } };
})();
