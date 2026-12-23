/*
 * movil.js — Que lo que suena siga sonando con la pantalla bloqueada (bordón, reproductor…).
 * Un <audio> silencioso en bucle hace que el sistema trate la página como reproductor
 * (Media Session con controles en la pantalla de bloqueo). Lo comparte cualquier utilidad:
 *   Movil.sonando(true, 'Bordón La3')   Movil.sonando(false)
 * Pausa/Stop desde la pantalla de bloqueo emiten 'parar-todo'.
 * Android: el audio silencioso solo suena con la pantalla apagada (con la página a la vista,
 * Android mandaría todo el sonido por la salida de música, con medio segundo de retraso).
 * Nivel 1 (todas las apps). Necesita nucleo.js. Los metrónomos usan aún v1/metronomo/movil.js.
 */
(function () {
  'use strict';
  const M = window.Musica;
  let silencio = null, nuestro = false, activo = false;
  const ANDROID = /Android/i.test(navigator.userAgent);
  let desbloqueado = false;
  function ponerSilencio() { if (silencio && silencio.paused) silencio.play().catch(() => {}); }
  function quitarSilencio() { if (silencio && !silencio.paused) { nuestro = true; silencio.pause(); } }
  const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;

  function crear() {
    const sr = 8000, n = sr * 10;
    const buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const txt = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    txt(0, 'RIFF'); v.setUint32(4, 36 + n, true); txt(8, 'WAVE'); txt(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    txt(36, 'data'); v.setUint32(40, n, true);
    new Uint8Array(buf, 44).fill(128);
    const a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
    a.loop = true; a.setAttribute('playsinline', '');
    a.addEventListener('pause', () => { if (!nuestro && activo && !document.hidden) M.emitir('parar-todo'); nuestro = false; });
    return a;
  }

  window.Movil = {
    sonando(si, titulo) {
      activo = !!si;
      if (si) {
        if (window.SesionAudio) SesionAudio.reproducir();   // iPhone: suena aunque esté en silencio (ver micro.js)
        silencio = silencio || crear();
        if (!ANDROID || document.hidden) ponerSilencio();
        else if (!desbloqueado) {   // se desbloquea dentro del toque y se para: sonará al apagar la pantalla
          nuestro = true;
          silencio.play().then(() => { desbloqueado = true; quitarSilencio(); }).catch(() => { nuestro = false; });
        }
        if (ms) {
          ms.playbackState = 'playing';
          try {
            ms.metadata = new MediaMetadata({
              title: (window.I18N ? I18N.t(titulo || '') : titulo) || M.APP.nombre,
              artist: M.APP.nombre,
              artwork: [{ src: 'img/iconos/icono-192.png', sizes: '192x192', type: 'image/png' }, { src: 'img/iconos/icono-512.png', sizes: '512x512', type: 'image/png' }]
            });
          } catch (e) {}
        }
      } else {
        quitarSilencio();
        if (ms) ms.playbackState = 'paused';
      }
    }
  };
  if (ms) ['pause', 'stop'].forEach(a => { try { ms.setActionHandler(a, () => M.emitir('parar-todo')); } catch (e) {} });
  M.on('parar-todo', () => M.emitir('bordon:parar'));
  document.addEventListener('visibilitychange', () => {
    if (!activo) return;
    if (document.hidden) { if (ANDROID) ponerSilencio(); return; }
    const c = M.ctx(); if (c.state !== 'running') c.resume().catch(() => {});
    if (ANDROID) quitarSilencio(); else ponerSilencio();
  });
})();
