/*
 * video-solo.js — Grabarse en vídeo sin que suene nada de la app: la cámara y el micrófono (nivel 1, cualquier app).
 * Lo cargan al pulsar su botón las rutinas (rutina.js) y el escenario de Directo. Trae lo que falte: grabacion.js, camara.js y sus textos. Nada sale del aparato.
 *
 * window.VideoSolo:
 *   disponible()        si este navegador puede
 *   preparar() -> Promise<Grabacion>   trae los archivos (la cámara se abre con un toque; si ya están, no hay espera)
 *   grabar({nombre, datos, maxSeg, texto, alCerrar}) -> Promise<v>   abre la cámara; al parar sale el panel de siempre y el vídeo queda en
 *                       «Mis grabaciones» con esos datos. alCerrar: al acabar, se haya grabado o no
 *     Para seguir usando la app mientras (Directo): mini y en (camara.js); ctx y fuente (AudioNode): lo que suena en la app, que se
 *     mezcla con el micro; alGrabar(segundos): ha empezado; alGuardar(id | null, error): no sale el panel, se guarda solo
 *     (null: era demasiado corto). nombre y datos pueden ser funciones: se miran al empezar a grabar. v.parar() lo para
 *   lista({titulo, nota, filtro(m), extras})   ventana con los vídeos que cumplan el filtro, y «Comparar vídeos» si hay dos o más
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
    let ctx = o.ctx || null, r = null, im = null, ctxIm = 0, hay = false, nombre = '', datos = null;
    const de = x => (typeof x === 'function' ? x() : x);
    function entregar(toma, imagen) {
      hay = true;
      if (o.alGuardar) G.guardarVideo(toma, { nombre, datos, imagen }).then(id => o.alGuardar(id), e => { console.warn('VideoSolo:', e); o.alGuardar(null, e); });
      // con la pantalla de la cámara ya cerrada
      else setTimeout(() => G.panel(toma, { nueva: true, nombre, datos, texto: o.texto, alCerrar: o.alCerrar, imagen }), 0);
    }
    return Camara.ventana({
      maxSeg, mini: o.mini, en: o.en,
      async empezar(v) {
        ctx = ctx || new AudioContext({ latencyHint: 'interactive' });   // dentro del toque
        const listo = ctx.resume();
        G.cargarVideo().then(V => V.mediabunny()).catch(() => {});   // para tenerlo a mano al acabar
        let flujo = null;
        try {
          flujo = await G.microfono();
          await listo;
          if (!(await v.esperar())) { flujo.getTracks().forEach(t => t.stop()); return; }
          r = await G.grabar({ ctx, fuente: o.fuente, flujo, maxSeg, alLimite: () => v.parar() });
          flujo = null;   // desde aquí lo apaga la grabación
          if (v.cerrada) { r.cancelar(); r = null; return; }
          im = await Camara.grabar(v.flujo, r.flujo);
          ctxIm = ctx.currentTime;
          if (v.cerrada) { im.parar(); r.cancelar(); r = null; return; }
          nombre = de(o.nombre); datos = de(o.datos);
          const segundos = () => (r ? r.segundos() : 0);
          v.grabando(segundos);
          if (o.alGrabar) o.alGrabar(segundos);
        } catch (e) {
          if (flujo) flujo.getTracks().forEach(t => t.stop());
          if (r) { r.cancelar(); r = null; }
          throw e;
        }
      },
      async parar() {
        const g = r; r = null;
        const lat = o.fuente ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0;
        const blob = await im.parar(), toma = await g.parar(lat), sr = toma.sr;
        if (!blob.size || toma.mic.length < 0.5 * sr) { if (o.alGuardar) o.alGuardar(null); return; }
        await G.cargarVideo().catch(() => {});
        const c = await Camara.cuadrar(blob, toma, ctxIm - toma.inicio);
        // el sonido empieza y acaba con la imagen
        const suyo = o.fuente ? toma.latencia : 0;   // lo que va tarde el micro respecto a lo que suena
        const n = Math.max(0, Math.min(toma.mic.length >> 1, Math.round((c.t0 - suyo) * sr)));
        const fin = c.dur ? Math.max(n, Math.round((c.t0 + c.dur / c.rate - suyo) * sr)) : toma.mic.length;
        const imagen = { blob, t0: c.t0 - n / sr, rate: c.rate };
        if (o.fuente) {
          toma.fuente = toma.fuente.subarray(n, fin); toma.mic = toma.mic.subarray(n);
          return entregar(toma, imagen);
        }
        const pcm = toma.mic.slice(n, fin);
        // en el móvil el micro entra flojo: se sube como en las demás grabaciones
        let pico = 0; for (let i = 0; i < pcm.length; i++) pico = Math.max(pico, Math.abs(pcm[i]));
        if (pico > 0.001) { const s = Math.min(8, 0.9 / pico); for (let i = 0; i < pcm.length; i++) pcm[i] *= s; }
        return entregar({ sr, fuente: pcm, mic: null, latencia: 0 }, imagen);
      },
      alCerrar() {
        if (r) { r.cancelar(); r = null; }
        if (ctx && !o.ctx) ctx.close().catch(() => {});
        if ((!hay || o.alGuardar) && o.alCerrar) o.alCerrar();   // con el panel, avisa él al cerrarse
      }
    });
  }

  async function lista(o) {
    const G = await preparar(), d = G.dialogo('gr-mis', '<h2></h2><div></div><button type="submit" class="gr-suave"></button>');
    d.querySelector('h2').textContent = o.titulo;
    d.querySelector('button').textContent = window.I18N ? I18N.t('Listo') : 'Listo';
    d.addEventListener('close', () => G.callar());
    G.lista(d.querySelector('div'), { filtro: o.filtro, nota: o.nota, texto: o.texto, extras: o.extras });
  }

  window.VideoSolo = { disponible, preparar, grabar, lista };
})();
