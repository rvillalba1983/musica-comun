/*
 * comparar.js — «Comparar vídeos»: dos vídeos de «Mis grabaciones» uno al lado del otro, para ver cuánto se ha mejorado (nivel 1).
 * Lo carga grabacion.js (con panel.js) al pulsar el botón de la lista. Nada sale del aparato ni se guarda nada nuevo.
 *
 * window.Comparar.abrir(o)
 *   o.videos   [{id, nombre, fecha, etiqueta}] del más nuevo al más viejo (dos o más)
 *   o.cargar(id) -> Promise<{pcm, sr, blob, tramos, compas}>   el sonido, la imagen y qué trozo de ella le toca (como en Video.montar)
 *
 * Los dos empiezan en su primer tiempo de compás, si el metrónomo lo apuntó (compas.golpes); si no, en el principio. El sonido va por
 * Web Audio (se oye uno, a elegir) y las imágenes lo persiguen, como en Video.visor.
 */
(function () {
  'use strict';
  if (window.Comparar) return;
  const K = window.PanelKit;
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/comparar.js')).replace(/[^/]*$/, '');
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const listo = K.textos(new URL('video-i18n', BASE).href);   // «Tocar», «Atrás 5 segundos»…; lo demás está en grabacion-i18n/
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const CSS = `
.cmp-dos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start}
.cmp-lado{display:grid;gap:8px;min-width:0}
.cmp-lado h3{margin:6px 0 0;text-align:center}
.cmp-lado select{width:100%;min-width:0;text-overflow:ellipsis}
.cmp-lado video{display:block;width:100%;height:min(52vh,calc(100vw * .8));object-fit:contain;background:#000;border-radius:12px}
.cmp-lado .pk-b{padding:0 8px;overflow-wrap:anywhere}
.cmp-pos{display:flex;align-items:center;gap:10px;margin:14px 0 0;direction:ltr}
.cmp-pos input{flex:1;min-width:0;min-height:44px;accent-color:var(--pk-acento)}
.cmp-pos span{font-variant-numeric:tabular-nums}
.cmp-mandos{justify-content:center}`;

  // de serie: el último, y el más antiguo que se llame igual (el mismo palo o ejercicio)
  function pareja(l) {
    const clave = v => (v.nombre || '').split(' · ')[0], ahora = l[0];
    const iguales = l.filter(v => v !== ahora && clave(v) === clave(ahora));
    return [(iguales.length ? iguales : l)[(iguales.length || l.length) - 1], ahora];
  }

  async function abrir(o) {
    await listo;
    if (!document.getElementById('comparar-css')) { const s = K.el('style', '', CSS); s.id = 'comparar-css'; document.head.appendChild(s); }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const lados = pareja(o.videos).map(v => ({ id: v.id, vez: 0 }));
    let suena = 1, sonando = false, pos = 0, desde = 0, dur = 0, cuadro = 0, cerrado = false;
    const latencia = () => Math.min(0.5, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
    const ahora = () => (sonando ? Math.max(pos, ctx.currentTime - desde - latencia()) : pos);

    function silenciar() { lados.forEach(l => { if (l.src) { try { l.src.stop(); } catch (e) {} l.src.disconnect(); l.src = null; } }); }
    function parar(p) { if (sonando) pos = Math.min(dur, ahora()); if (p != null) pos = p; sonando = false; silenciar(); pintar(); }
    async function tocar() {
      if (!lados.every(l => l.buffer)) return;
      if (pos >= dur - 0.1) pos = 0;
      await ctx.resume();
      if (cerrado) return;
      silenciar();
      desde = ctx.currentTime + 0.12 - pos; sonando = true;
      lados.forEach((l, i) => {
        l.g = ctx.createGain(); l.g.gain.value = i === suena ? 1 : 0; l.g.connect(ctx.destination);
        l.src = ctx.createBufferSource(); l.src.buffer = l.buffer; l.src.connect(l.g);
        const x = pos + l.ini;
        if (x < l.buffer.duration) l.src.start(desde + pos + Math.max(0, -x), Math.max(0, x));
      });
      pintar(); cancelAnimationFrame(cuadro); seguir();
    }
    function saltar(p) { const s = sonando; parar(Math.max(0, Math.min(dur, p))); if (s) tocar(); else imagenes(); }

    // cada imagen persigue al sonido: lo poco, con la velocidad; lo mucho, saltando
    function imagenes() {
      const t = ahora();
      lados.forEach(l => {
        const v = l.video;
        if (!l.buffer || v.readyState < 1 || v.seeking) return;
        const fin = Number.isFinite(v.duration) ? v.duration : 1e9, q = Math.max(0, l.tramo.pos + (t + l.ini - l.tramo.t) * l.tramo.rate);
        if (!sonando || q >= fin - 0.05) {
          if (!v.paused) v.pause();
          const z = Math.min(q, fin - 0.05);
          if (Math.abs(v.currentTime - z) > 0.04) v.currentTime = z;
          return;
        }
        if (v.paused) v.play().catch(() => {});
        const d = v.currentTime - q;
        if (Math.abs(d) > 0.3) v.currentTime = q + 0.1;
        else { const r = Math.abs(d) > 0.025 ? 1 - Math.max(-0.2, Math.min(0.2, d * 1.5)) : 1; if (Math.abs(v.playbackRate - r) > 0.005) v.playbackRate = r; }
      });
    }
    function seguir() {
      if (cerrado) return;
      imagenes(); hora();
      if (!sonando) return;
      if (ahora() >= dur) { parar(dur); return; }
      cuadro = requestAnimationFrame(seguir);
    }

    let bT, barra, reloj, nota;
    function hora() { const t = ahora(); if (document.activeElement !== barra || sonando) barra.value = t; reloj.textContent = mmss(t) + ' / ' + mmss(dur); }
    function pintar() {
      const ya = lados.every(l => l.buffer);
      bT.textContent = sonando ? '■ ' + tr('Parar') : '▶ ' + tr('Tocar');
      bT.disabled = barra.disabled = !ya; barra.max = dur || 1;
      lados.forEach((l, i) => { l.oir.setAttribute('aria-pressed', String(i === suena)); l.oir.classList.toggle('pk-fuerte', i === suena); if (l.g) l.g.gain.value = i === suena ? 1 : 0; });
      hora(); imagenes();
    }
    async function poner(l, id) {
      const vez = ++l.vez;
      parar(0); l.id = id; l.buffer = null; nota.textContent = tr('Abriendo…'); pintar();
      try {
        const r = await o.cargar(id);
        if (cerrado || vez !== l.vez) return;
        const b = ctx.createBuffer(1, r.pcm.length, r.sr); b.getChannelData(0).set(r.pcm);
        l.tramo = r.tramos[0];
        // el primer tiempo del primer compás
        const g = r.compas && r.compas.golpes.find(x => x[2] === 0 && x[3] >= 0 && x[0] >= 0);
        l.ini = g && g[0] < b.duration / 2 ? g[0] : 0;
        if (l.url) URL.revokeObjectURL(l.url);
        l.url = URL.createObjectURL(r.blob); l.video.src = l.url; l.video.load();
        l.buffer = b;
      } catch (e) {
        if (cerrado || vez !== l.vez) return;
        console.warn(e); nota.textContent = tr('No se encuentra esa grabación.'); return;
      }
      if (!lados.every(x => x.buffer)) return;
      // se deja sonar lo mismo antes del primer tiempo en los dos
      const antes = Math.min(1, ...lados.map(x => x.ini0 = x.ini));
      lados.forEach(x => { x.ini = x.ini0 - antes; });
      dur = Math.max(...lados.map(x => x.buffer.duration - x.ini)); nota.textContent = ''; pintar();
    }

    K.abrir({
      titulo: tr('Comparar vídeos'),
      alCerrar: fin,
      pintar(caja) {
        const dos = K.el('div', 'cmp-dos');
        lados.forEach((l, i) => {
          const d = K.el('div', 'cmp-lado'), s = K.el('select'), titulo = tr(i ? 'Ahora' : 'Antes');
          o.videos.forEach(v => { const x = K.el('option', '', v.etiqueta); x.value = v.id; s.append(x); });
          s.value = l.id; s.setAttribute('aria-label', titulo); s.addEventListener('change', () => poner(l, s.value));
          l.video = K.el('video'); l.video.muted = true; l.video.playsInline = true; l.video.preload = 'auto';
          l.video.addEventListener('loadeddata', imagenes); l.video.addEventListener('seeked', imagenes);
          l.oir = K.boton('🔊 ' + tr('Escuchar'), '', () => { suena = i; pintar(); }, tr('Escuchar') + ': ' + titulo);
          d.append(K.el('h3', '', titulo), l.video, l.oir, s); dos.append(d);
        });
        bT = K.boton('', 'pk-fuerte', () => (sonando ? parar() : tocar()));
        barra = K.el('input'); barra.type = 'range'; barra.min = 0; barra.step = 0.05; barra.value = 0; barra.setAttribute('aria-label', tr('Vídeo'));
        barra.addEventListener('input', () => saltar(+barra.value));
        reloj = K.el('span'); nota = K.el('p', 'pk-nota'); nota.setAttribute('role', 'status');
        const fila = K.el('div', 'cmp-pos'), mandos = K.el('div', 'pk-acciones cmp-mandos');
        fila.append(barra, reloj);
        mandos.append(K.boton('−5', '', () => saltar(ahora() - 5), tr('Atrás 5 segundos')), bT, K.boton('+5', '', () => saltar(ahora() + 5), tr('Adelante 5 segundos')));
        caja.append(K.el('p', 'pk-nota', tr('Elige dos vídeos y míralos a la vez para ver cuánto has mejorado.')), dos, fila, mandos, nota);
        lados.forEach(l => poner(l, l.id));
      }
    });
    function alOcultar() { if (document.hidden && sonando) parar(); }
    document.addEventListener('visibilitychange', alOcultar);
    function fin() {
      cerrado = true; sonando = false; cancelAnimationFrame(cuadro); silenciar(); document.removeEventListener('visibilitychange', alOcultar);
      lados.forEach(l => { l.video.removeAttribute('src'); l.video.load(); if (l.url) URL.revokeObjectURL(l.url); });
      ctx.close().catch(() => {});
      if (o.alCerrar) o.alCerrar();
    }
  }

  window.Comparar = { abrir };
})();
