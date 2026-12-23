/* movil.js — El metrónomo en el móvil de verdad.
   - Sigue sonando con la pantalla bloqueada o en otra app: controles en la pantalla de bloqueo
     y en la notificación (Media Session), con un audio silencioso que mantiene viva la sesión.
   - Deslizar arriba/abajo sobre el número de la velocidad para cambiarla.
   - En horizontal, el compás y los mandos caben en una pantalla (CSS) y se va al compás al girar.
   - Vibración opcional en los acentos (Android).
   - Lector de pantalla: anuncia el estado (empieza, para, palo, marcaje, velocidad), nunca cada golpe.
   - Pedal Bluetooth de pasar páginas: Av Pág empieza/para, Re Pág pasa al siguiente tramo. */
(function () {
  'use strict';
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const Motor = window.FlamencoMotor, M = window.FlamencoMarcajes || {};
  if (!Motor) return;
  const $ = s => document.querySelector(s);
  const App = window.MusicaApp || {};
  const GUARDADO = (App.prefijo || 'metronomo-flamenco') + ':movil';
  const BPM_LARGO = App.bpmLargo || 'golpes por minuto', BPM_CORTO = App.bpmCorto || 'golpes/min';
  const NOMBRE = App.nombre || 'Metrónomo';
  const pref = Object.assign({ vibrar: false }, JSON.parse(localStorage.getItem(GUARDADO) || '{}'));
  const guardar = () => localStorage.setItem(GUARDADO, JSON.stringify(pref));

  const nombrePalo = p => ((M.info && M.info[p]) || {}).nombre || p;
  const nombreMarcaje = e => { const m = (M[e.palo] || []).find(x => x.id === e.marcaje); return m ? m.nombre : (e.marcaje === '__editor' ? 'tu marcaje' : ''); };
  const alternar = () => { const b = $('#play'); if (b) b.click(); };
  function cambiarBpm(v) {
    const r = $('#bpm'); if (!r) return;
    r.value = Math.round(Math.max(+r.min, Math.min(+r.max, v)));
    r.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // Botones de la secuencia (si hay una en marcha)
  const botonSec = cls => { const b = document.querySelector('.sec-estado .' + cls); return b && !b.disabled ? b : null; };

  /* ---------- Lector de pantalla ---------- */
  const voz = document.createElement('div');
  voz.className = 'solo-lector'; voz.id = 'anuncio';
  voz.setAttribute('aria-live', 'polite'); voz.setAttribute('role', 'status');
  document.body.appendChild(voz);
  let ultimoAnuncio = '';
  function anunciar(t) {
    if (!t || t === ultimoAnuncio) return;
    ultimoAnuncio = t;
    voz.textContent = '';
    setTimeout(() => { voz.textContent = t; }, 60);   // vaciar y volver a escribir hace que se lea
  }
  const describir = e => `${nombrePalo(e.palo)}, ${nombreMarcaje(e)}, a ${Math.round(e.bpm)} ${BPM_LARGO}`;
  let visto = null, bpmT = 0;
  function vigilar(motivo) {
    const e = Motor.estado();
    const clave = { sonando: e.sonando, palo: e.palo, marcaje: e.marcaje, bpm: Math.round(e.bpm) };
    const antes = visto; visto = clave;
    if (!antes) return;
    if (antes.sonando !== clave.sonando) { anunciar(clave.sonando ? 'Sonando: ' + describir(e) : 'Parado'); return; }
    if (antes.palo !== clave.palo || antes.marcaje !== clave.marcaje) { anunciar((motivo === 'compas' ? 'Cambio: ' : '') + describir(e)); return; }
    if (antes.bpm !== clave.bpm) {
      clearTimeout(bpmT);
      bpmT = setTimeout(() => anunciar(Math.round(Motor.estado().bpm) + ' golpes por minuto'), 700);
    }
  }
  vigilar();
  Motor.on('compas', () => setTimeout(() => vigilar('compas'), 0));
  Motor.on('stop', () => setTimeout(vigilar, 0));
  document.addEventListener('click', () => setTimeout(vigilar, 30), true);
  document.addEventListener('input', () => setTimeout(vigilar, 30), true);
  document.addEventListener('keyup', () => setTimeout(vigilar, 30), true);

  /* ---------- Pantalla bloqueada: Media Session + audio silencioso ---------- */
  // Un <audio> en bucle, mudo de verdad (muestras a cero), hace que el sistema trate la página
  // como reproductor: mantiene el sonido con la pantalla apagada y enseña los controles.
  let silencio = null, nuestroPause = false;
  const ANDROID = /Android/i.test(navigator.userAgent);
  let desbloqueado = false;
  function crearSilencio() {
    const sr = 8000, seg = 10, n = sr * seg;
    const buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    txt(0, 'RIFF'); v.setUint32(4, 36 + n, true); txt(8, 'WAVE'); txt(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    txt(36, 'data'); v.setUint32(40, n, true);
    new Uint8Array(buf, 44).fill(128);   // 8 bits sin signo: 128 es silencio
    const a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
    a.loop = true; a.preload = 'auto';
    a.setAttribute('playsinline', '');
    a.addEventListener('pause', () => {
      // Si lo ha pausado el sistema (llamada, otra app de música), paramos el compás también
      if (!nuestroPause && Motor.estado().sonando && !document.hidden) Motor.stop();
      nuestroPause = false;
    });
    return a;
  }
  const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
  function metadatos() {
    if (!ms || !window.MediaMetadata) return;
    const e = Motor.estado();
    try {
      ms.metadata = new MediaMetadata({
        title: tr(`${nombrePalo(e.palo)} · ${Math.round(e.bpm)} ${BPM_CORTO}`),
        artist: tr(nombreMarcaje(e)) || tr(NOMBRE),
        album: NOMBRE,
        artwork: [
          { src: 'img/iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'img/iconos/icono-512.png', sizes: '512x512', type: 'image/png' }
        ]
      });
    } catch (err) { /* navegador sin soporte de carátula */ }
  }
  function alEmpezar() {
    // iPhone (Safari 17+): sesión de reproducción, suena aunque el interruptor de silencio esté puesto
    // (micro.js: con el micro abierto espera, porque Safari lo cortaría)
    if (window.SesionAudio) SesionAudio.reproducir();
    silencio = silencio || crearSilencio();
    if (!ANDROID || document.hidden) ponerSilencio();
    else if (!desbloqueado) {
      // Android: se desbloquea ahora (dentro del toque) y solo suena con la pantalla apagada.
      // Si suena con la página a la vista, el móvil manda TODO el sonido por la salida de música,
      // que va medio segundo tarde sin que el navegador lo sepa, y la luz se adelanta a los golpes.
      nuestroPause = true;
      silencio.play().then(() => { desbloqueado = true; nuestroPause = true; silencio.pause(); }).catch(() => { nuestroPause = false; });
    }
    if (ms) { ms.playbackState = 'playing'; metadatos(); }
  }
  function ponerSilencio() { if (silencio && silencio.paused) silencio.play().catch(() => {}); }
  function alParar() {
    if (silencio && !silencio.paused) { nuestroPause = true; silencio.pause(); }
    if (ms) ms.playbackState = 'paused';
  }
  // El motor no avisa al empezar: lo vemos en su primer paso programado o en el botón
  let sonabaAntes = false;
  function revisarSonando() {
    const s = Motor.estado().sonando;
    if (s && !sonabaAntes) alEmpezar();
    if (!s && sonabaAntes) alParar();
    sonabaAntes = s;
  }
  Motor.on('compas', () => setTimeout(() => { revisarSonando(); if (ms) metadatos(); }, 0));
  Motor.on('stop', () => setTimeout(revisarSonando, 0));
  document.addEventListener('click', () => setTimeout(revisarSonando, 50), true);
  if (ms) {
    const accion = (a, fn) => { try { ms.setActionHandler(a, fn); } catch (e) {} };
    accion('play', () => { if (!Motor.estado().sonando) alternar(); });
    accion('pause', () => { if (Motor.estado().sonando) alternar(); });
    accion('stop', () => { if (Motor.estado().sonando) alternar(); });
    accion('nexttrack', () => { const b = botonSec('sec-sig'); if (b) b.click(); else cambiarBpm(Motor.estado().bpm + 5); });
    accion('previoustrack', () => { const b = botonSec('sec-ant'); if (b) b.click(); else cambiarBpm(Motor.estado().bpm - 5); });
  }
  // Al volver a la página, si el sistema suspendió el audio, se reanuda
  document.addEventListener('visibilitychange', () => {
    if (!Motor.estado().sonando || !Motor.ctx) return;
    if (document.hidden) { if (ANDROID) ponerSilencio(); return; }
    if (Motor.ctx.state !== 'running') Motor.ctx.resume().catch(() => {});
    if (!ANDROID) ponerSilencio();
    else if (silencio && !silencio.paused) { nuestroPause = true; silencio.pause(); }
  });

  /* ---------- Pedal Bluetooth (envía Av Pág / Re Pág) ---------- */
  document.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.code === 'PageDown' || e.key === 'PageDown') { e.preventDefault(); alternar(); }
    else if (e.code === 'PageUp' || e.key === 'PageUp') {
      e.preventDefault();
      const b = botonSec('sec-sig'); if (b) b.click();
    }
  });

  /* ---------- Deslizar sobre la velocidad ---------- */
  const zona = $('.bpm');
  if (zona) {
    zona.classList.add('deslizable');
    zona.title = 'Desliza arriba o abajo para cambiar la velocidad';
    const pista = document.createElement('span');
    pista.className = 'pista-deslizar'; pista.setAttribute('aria-hidden', 'true'); pista.textContent = '↕ desliza';
    zona.appendChild(pista);
    let y0 = null, bpm0 = 0, id = null;
    zona.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      y0 = e.clientY; bpm0 = Motor.estado().bpm; id = e.pointerId;
      try { zona.setPointerCapture(id); } catch (err) {}
      zona.classList.add('arrastrando');
    });
    zona.addEventListener('pointermove', e => {
      if (y0 == null || e.pointerId !== id) return;
      const d = Math.round((y0 - e.clientY) / 6);   // 6 px por golpe/min
      if (d && Math.round(bpm0 + d) !== Math.round(Motor.estado().bpm)) cambiarBpm(bpm0 + d);
    });
    const soltar = () => { y0 = null; zona.classList.remove('arrastrando'); };
    zona.addEventListener('pointerup', soltar);
    zona.addEventListener('pointercancel', soltar);
  }

  /* ---------- Vibración en los acentos ---------- */
  const puedeVibrar = 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
  const opciones = $('.opciones-visual');
  if (puedeVibrar && opciones) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'vibrar';
    b.textContent = '📳 Vibrar en acentos';
    b.title = 'El móvil vibra en cada acento del compás (para notarlo en el bolsillo)';
    const pintar = () => b.setAttribute('aria-pressed', !!pref.vibrar);
    b.onclick = () => { pref.vibrar = !pref.vibrar; guardar(); pintar(); if (pref.vibrar) navigator.vibrate(30); };
    pintar();
    const ayuda = opciones.querySelector('.visual-ayuda');
    opciones.insertBefore(b, ayuda || null);
  }
  let pulsoAnt = null;
  Motor.on('paso', x => {
    if (!puedeVibrar || !pref.vibrar) return;
    if (x.pulso === pulsoAnt) return;
    pulsoAnt = x.pulso;
    const d = document.querySelectorAll('#pulsos .pulso')[x.pulso];
    if (d && d.classList.contains('fuerte')) navigator.vibrate(x.pulso === 0 ? 70 : 45);
  });
  Motor.on('stop', () => { pulsoAnt = null; });

  /* ---------- Horizontal: al girar el móvil, el compás ocupa la pantalla ---------- */
  const horizontal = matchMedia('(orientation: landscape) and (max-height: 520px)');
  const alGirar = () => {
    if (!horizontal.matches) return;
    const t = $('.tablao');
    if (t && Motor.estado().sonando) setTimeout(() => t.scrollIntoView({ block: 'start' }), 250);
  };
  if (horizontal.addEventListener) horizontal.addEventListener('change', alGirar);
})();
