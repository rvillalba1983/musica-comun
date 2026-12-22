/*
 * camara.js — Grabarse en vídeo mientras suena la app (nivel 1). Lo carga quien lo usa al pulsar su botón (grabar.js de los
 * metrónomos). El sonido se graba como siempre (grabacion.js, por Web Audio); aquí solo la imagen, y se juntan al final (video.js).
 * Nada sale del aparato.
 *
 * window.Camara:
 *   ventana(o) -> v      pantalla con la cámara, antes y durante la grabación
 *     o.maxSeg, o.empezar(v), o.parar(v), o.alCerrar()
 *     o.capa: {titulo, vistas: [{id, nombre}], vista, pintar(ctx, w, h), alCambiar(vista)}   algo dibujado encima de la imagen, con un botón
 *        por vista (pulsar el encendido lo quita: vista ''); al vídeo lo pone quien lo monta. v.repintar() lo vuelve a dibujar
 *     o.en: elemento donde se pone (de serie, la página); o.mini: al empezar a grabar se queda en un recuadro pequeño y se puede seguir
 *        usando la app (tocarlo lo esconde y lo saca; se para desde fuera con v.parar()). Con mini, el botón atrás es cosa de quien lo abre
 *     v: flujo (MediaStream de la cámara), estado(texto) mientras se prepara, grabando(segundos()) enciende el reloj, pulso(n) enseña el
 *        número del tiempo, cerrar(). Si la persona se va a otra app grabando, se para y se guarda lo que haya.
 *   grabar(flujo, micro) -> Promise<{parar() -> Promise<Blob>, empezo}>   graba la imagen, con el sonido del micro dentro solo para
 *        poder cuadrarla; se cumple cuando ya está grabando (empezo: performance.now() de ese momento)
 *   cuadrar(imagen, toma, previsto) -> Promise<{t0, rate, dur}>   en qué segundo de toma.mic empieza la imagen y a qué velocidad va
 *        respecto a él. Se busca el mismo sonido en los dos sitios (al principio y al final), así no dependen de los relojes de la
 *        cámara y del audio. Si no se encuentra, vale `previsto`.
 *   Guarda en el aparato la calidad (480 o 720), la cámara y la cuenta atrás: 'musica-comun:camara'.
 */
(function () {
  'use strict';
  if (window.Camara) return;
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const G = window.Grabacion;
  const AJ = 'musica-comun:camara';
  const leer = () => { try { return JSON.parse(localStorage.getItem(AJ)) || {}; } catch (e) { return {}; } };
  const guardar = o => { try { localStorage.setItem(AJ, JSON.stringify(Object.assign(leer(), o))); } catch (e) {} };
  const ERROR = 'No se ha podido encender la cámara. Cierra otras apps que la estén usando y prueba otra vez.';

  const CSS = `
.cam{position:fixed;inset:0;z-index:2147480000;display:flex;flex-direction:column;background:#000;color:#fff;font:inherit}
.cam [hidden]{display:none!important}
.cam-marco{position:relative;flex:1;min-height:0}
.cam video,.cam canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.cam-vistas{display:inline-flex;gap:8px}
.cam-op[aria-pressed=true]{background:#fff;color:#000}
.cam.vuelta video{transform:scaleX(-1)}
.cam-arriba{position:absolute;top:max(12px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));display:flex;justify-content:flex-end;align-items:center;gap:10px;direction:ltr;pointer-events:none}
.cam-arriba>*{pointer-events:auto}
.cam-reloj{padding:8px 16px;border-radius:999px;background:#c62020;font-weight:700;font-variant-numeric:tabular-nums}
.cam button{font:inherit;font-weight:700;color:#fff;cursor:pointer;touch-action:manipulation}
.cam-cerrar,.cam-op{min-height:48px;min-width:48px;padding:0 16px;border:2px solid #fff;border-radius:999px;background:rgba(0,0,0,.7);display:inline-flex;align-items:center;justify-content:center;gap:6px}
.cam-cerrar{margin-inline-start:auto}
.cam-op svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cam-nota{margin:0 auto;padding:10px 16px;max-width:52ch;text-align:center;font-size:.92rem;line-height:1.4}
.cam-abajo{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;padding:10px 12px max(16px,env(safe-area-inset-bottom))}
.cam-rec{min-height:60px;padding:0 28px;border:3px solid #fff;border-radius:999px;background:#c62020;font-size:1.1rem}
.cam-rec:disabled{opacity:.6}
.cam-cuenta{position:absolute;inset:0;display:grid;place-items:center;font-size:min(40vw,40vh);font-weight:800;text-shadow:0 0 24px #000;pointer-events:none}
.cam-pulso{min-width:2ch;font-size:2.6rem;line-height:1;font-weight:800;text-align:center;font-variant-numeric:tabular-nums}
.cam-pulso.uno{color:#ffc93c}
.cam.mini{inset:auto;top:var(--cam-mini-top,72px);right:8px;width:min(26vw,24vh,150px);border-radius:10px;overflow:hidden;box-shadow:0 0 0 2px #c62020,0 4px 16px rgba(0,0,0,.5);cursor:pointer}
.cam.mini .cam-arriba,.cam.mini .cam-nota,.cam.mini .cam-abajo,.cam.mini .cam-cuenta{display:none}
.cam.mini .cam-marco{flex:none}
.cam.mini video{position:static;display:block;height:auto}
.cam.mini canvas{display:none}
.cam.mini.oculta{width:18px;height:18px;border-radius:50%;background:#c62020}
.cam.mini.oculta .cam-marco{visibility:hidden}
.cam.mini::after{content:'';position:absolute;inset:-14px}
@media (orientation:landscape) and (max-height:520px){.cam-nota{padding:4px 12px;font-size:.85rem}.cam-abajo{padding-top:4px;padding-bottom:max(8px,env(safe-area-inset-bottom))}.cam-rec{min-height:48px}}
.gr-aviso{z-index:2147483000!important}`;
  const CAMBIAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><path d="M9 14a3 3 0 0 1 5.4-1.8M15 13a3 3 0 0 1-5.4 1.8"/></svg>';

  // ---------- pantalla ----------
  function ventana(o) {
    if (!document.getElementById('cam-css')) { const s = document.createElement('style'); s.id = 'cam-css'; s.textContent = CSS; document.head.appendChild(s); }
    const aj = leer(), caja = document.createElement('div');
    let alto = aj.alto === 720 ? 720 : 480, lado = aj.lado === 'environment' ? 'environment' : 'user', espera = [0, 5, 10].includes(aj.espera) ? aj.espera : 0;
    let aparato = null, camaras = [], vez = 0, fase = 'lista', cerrada = false, reloj = 0, luz = 0, cuenta = null, pantalla = null;
    const foco = document.activeElement;
    caja.className = 'cam'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('translate', 'no');
    caja.setAttribute('aria-label', tr('Grabar en vídeo'));
    caja.innerHTML = `<div class="cam-marco"><video autoplay muted playsinline></video><canvas aria-hidden="true" hidden></canvas></div>
      <div class="cam-cuenta" aria-live="assertive" hidden></div>
      <div class="cam-arriba"><button type="button" class="cam-cerrar">✕ <span></span></button></div>
      <p class="cam-nota" role="status"></p>
      <div class="cam-abajo"><button type="button" class="cam-op cam-lado">${CAMBIAR}</button><button type="button" class="cam-op cam-alto"></button>
        <button type="button" class="cam-op cam-espera"></button><span class="cam-vistas" role="group" hidden></span><span class="cam-reloj" hidden></span><span class="cam-pulso" aria-hidden="true" hidden></span><button type="button" class="cam-rec"></button></div>`;
    const $ = s => caja.querySelector(s), video = $('video'), rec = $('.cam-rec');
    video.muted = true;
    $('.cam-cerrar span').textContent = tr('Cerrar');
    $('.cam-lado').title = tr('Cambiar de cámara'); $('.cam-lado').setAttribute('aria-label', tr('Cambiar de cámara'));
    $('.cam-espera').title = tr('Cuenta atrás antes de grabar');
    const v = { flujo: null, estado, grabando, pulso, cerrar, repintar };
    // la capa de encima, del tamaño de la imagen: se ve donde quedará en el vídeo
    const capa = o.capa, lienzo = $('canvas');
    function repintar() {
      lienzo.hidden = !(capa && capa.vista && v.flujo && video.videoWidth);
      if (lienzo.hidden) return;
      if (lienzo.width !== video.videoWidth || lienzo.height !== video.videoHeight) { lienzo.width = video.videoWidth; lienzo.height = video.videoHeight; }
      const c = lienzo.getContext('2d');
      c.clearRect(0, 0, lienzo.width, lienzo.height); capa.pintar(c, lienzo.width, lienzo.height);
    }
    video.addEventListener('resize', repintar); video.addEventListener('loadeddata', repintar);
    if (capa) {
      $('.cam-vistas').setAttribute('aria-label', capa.titulo);
      capa.vistas.forEach(x => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'cam-op'; b.dataset.vista = x.id; b.textContent = x.nombre; b.title = capa.titulo + ': ' + x.nombre;
        b.onclick = () => { capa.vista = capa.vista === x.id ? '' : x.id; if (capa.alCambiar) capa.alCambiar(capa.vista); pintar(); };
        $('.cam-vistas').append(b);
      });
    }

    function pintar() {
      const quieta = fase === 'lista';
      caja.classList.toggle('vuelta', lado === 'user');   // como un espejo; en el vídeo sale del derecho
      $('.cam-lado').hidden = !quieta || camaras.length < 2; $('.cam-alto').hidden = $('.cam-espera').hidden = !quieta;
      $('.cam-vistas').hidden = !quieta || !capa;
      caja.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === capa.vista)));
      $('.cam-alto').textContent = alto + 'p';
      $('.cam-espera').textContent = '⏱ ' + espera + ' s';
      $('.cam-espera').setAttribute('aria-label', tr('Cuenta atrás antes de grabar') + ': ' + espera + ' s');
      $('.cam-cerrar').hidden = fase === 'grabando' || fase === 'guardando';
      $('.cam-reloj').hidden = fase !== 'grabando'; $('.cam-pulso').hidden = fase !== 'grabando' || !!(capa && capa.vista);
      repintar();
      rec.disabled = !v.flujo || fase === 'preparando' || fase === 'guardando';
      if (fase === 'lista') rec.textContent = '● ' + tr('Grabar');
      if (fase === 'grabando') rec.textContent = '■ ' + tr('Parar');
    }
    const decir = t => { $('.cam-nota').textContent = tr(t || ''); };
    function apagar() { vez++; if (v.flujo) v.flujo.getTracks().forEach(t => { t.onended = null; t.stop(); }); v.flujo = null; video.srcObject = null; }
    async function encender() {
      apagar(); pintar();
      const esta = vez, c = { width: { ideal: alto === 720 ? 1280 : 854 }, height: { ideal: alto }, frameRate: { ideal: 30, max: 30 } };
      if (aparato) c.deviceId = { exact: aparato }; else c.facingMode = lado;
      let f;
      try { f = await navigator.mediaDevices.getUserMedia({ video: c, audio: false }); }
      catch (e) {
        if (esta !== vez) return;
        const n = e && e.name;
        decir(n === 'NotAllowedError' || n === 'SecurityError' ? 'No hay permiso para la cámara. Actívalo en los ajustes del navegador para esta web.' : n === 'NotFoundError' ? 'No se encuentra ninguna cámara.' : ERROR);
        return;
      }
      if (esta !== vez) { f.getTracks().forEach(t => t.stop()); return; }
      const p = f.getVideoTracks()[0], s = p.getSettings ? p.getSettings() : {};
      v.flujo = f; v.lado = s.facingMode;
      lado = s.facingMode === 'environment' ? 'environment' : 'user';
      p.onended = () => { if (fase === 'grabando') parar(); else if (fase === 'lista') { apagar(); decir(ERROR); pintar(); } };
      video.srcObject = f; video.play().catch(() => {});
      decir('El vídeo se queda en tu aparato. Si grabas a otras personas, pídeles permiso.');
      pintar();
      camaras = await navigator.mediaDevices.enumerateDevices().then(l => l.filter(d => d.kind === 'videoinput'), () => []);
      pintar();
    }
    function estado(t) { rec.textContent = t; }
    function pulso(n) {
      const e = $('.cam-pulso'); e.textContent = n; e.classList.toggle('uno', n === 1);
      e.style.opacity = 1; clearTimeout(luz); luz = setTimeout(() => { e.style.opacity = 0.35; }, 140);
    }
    function grabando(segundos) {
      fase = 'grabando'; decir(''); pintar();
      if (o.mini) encoger();
      let queda = false;
      const ver = () => {
        const s = segundos();
        $('.cam-reloj').textContent = G.mmss(s) + (o.maxSeg ? ' / ' + G.mmss(o.maxSeg) : '');
        if (o.maxSeg && !queda && s >= o.maxSeg - 30) { queda = true; decir('Queda medio minuto'); }
      };
      ver(); clearInterval(reloj); reloj = setInterval(ver, 250);
    }
    function encoger() {
      caja.classList.add('mini'); caja.removeAttribute('aria-modal'); caja.setAttribute('role', 'button'); caja.tabIndex = -1;
      caja.onclick = () => caja.classList.toggle('oculta');
      document.documentElement.style.overflow = desborde;
      if (foco && foco.focus) try { foco.focus({ preventScroll: true }); } catch (e) {}
    }
    // cuenta atrás en pantalla; se puede cerrar mientras
    const esperar = s => new Promise(ok => {
      const e = $('.cam-cuenta'); let n = s;
      const paso = () => { if (cerrada || n <= 0) { e.hidden = true; clearInterval(cuenta); ok(!cerrada); return; } e.hidden = false; e.textContent = n--; };
      cuenta = setInterval(paso, 1000); paso();
    });
    v.esperar = () => esperar(espera);
    async function empezar() {
      fase = 'preparando'; pintar(); rec.textContent = '…';
      // que al girar el móvil no cambie el tamaño a mitad del vídeo
      try {
        if (!o.mini && caja.requestFullscreen && matchMedia('(pointer: coarse)').matches) {
          caja.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock(screen.orientation.type)).catch(() => {});
        }
      } catch (e) {}
      try {
        if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (cerrada) w.release(); else pantalla = w; }, () => {});
        await o.empezar(v);
      } catch (e) {
        if (cerrada) return;
        fase = 'lista'; pintar(); decir((e && e.message) || String(e));
      }
    }
    async function parar() {
      if (fase !== 'grabando') return;
      fase = 'guardando'; clearInterval(reloj); rec.textContent = '…'; pintar();
      try { await o.parar(v); } catch (e) { console.error(e); } finally { cerrar(); }
    }
    v.parar = parar;
    function cerrar() {
      if (cerrada) return;
      cerrada = true; v.cerrada = true; clearInterval(reloj); clearTimeout(luz); apagar();
      if (pantalla) pantalla.release().catch(() => {});
      document.removeEventListener('visibilitychange', alOcultar);
      if (document.fullscreenElement === caja) document.exitFullscreen().catch(() => {});
      caja.remove(); document.documentElement.style.overflow = desborde;
      if (!o.mini && history.state && history.state.camara) history.back();
      removeEventListener('popstate', alAtras);
      if (foco && foco.focus) try { foco.focus({ preventScroll: true }); } catch (e) {}
      if (o.alCerrar) o.alCerrar();
    }
    function alOcultar() {
      if (document.hidden) { if (fase === 'grabando') parar(); else if (fase === 'lista') { apagar(); pintar(); } }
      else if (fase === 'lista') encender();
    }
    // el botón atrás del móvil: grabando, para y guarda; si no, cierra
    function alAtras() { if (fase === 'grabando') parar(); else if (fase !== 'guardando') cerrar(); }

    rec.onclick = () => (fase === 'grabando' ? parar() : empezar());
    $('.cam-cerrar').onclick = cerrar;
    $('.cam-alto').onclick = () => { alto = alto === 480 ? 720 : 480; guardar({ alto }); encender(); };
    $('.cam-espera').onclick = () => { espera = { 0: 5, 5: 10, 10: 0 }[espera]; guardar({ espera }); pintar(); };
    $('.cam-lado').onclick = () => {
      const s = v.flujo ? v.flujo.getVideoTracks()[0].getSettings() : {};
      if (s.facingMode) { lado = lado === 'user' ? 'environment' : 'user'; aparato = null; guardar({ lado }); }
      else { const i = camaras.findIndex(c => c.deviceId === s.deviceId); aparato = (camaras[(i + 1) % camaras.length] || {}).deviceId || null; }
      encender();
    };
    caja.addEventListener('keydown', e => {
      if (caja.classList.contains('mini')) return;
      e.stopPropagation();   // las teclas de la app (espacio, flechas) no llegan
      if (e.key === 'Escape') alAtras();
      if (e.key !== 'Tab') return;
      const f = [...caja.querySelectorAll('button:not([disabled])')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    document.addEventListener('visibilitychange', alOcultar);
    if (!o.mini) { history.pushState({ camara: true }, ''); addEventListener('popstate', alAtras); }
    const desborde = document.documentElement.style.overflow;
    (o.en || document.body).appendChild(caja); document.documentElement.style.overflow = 'hidden';
    pintar(); $('.cam-cerrar').focus({ preventScroll: true });
    encender();
    return v;
  }

  // ---------- grabar la imagen ----------
  // MP4 con H.264 si se puede: la imagen se copia luego tal cual, sin volver a codificarla
  const TIPOS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  async function grabar(flujo, micro) {
    const tipo = TIPOS.find(t => MediaRecorder.isTypeSupported(t));
    const pv = flujo.getVideoTracks()[0], pa = micro && micro.getAudioTracks()[0] ? micro.getAudioTracks()[0].clone() : null;
    const s = pv.getSettings ? pv.getSettings() : {}, grande = Math.min(s.width || 854, s.height || 480) > 500;
    const mr = new MediaRecorder(new MediaStream(pa ? [pv, pa] : [pv]), { mimeType: tipo, videoBitsPerSecond: grande ? 2.5e6 : 1.2e6, audioBitsPerSecond: 64000 });
    const trozos = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) trozos.push(e.data); };
    const fin = new Promise(ok => { mr.onstop = ok; });
    mr.onerror = e => console.warn('Camara:', e.error || e);
    await new Promise((ok, mal) => {
      const t = setTimeout(() => mal(new Error(tr(ERROR))), 5000);
      mr.onstart = () => { clearTimeout(t); ok(); };
      mr.start(1000);
    }).catch(e => { if (pa) pa.stop(); try { mr.stop(); } catch (x) {} throw e; });
    return {
      empezo: performance.now(),
      async parar() {
        if (mr.state !== 'inactive') mr.stop();
        await Promise.race([fin, new Promise(ok => setTimeout(ok, 4000))]);
        if (pa) pa.stop();
        return new Blob(trozos, { type: (mr.mimeType || tipo || 'video/mp4').split(';')[0] });
      }
    };
  }

  // ---------- cuadrar imagen y sonido ----------
  const SR = 4000;
  // baja a 4 kHz (media de cada tramo) y se queda con los cambios: pesan más los golpes que el ruido grave
  function reducir(x, sr, desde, n) {
    const y = new Float32Array(n), k = sr / SR;
    let ant = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.round((desde + i) * k), b = Math.round((desde + i + 1) * k);
      let s = 0;
      for (let j = Math.max(0, a); j < b && j < x.length; j++) s += x[j];
      s /= b - a; y[i] = s - ant; ant = s;
    }
    return y;
  }
  // el trozo de `pieza` (4 kHz) en mic, a ±margen segundos de donde se espera -> segundo de mic, o null si no se reconoce
  function buscar(pieza, mic, sr, espera, margen) {
    const n = pieza.length, K = Math.round(2 * margen * SR), y = reducir(mic, sr, Math.round((espera - margen) * SR), n + K);
    let ex = 0, ey = 0, mejor = 0, k = -1;
    for (let i = 0; i < n; i++) { ex += pieza[i] * pieza[i]; ey += y[i] * y[i]; }
    if (ex < 1e-9) return null;
    for (let d = 0; d < K; d++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += pieza[i] * y[i + d];
      // si dos sitios se parecen igual (sonidos que se repiten), el más cercano a lo esperado
      const c = Math.abs(s) / Math.sqrt(ex * ey + 1e-12) * (1 - 0.05 * Math.abs(d / SR - margen));
      if (c > mejor) { mejor = c; k = d; }
      ey += y[d + n] * y[d + n] - y[d] * y[d];
    }
    return mejor > 0.5 ? espera - margen + k / SR : null;
  }
  // sonido de la imagen entre dos segundos, a 4 kHz, y de ahí los 2 segundos con más señal
  async function trozo(B, pista, a, b) {
    const partes = [];
    for await (const w of new B.AudioBufferSink(pista).buffers(a, b)) partes.push(w);
    if (!partes.length) return null;
    const sr = partes[0].buffer.sampleRate, t0 = partes[0].timestamp, u = partes[partes.length - 1];
    const x = new Float32Array(Math.ceil((u.timestamp - t0 + u.duration) * sr) + 1);
    partes.forEach(w => { const d = w.buffer.getChannelData(0), p = Math.round((w.timestamp - t0) * sr); x.set(d.subarray(0, Math.max(0, x.length - p)), p); });
    const n = Math.floor(x.length / sr * SR), y = reducir(x, sr, 0, n), m = Math.min(n, 2 * SR);
    if (m < SR / 2) return null;
    let e = 0, mejor = -1, k = 0;
    for (let i = 0; i < n; i++) { e += y[i] * y[i]; if (i >= m) e -= y[i - m] * y[i - m]; if (i >= m - 1 && e > mejor) { mejor = e; k = i - m + 1; } }
    return { t: t0 + k / SR, x: y.subarray(k, k + m) };
  }
  async function cuadrar(imagen, toma, previsto) {
    const r = { t0: previsto, rate: 1, medido: false, dur: 0 };
    let input = null;
    try {
      const B = await window.Video.mediabunny();
      input = new B.Input({ source: new B.BlobSource(imagen), formats: B.ALL_FORMATS });
      const pista = await input.getPrimaryAudioTrack();
      if (!pista || !(await pista.canDecode())) return r;
      const dur = r.dur = await pista.computeDuration();
      const a = await trozo(B, pista, 0.2, Math.min(dur, 15));
      const ta = a && buscar(a.x, toma.mic, toma.sr, previsto + a.t, 1.5);
      if (ta == null) return r;
      r.t0 = ta - a.t; r.medido = true;
      if (dur > 40) {   // en tomas largas los dos relojes se separan un poco
        const z = await trozo(B, pista, dur - 15, dur - 0.2), tz = z && buscar(z.x, toma.mic, toma.sr, r.t0 + z.t, 0.4);
        if (tz != null) { const s = (tz - ta) / (z.t - a.t); r.rate = 1 / s; r.t0 = ta - a.t * s; }
      }
    } catch (e) { console.warn('Camara: cuadrar', e); }
    finally { if (input) input.dispose(); }
    return r;
  }

  window.Camara = { ventana, grabar, cuadrar };
})();
