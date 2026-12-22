/*
 * video.js — Vídeo en las apps (nivel 1). El sonido va siempre por Web Audio, como en el resto de las apps; aquí está
 * la imagen. Nada sale del aparato. Necesita panel.js (textos de video-i18n/).
 *
 * window.Video:
 *   es(archivo)          ¿parece un vídeo? (por su tipo o por su nombre)
 *   sonido(archivo, decodificar) -> Promise<AudioBuffer>   el sonido de un vídeo. En los grandes saca antes solo la pista de
 *                        audio, sin cargar la imagen en memoria. Error 'Este vídeo no tiene sonido.' si no lo tiene
 *   visor(o)             pantalla que sigue a un reloj de fuera: {poner(archivo | null), ajustar()}
 *     o.caja             dónde va
 *     o.reloj()          -> {pos, rate, sonando}: segundo del vídeo que se está OYENDO ahora, velocidad y si suena
 *     o.alternar(), o.saltar(segundos)      botones de la pantalla grande
 *     o.ver, o.alVer(si) si se empieza enseñando la imagen, y aviso cuando se oculta o se enseña
 */
(function () {
  'use strict';
  if (window.Video) return;
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/video.js')).replace(/[^/]*$/, '');
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const GRANDE = 60e6;      // a partir de aquí el sonido se saca sin leer el archivo entero
  const listo = window.PanelKit ? PanelKit.textos(new URL('video-i18n', BASE).href) : Promise.resolve();

  const es = f => !!f && (/^video\//.test(f.type || '') || (!/^audio\//.test(f.type || '') && /\.(mp4|m4v|mov|webm|mkv|3gp|ogv)$/i.test(f.name || '')));

  // ---------- Mediabunny (MPL-2.0): solo se carga cuando hace falta ----------
  let mb = null;
  function mediabunny() {
    return mb || (mb = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = BASE + 'lib/mediabunny/mediabunny.min.js';
      s.onload = () => (window.Mediabunny ? ok(window.Mediabunny) : mal(new Error('mediabunny')));
      s.onerror = () => { mb = null; mal(new Error('mediabunny')); };
      document.head.appendChild(s);
    }));
  }

  // ---------- sonido ----------
  const SIN_SONIDO = 'Este vídeo no tiene sonido.';
  // Copia la pista de audio, sin recodificarla, a un archivo pequeño que el navegador sabe abrir
  async function soloAudio(archivo) {
    const B = await mediabunny();
    const input = new B.Input({ source: new B.BlobSource(archivo), formats: B.ALL_FORMATS });
    try {
      const pista = await input.getPrimaryAudioTrack();
      if (!pista) throw new Error(SIN_SONIDO);
      const c = await pista.getCodec();
      const format = /opus|vorbis/.test(c) ? new B.WebMOutputFormat() : /^pcm|ulaw|alaw/.test(c) ? new B.WavOutputFormat() : c === 'flac' ? new B.FlacOutputFormat() : new B.Mp4OutputFormat();
      const target = new B.BufferTarget(), output = new B.Output({ format, target });
      const conv = await B.Conversion.init({ input, output, video: { discard: true }, showWarnings: false });
      if (!conv.isValid) throw new Error('sin copia');
      await conv.execute();
      return target.buffer;
    } finally { input.dispose(); }
  }
  async function sonido(archivo, decodificar) {
    if (archivo.size <= GRANDE) {
      const ab = await archivo.arrayBuffer();
      try { return await decodificar(ab); } catch (e) {}
    }
    let ab;
    try { ab = await soloAudio(archivo); }
    catch (e) {
      if (e.message === SIN_SONIDO || archivo.size <= GRANDE) throw e;
      ab = await archivo.arrayBuffer();
    }
    return decodificar(ab);
  }

  // ---------- visor ----------
  const CSS = `
.vid{margin:0 0 14px;direction:ltr}
.vid [hidden]{display:none!important}
.vid-hueco{position:relative;margin:0 auto;width:min(100%,calc(58vh*var(--vid-ar,1.778)));aspect-ratio:var(--vid-ar,1.778)}
.vid-marco{position:absolute;inset:0;background:#000;border-radius:12px;overflow:hidden}
.vid-marco video{width:100%;height:100%;object-fit:contain;display:block;background:#000}
.vid-toque{position:absolute;inset:0;border:0;padding:0;background:transparent;cursor:pointer}
.vid-botones{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:8px 0 0}
.vid-nota{margin:8px 0 0;text-align:center;font-size:.9rem;opacity:.8}
.vid-mandos,.vid-x{display:none}
.vid-marco.vid-mini{position:fixed;inset:auto;bottom:calc(14px + env(safe-area-inset-bottom));inset-inline-end:12px;z-index:40;
  width:min(210px,42vw,calc(34vh*var(--vid-ar,1.778)));aspect-ratio:var(--vid-ar,1.778);border:2px solid rgba(255,255,255,.75);box-shadow:0 8px 26px rgba(0,0,0,.55)}
.vid-redondo{display:grid;place-items:center;width:56px;height:56px;padding:0;border:0;border-radius:50%;background:rgba(20,20,20,.62);color:#fff;font:700 1rem/1 system-ui,sans-serif;cursor:pointer}
.vid-redondo svg{width:28px;height:28px;fill:currentColor}
.vid-redondo:focus-visible{outline:3px solid #fff;outline-offset:2px}
.vid-mini .vid-x{display:grid;position:absolute;top:0;inset-inline-end:0;width:44px;height:44px;border-radius:0;background:transparent;text-shadow:0 0 4px #000,0 0 2px #000}
.vid-marco.vid-grande{position:fixed;inset:0;z-index:2147480000;border-radius:0}
.vid-grande .vid-x{display:grid;position:absolute;top:max(12px,env(safe-area-inset-top));inset-inline-end:max(12px,env(safe-area-inset-right))}
.vid-grande .vid-mandos{display:flex;justify-content:center;gap:18px;position:absolute;inset:auto 0 max(18px,env(safe-area-inset-bottom));pointer-events:none}
.vid-grande .vid-mandos>*{pointer-events:auto}
html.vid-abierto,html.vid-abierto body{overflow:hidden}`;
  const TOCAR = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>', PAUSA = '<svg viewBox="0 0 24 24"><path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/></svg>';

  function visor(o) {
    if (!document.getElementById('video-css')) {
      const s = document.createElement('style'); s.id = 'video-css'; s.textContent = CSS; document.head.appendChild(s);
    }
    const raiz = document.createElement('div');
    raiz.className = 'vid'; raiz.hidden = true;
    raiz.innerHTML = `<div class="vid-hueco"><div class="vid-marco">
        <video muted playsinline webkit-playsinline disablepictureinpicture disableremoteplayback preload="auto" tabindex="-1" aria-hidden="true"></video>
        <button type="button" class="vid-toque"></button>
        <div class="vid-mandos"><button type="button" class="vid-redondo" data-s="-5" translate="no">−5</button><button type="button" class="vid-redondo vid-tocar"></button><button type="button" class="vid-redondo" data-s="5" translate="no">+5</button></div>
        <button type="button" class="vid-redondo vid-x" translate="no">✕</button></div></div>
      <div class="vid-botones"><button type="button" class="boton vid-ampliar"></button><button type="button" class="boton vid-ver"></button></div>
      <p class="vid-nota" hidden></p>`;
    o.caja.appendChild(raiz);
    const $ = c => raiz.querySelector(c), hueco = $('.vid-hueco'), marco = $('.vid-marco'), v = $('video'), nota = $('.vid-nota');
    v.muted = true; v.defaultMuted = true;
    let archivo = null, url = '', ver = o.ver !== false, grande = false, fuera = false, miniNo = false, malo = false, coste = 0.12, t0Seek = 0, reloj = 0;

    function textos() {
      $('.vid-ampliar').textContent = tr('Ver en grande');
      $('.vid-ver').textContent = tr(ver ? 'Ocultar el vídeo' : 'Ver el vídeo');
      nota.textContent = tr('Este navegador no puede enseñar la imagen de este vídeo, pero sí su sonido.');
      $('.vid-x').setAttribute('aria-label', tr('Cerrar'));
      raiz.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-label', tr(+b.dataset.s < 0 ? 'Atrás 5 segundos' : 'Adelante 5 segundos')));
      estado();
    }
    function estado() {
      const si = o.reloj().sonando, mini = !grande && ver && !malo && si && fuera && !miniNo;
      marco.classList.toggle('vid-mini', mini);
      marco.classList.toggle('vid-grande', grande);
      document.documentElement.classList.toggle('vid-abierto', grande);
      const b = $('.vid-tocar');
      b.innerHTML = si ? PAUSA : TOCAR;
      b.setAttribute('aria-label', tr(si ? 'Parar' : 'Tocar'));
      $('.vid-toque').setAttribute('aria-label', mini ? tr('Ver el vídeo') : tr(si ? 'Parar' : 'Tocar'));
      hueco.hidden = !ver || malo; $('.vid-ampliar').hidden = !ver || malo; $('.vid-ver').hidden = malo; nota.hidden = !malo;
    }

    // La imagen persigue al sonido: lo poco se corrige con la velocidad (no se nota) y lo mucho, saltando.
    function saltarA(t) {
      t = Math.max(0, Math.min((v.duration || t + 1) - 0.01, t));
      t0Seek = performance.now();
      try { v.currentTime = t; } catch (e) {}
    }
    function ajustar() {
      if (!archivo || !ver || malo || v.readyState < 1) return;
      const r = o.reloj();
      if (!r.sonando || r.pos >= v.duration - 0.05) {
        if (!v.paused) v.pause();
        if (!v.seeking && Math.abs(v.currentTime - Math.min(r.pos, v.duration - 0.01)) > 0.02) saltarA(r.pos);
        return;
      }
      if (v.paused) v.play().catch(() => {});
      if (v.seeking) return;
      const d = v.currentTime - r.pos;
      let rate = r.rate;
      if (Math.abs(d) > 0.3) saltarA(r.pos + coste * r.rate);
      else if (Math.abs(d) > 0.025) rate = r.rate * (1 - Math.max(-0.2, Math.min(0.2, d * 1.5)));
      if (Math.abs(v.playbackRate - rate) > 0.005) try { v.playbackRate = rate; } catch (e) {}
    }
    v.addEventListener('seeked', () => {
      // lo que tarda este aparato en saltar: la próxima vez se apunta un poco más adelante
      if (t0Seek && o.reloj().sonando) coste = Math.min(1, coste * 0.6 + (performance.now() - t0Seek) / 1000 * 0.4);
      t0Seek = 0; ajustar();
    });
    v.addEventListener('loadedmetadata', () => {
      malo = !v.videoWidth;
      if (!malo) raiz.style.setProperty('--vid-ar', (v.videoWidth / v.videoHeight).toFixed(4));
      estado(); ajustar();
    });
    v.addEventListener('error', () => { if (archivo && ver) { malo = true; ampliar(false); estado(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ajustar(); });

    function cargar() {
      if (url) { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); url = ''; }
      if (archivo && ver) { url = URL.createObjectURL(archivo); v.src = url; v.load(); }
    }
    function ampliar(si) {
      if (grande === si) return;
      grande = si; estado();
      // pantalla completa de verdad donde se pueda; si no (iPhone), ocupa toda la página
      try {
        if (si && marco.requestFullscreen) marco.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
        else if (!si && document.fullscreenElement === marco) document.exitFullscreen().catch(() => {});
      } catch (e) {}
      if (si) $('.vid-tocar').focus({ preventScroll: true }); else $('.vid-ampliar').focus({ preventScroll: true });
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && grande) ampliar(false); });
    document.addEventListener('keydown', e => { if (grande && e.key === 'Escape') ampliar(false); });

    $('.vid-toque').addEventListener('click', () => {
      if (marco.classList.contains('vid-mini')) raiz.scrollIntoView({ behavior: 'smooth', block: 'center' }); else o.alternar();
    });
    $('.vid-tocar').addEventListener('click', () => o.alternar());
    raiz.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => o.saltar(+b.dataset.s)));
    $('.vid-ampliar').addEventListener('click', () => ampliar(true));
    $('.vid-x').addEventListener('click', () => { if (grande) ampliar(false); else { miniNo = true; estado(); } });
    $('.vid-ver').addEventListener('click', () => { ver = !ver; cargar(); textos(); if (o.alVer) o.alVer(ver); });
    if (window.IntersectionObserver) new IntersectionObserver(l => {
      fuera = !l[l.length - 1].isIntersecting;
      if (!fuera) miniNo = false;
      estado();
    }, { threshold: 0.2 }).observe(hueco);

    listo.then(textos); textos();
    return {
      poner(f) {
        archivo = f || null; malo = false; miniNo = false;
        if (!archivo) ampliar(false);
        raiz.hidden = !archivo;
        cargar(); estado();
        clearInterval(reloj);
        if (archivo) reloj = setInterval(ajustar, 200);
      },
      ajustar() { estado(); ajustar(); }
    };
  }

  window.Video = { es, sonido, visor, listo };
})();
