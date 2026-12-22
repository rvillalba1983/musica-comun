/*
 * espejo.js — Espejo: la imagen de la cámara en directo para verse las manos mientras se toca (nivel 2b).
 * No graba, no guarda y no envía nada. La cámara se apaga al cerrarlo, al irse a otra pantalla o al abrirlo en otro sitio.
 *
 * window.Espejo:
 *   posible()            ¿hay cámara a la que pedir imagen en este navegador?
 *   boton(caja, donde)   pone en caja un botón que lo abre y lo cierra; la imagen sale dentro de donde (al principio)
 *                        y se queda pegada arriba al bajar por ese bloque
 *   cerrar()
 * Se ve en espejo con la cámara de delante y tal cual con la de detrás; se puede dar la vuelta, y se recuerda para cada una.
 * En grande se vuelve con el botón de arriba, tocando la imagen, con el botón atrás del móvil o con Escape.
 * Necesita nucleo.js (ajustes 'espejo' {lado, vuelta: {user, environment}}). Colores: --espejo-fondo, --espejo-tinta, --espejo-acento.
 * Textos en espejo-i18n/, que se cargan con la página.
 */
(function () {
  'use strict';
  if (window.Espejo) return;
  const M = window.Musica;
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/espejo.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('espejo-i18n/' + I18N.lang + '.js', DIR).href + '"><\/script>');
  }

  const CSS = `
.espejo{--_f:var(--espejo-fondo,#111);--_t:var(--espejo-tinta,#fff);--_a:var(--espejo-acento,#F2C94C);
  position:sticky;top:max(6px,env(safe-area-inset-top));z-index:20;width:fit-content;max-width:100%;margin:0 auto 14px;
  border-radius:14px;overflow:hidden;background:var(--_f);color:var(--_t);box-shadow:0 8px 24px rgba(0,0,0,.45)}
.espejo [hidden]{display:none!important}
.espejo video{display:block;max-width:100%;max-height:34vh;min-height:120px;background:#000}
.espejo.vuelta video{transform:scaleX(-1)}
.espejo-nota{margin:0;padding:12px 14px;max-width:46ch;font-size:.92rem;line-height:1.4}
.espejo-mandos{display:flex;justify-content:center;gap:6px;padding:6px}
.espejo-mandos button{width:44px;height:44px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:transparent;color:inherit;cursor:pointer;touch-action:manipulation}
.espejo-mandos button:hover{background:rgba(128,128,128,.3)}
.espejo-mandos button[aria-pressed="true"]{background:var(--_a);color:var(--_f)}
.espejo-mandos svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.espejo.grande{position:fixed;inset:0;width:auto;max-width:none;margin:0;border-radius:0;z-index:2147480000;display:flex;flex-direction:column;background:#000;color:#fff}
.espejo.grande video{flex:1;min-height:0;width:100%;max-height:none;object-fit:contain}
.espejo.grande .espejo-mandos{padding-bottom:max(8px,env(safe-area-inset-bottom))}
.espejo .espejo-peque{position:absolute;top:max(12px,env(safe-area-inset-top));inset-inline-end:max(12px,env(safe-area-inset-right));z-index:1;display:flex;align-items:center;gap:8px;
  min-height:48px;padding:0 18px 0 14px;border:2px solid #fff;border-radius:999px;background:rgba(0,0,0,.75);color:#fff;font:inherit;font-weight:700;cursor:pointer;touch-action:manipulation}
.espejo-peque svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round}`;
  const ICONO = {
    espejo: '<path d="M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z"/>',
    camara: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><path d="M9 14a3 3 0 0 1 5.4-1.8M15 13a3 3 0 0 1-5.4 1.8"/>',
    quieta: '<path d="M9 5v14M15 5v14"/>',
    grande: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    cerrar: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONO[k]}</svg>`;
  const posible = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const guardado = () => Object.assign({ lado: 'user', vuelta: {} }, M.ajustes.get('espejo', {}));
  const guardar = d => M.ajustes.set('espejo', Object.assign(guardado(), d));

  let caja = null, video, nota, peque, bot = {}, duenno = null;   // la caja es una sola y va de un sitio a otro
  let flujo = null, vez = 0, lado = 'user', aparato = null, camaras = [], pantalla = null;

  function crear() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    caja = document.createElement('div');
    caja.className = 'espejo';
    caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', tr('Verme las manos')); caja.setAttribute('translate', 'no');
    caja.innerHTML = '<video autoplay muted playsinline hidden></video><p class="espejo-nota" role="status"></p><div class="espejo-mandos"></div>';
    peque = document.createElement('button');
    peque.type = 'button'; peque.className = 'espejo-peque'; peque.hidden = true;
    peque.innerHTML = svg('cerrar') + '<span></span>'; peque.lastChild.textContent = tr('Cerrar');
    peque.addEventListener('click', () => grande(false));
    caja.prepend(peque);
    video = caja.querySelector('video'); nota = caja.querySelector('p');
    video.muted = true;   // el atributo no basta en iPhone
    const mandos = caja.querySelector('.espejo-mandos');
    const poner = (k, texto, accion) => {
      const b = bot[k] = document.createElement('button');
      b.type = 'button'; b.title = tr(texto); b.setAttribute('aria-label', tr(texto)); b.innerHTML = svg(k);
      b.addEventListener('click', accion); mandos.appendChild(b);
    };
    poner('camara', 'Cambiar de cámara', cambiar);
    poner('espejo', 'Dar la vuelta a la imagen', () => {
      const v = Object.assign({}, guardado().vuelta); v[lado] = !caja.classList.contains('vuelta');
      guardar({ vuelta: v }); pintar();
    });
    poner('quieta', 'Congelar la imagen', () => { if (video.paused) video.play().catch(() => {}); else video.pause(); });
    poner('grande', 'Ver en grande', () => grande(true));
    poner('cerrar', 'Cerrar', () => cerrar(true));
    video.addEventListener('click', () => { if (enGrande()) grande(false); });
    video.addEventListener('pause', pintar); video.addEventListener('play', pintar);
  }
  function pintar() {
    const v = guardado().vuelta[lado], hay = !!flujo;
    caja.classList.toggle('vuelta', v == null ? lado === 'user' : v);
    video.hidden = !hay;
    bot.camara.hidden = !hay || camaras.length < 2;
    bot.espejo.hidden = bot.quieta.hidden = !hay;
    bot.grande.hidden = !hay || enGrande();
    bot.cerrar.hidden = enGrande(); peque.hidden = !enGrande();   // en grande, el de arriba
    bot.espejo.setAttribute('aria-pressed', caja.classList.contains('vuelta'));
    bot.quieta.setAttribute('aria-pressed', hay && video.paused);
  }
  function decir(t) { nota.textContent = tr(t); nota.hidden = !t; }
  const enGrande = () => !!caja && caja.classList.contains('grande');
  // En grande se añade un paso al historial: así el botón atrás del móvil lo hace pequeño en vez de salir de la app
  function grande(si, deAtras) {
    if (si === enGrande()) return;
    caja.classList.toggle('grande', si);
    document.documentElement.style.overflow = si ? 'hidden' : '';
    pintar();
    if (si) { history.pushState({ espejo: true }, ''); peque.focus({ preventScroll: true }); }
    else {
      if (!deAtras && history.state && history.state.espejo) history.back();
      bot.grande.focus({ preventScroll: true });
    }
  }
  window.addEventListener('popstate', () => { if (enGrande()) grande(false, true); });

  function apagar() {
    vez++;   // lo que se estuviera pidiendo ya no vale
    if (flujo) flujo.getTracks().forEach(t => { t.onended = null; t.stop(); });
    flujo = null; video.srcObject = null;
    if (pantalla) { pantalla.release().catch(() => {}); pantalla = null; }
  }
  const PRIVADO = 'La cámara solo te enseña aquí tu imagen: no se graba ni se envía nada.';
  async function encender() {
    apagar();
    const esta = vez;
    decir(PRIVADO); pintar();
    const v = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    if (aparato) v.deviceId = { exact: aparato }; else v.facingMode = lado;
    let f;
    try { f = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); }
    catch (e) {
      if (esta !== vez) return false;
      const n = e && e.name;
      decir(n === 'NotAllowedError' || n === 'SecurityError' ? 'No hay permiso para la cámara. Actívalo en los ajustes del navegador para esta web.'
        : n === 'NotFoundError' ? 'No se encuentra ninguna cámara.' : 'No se ha podido encender la cámara. Cierra otras apps que la estén usando y prueba otra vez.');
      return false;
    }
    if (esta !== vez) { f.getTracks().forEach(t => t.stop()); return false; }   // se cerró mientras se pedía permiso
    flujo = f;
    const pista = f.getVideoTracks()[0], s = pista.getSettings ? pista.getSettings() : {};
    lado = s.facingMode === 'environment' ? 'environment' : 'user';
    pista.onended = () => { if (flujo === f) { apagar(); decir('No se ha podido encender la cámara. Cierra otras apps que la estén usando y prueba otra vez.'); pintar(); } };
    video.srcObject = f;
    video.play().catch(() => {});
    camaras = await navigator.mediaDevices.enumerateDevices().then(l => l.filter(d => d.kind === 'videoinput'), () => []);
    if (esta !== vez) return false;
    pintar();
    // la nota de privacidad se ve un momento y deja sitio a la imagen
    setTimeout(() => { if (esta === vez) decir(''); }, 5000);
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (esta === vez) pantalla = w; else w.release(); }, () => {});
    return true;
  }
  // En el móvil se alterna entre la de delante y la de detrás (puede tener cuatro); en un ordenador, por la lista
  async function cambiar() {
    const antes = { lado, aparato }, s = flujo ? flujo.getVideoTracks()[0].getSettings() : {};
    if (s.facingMode) { lado = lado === 'user' ? 'environment' : 'user'; aparato = null; }
    else { const i = camaras.findIndex(c => c.deviceId === s.deviceId); aparato = (camaras[(i + 1) % camaras.length] || {}).deviceId || null; }
    const pedido = vez + 1;
    if (await encender()) guardar({ lado });
    else if (vez === pedido) { lado = antes.lado; aparato = antes.aparato; encender(); }
  }

  function abrir(b, donde) {
    if (!caja) crear();
    if (duenno) cerrar();
    duenno = b;
    b.setAttribute('aria-pressed', 'true');
    donde.prepend(caja);
    lado = guardado().lado === 'environment' ? 'environment' : 'user';
    encender();
  }
  function cerrar(foco) {
    if (!duenno) return;
    grande(false); apagar(); caja.remove();
    const b = duenno; duenno = null;
    b.setAttribute('aria-pressed', 'false');
    if (foco === true) b.focus({ preventScroll: true });
  }
  function boton(sitio, donde) {
    if (!posible()) return null;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'boton espejo-b'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('translate', 'no');
    const pon = () => { b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONO.camara}</svg> <span></span>`; b.lastChild.textContent = tr('Verme las manos'); };
    pon();
    b.addEventListener('click', () => (duenno === b ? cerrar() : abrir(b, donde)));
    sitio.appendChild(b);
    return b;
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && enGrande()) grande(false); });
  // al irse a otra app se apaga la cámara; al volver se enciende si seguía abierto
  document.addEventListener('visibilitychange', () => {
    if (!duenno) return;
    if (document.hidden) { apagar(); pintar(); } else encender();
  });
  window.addEventListener('pagehide', () => cerrar());

  window.Espejo = { posible, boton, cerrar };
})();
