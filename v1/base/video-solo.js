/*
 * video-solo.js — Grabarse en vídeo sin que suene nada de la app: la cámara y el micrófono (nivel 1, cualquier app).
 * Lo cargan al pulsar su botón las rutinas (rutina.js). Trae lo que falte: grabacion.js, camara.js y sus textos. Nada sale del aparato.
 *
 * window.VideoSolo:
 *   disponible()        si este navegador puede
 *   preparar() -> Promise<Grabacion>   trae los archivos (la cámara se abre con un toque; si ya están, no hay espera)
 *   grabar({nombre, datos, maxSeg, texto, alCerrar})   abre la cámara; al parar sale el panel de siempre y el vídeo queda en
 *                       «Mis grabaciones» con esos datos. alCerrar: al acabar, se haya grabado o no
 *   lista({titulo, nota, filtro(m)})   ventana con los vídeos que cumplan el filtro, y «Comparar vídeos» si hay dos o más
 */
(function () {
  'use strict';
  if (window.VideoSolo) return;
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/video-solo.js')).replace(/[^/]*$/, '');
  const LANG = (window.I18N && I18N.lang) || 'es';
  const guion = f => new Promise((ok, mal) => {
    const s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASE + f;
    s.onload = ok; s.onerror = () => { s.remove(); mal(new Error(f)); }; document.head.appendChild(s);
  });
  const disponible = () => !!(window.MediaRecorder && window.AudioContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  let trayendo = null;
  function preparar() {
    if (!trayendo) {
      const textos = c => (LANG === 'es' ? null : guion(c + '-i18n/' + LANG + '.js').catch(() => {}));
      trayendo = Promise.all([textos('grabacion'), textos('camara')])
        .then(() => window.Grabacion || guion('grabacion.js'))
        .then(() => window.Camara || guion('camara.js'))
        .then(() => window.Grabacion);
      trayendo.catch(() => { trayendo = null; });
    }
    return trayendo;
  }

  async function grabar(o) {
    const G = await preparar(), maxSeg = Math.min(o.maxSeg || G.MAX_SEG, G.MAX_SEG);
    let ctx = null, r = null, im = null, ctxIm = 0, hay = false;
    Camara.ventana({
      maxSeg,
      async empezar(v) {
        ctx = ctx || new AudioContext({ latencyHint: 'interactive' });   // dentro del toque
        const listo = ctx.resume();
        G.cargarVideo().then(V => V.mediabunny()).catch(() => {});   // para tenerlo a mano al acabar
        let flujo = null;
        try {
          flujo = await G.microfono();
          await listo;
          if (!(await v.esperar())) { flujo.getTracks().forEach(t => t.stop()); return; }
          r = await G.grabar({ ctx, flujo, maxSeg, alLimite: () => v.parar() });
          flujo = null;   // desde aquí lo apaga la grabación
          if (v.cerrada) { r.cancelar(); r = null; return; }
          im = await Camara.grabar(v.flujo, r.flujo);
          ctxIm = ctx.currentTime;
          if (v.cerrada) { im.parar(); r.cancelar(); r = null; return; }
          v.grabando(() => (r ? r.segundos() : 0));
        } catch (e) {
          if (flujo) flujo.getTracks().forEach(t => t.stop());
          if (r) { r.cancelar(); r = null; }
          throw e;
        }
      },
      async parar() {
        const g = r; r = null;
        const blob = await im.parar(), toma = await g.parar(0), sr = toma.sr;
        if (!blob.size || toma.mic.length < 0.5 * sr) return;
        await G.cargarVideo().catch(() => {});
        const c = await Camara.cuadrar(blob, toma, ctxIm - toma.inicio);
        // el sonido empieza y acaba con la imagen
        const n = Math.max(0, Math.min(toma.mic.length >> 1, Math.round(c.t0 * sr)));
        const fin = c.dur ? Math.max(n, Math.round((c.t0 + c.dur / c.rate) * sr)) : toma.mic.length;
        const pcm = toma.mic.slice(n, fin);
        // en el móvil el micro entra flojo: se sube como en las demás grabaciones
        let pico = 0; for (let i = 0; i < pcm.length; i++) pico = Math.max(pico, Math.abs(pcm[i]));
        if (pico > 0.001) { const s = Math.min(8, 0.9 / pico); for (let i = 0; i < pcm.length; i++) pcm[i] *= s; }
        hay = true;
        // con la pantalla de la cámara ya cerrada
        setTimeout(() => G.panel({ sr, fuente: pcm, mic: null, latencia: 0 }, {
          nueva: true, nombre: o.nombre, datos: o.datos, texto: o.texto, alCerrar: o.alCerrar, imagen: { blob, t0: c.t0 - n / sr, rate: c.rate }
        }), 0);
      },
      alCerrar() {
        if (r) { r.cancelar(); r = null; }
        if (ctx) ctx.close().catch(() => {});
        if (!hay && o.alCerrar) o.alCerrar();
      }
    });
  }

  async function lista(o) {
    const G = await preparar(), d = G.dialogo('gr-mis', '<h2></h2><div></div><button type="submit" class="gr-suave"></button>');
    d.querySelector('h2').textContent = o.titulo;
    d.querySelector('button').textContent = window.I18N ? I18N.t('Listo') : 'Listo';
    d.addEventListener('close', () => G.callar());
    G.lista(d.querySelector('div'), { filtro: o.filtro, nota: o.nota, texto: o.texto });
  }

  window.VideoSolo = { disponible, preparar, grabar, lista };
})();
