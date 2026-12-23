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
 *   montar(o) -> Promise<{blob, ext, copiado}>   la imagen de un vídeo con otro sonido
 *     o.archivo          el vídeo original
 *     o.canales, o.sr    el sonido nuevo (Float32Array por canal); manda su duración
 *     o.tramos           qué trozo del vídeo va en cada momento: [{t, pos, rate, a, b} | {t, fin: true}], en segundos: desde t se
 *                        ve desde pos a esa velocidad, repitiendo de a a b si b > a; con fin, la imagen se queda quieta
 *     o.margen           cuánto puede moverse el principio (s) con tal de copiar la imagen desde un fotograma clave (0,05)
 *     o.encima(ctx, ancho, alto, t)   algo dibujado en cada fotograma
 *     o.web              carpeta de la app que lo hizo, para la marca de la esquina (marca.js); sin ella, la que está abierta
 *     o.progreso(0..1), o.senal (AbortSignal)
 *     La marca obliga a volver a codificar la imagen, aquí mismo y como mucho a 720p. Si el aparato no puede y es un solo trozo
 *     seguido que empieza en un fotograma clave de un H.264/HEVC, se copia la imagen sin tocarla, y entonces va sin marca. MP4 (H.264 + AAC) donde se pueda; si no, WebM.
 *   panel(o)             pantalla con la barra, la vista previa y Compartir o Guardar: {nombre, preparar() -> lo de montar, alCerrar()}
 *   mediabunny() -> Promise<Mediabunny>   la librería, para quien la necesite (camara.js)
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

  // La marca de la app (marca.js). Si no se puede cargar, el vídeo sale sin ella
  async function marca(web) {
    try {
      if (!window.Marca) await new Promise((ok, mal) => {
        const s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASE + 'marca.js';
        s.onload = ok; s.onerror = () => mal(new Error('marca.js')); document.head.appendChild(s);
      });
      return await window.Marca.video(web);
    } catch (e) { console.warn('marca', e); return null; }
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

  // ---------- montar ----------
  // El archivo se escribe a trozos en Blobs (el navegador los puede dejar en el disco): un vídeo largo no cabe en memoria
  function destino(B) {
    const partes = [], arreglos = []; let fin = 0;
    const target = new B.StreamTarget(new WritableStream({
      write({ data, position }) {
        // casi todo llega seguido; lo que vuelve atrás son arreglos pequeños de las cabeceras
        const vuelve = Math.max(0, Math.min(data.length, fin - position));
        if (vuelve) arreglos.push([position, data.slice(0, vuelve)]);
        if (vuelve < data.length) {
          if (position + vuelve > fin) partes.push(new Blob([new Uint8Array(position + vuelve - fin)]));
          partes.push(new Blob([data.slice(vuelve)])); fin = position + data.length;
        }
      }
    }), { chunked: true, chunkSize: 4 * 1024 * 1024 });
    return { target, blob(type) {
      let b = new Blob(partes);
      arreglos.forEach(([p, d]) => { b = new Blob([b.slice(0, p), d, b.slice(p + d.length)]); });
      return new Blob([b], { type });
    } };
  }

  // Los tramos, en línea: cada vuelta de un bucle es un trozo más. {o: segundo en el resultado, dur, pos, rate}
  function enLinea(tramos, total, largo) {
    const l = [];
    tramos.forEach((x, i) => {
      if (x.fin) return;
      const fin = Math.min(total, i + 1 < tramos.length ? tramos[i + 1].t : total);
      let o = x.t, pos = x.pos;
      if (o < 0) {          // empezó antes de lo que se guarda
        pos += -o * x.rate; o = 0;
        if (x.b > x.a && pos >= x.b) pos = x.a + (pos - x.b) % (x.b - x.a);
      }
      while (fin - o > 0.001) {
        const tope = x.b > x.a && pos < x.b ? x.b : largo;
        const dur = Math.min(fin - o, (tope - pos) / x.rate);
        if (dur <= 0.001) break;
        const u = l[l.length - 1];
        // sigue donde iba (por ejemplo, tras cambiar algo que no mueve la imagen): el mismo trozo
        if (u && u.rate === x.rate && Math.abs(u.o + u.dur - o) < 0.06 && Math.abs(u.pos + u.dur * u.rate - pos) < 0.06) u.dur = o + dur - u.o;
        else l.push({ o, dur, pos, rate: x.rate });
        o += dur;
        if (!(x.b > x.a) || tope !== x.b) break;
        pos = x.a;
      }
    });
    return l;
  }

  let aac = null;
  // AAC es lo que abren todos. Muchos navegadores no saben hacerlo (Safari antes del 26, Firefox): se carga un codificador
  async function codecAudio(B, op) {
    if (await B.canEncodeAudio('aac', op)) return 'aac';
    try {
      aac = aac || new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = BASE + 'lib/mediabunny/mediabunny-aac-encoder.min.js';
        s.onload = () => { try { window.MediabunnyAacEncoder.registerAacEncoder(); ok(); } catch (e) { mal(e); } };
        s.onerror = () => { aac = null; mal(new Error('aac')); };
        document.head.appendChild(s);
      });
      await aac;
      if (await B.canEncodeAudio('aac', op)) return 'aac';
    } catch (e) { console.warn(e); }
    return 'opus';
  }

  // Con la marca hay que volver a codificar: si este aparato no puede, el vídeo se hace como antes, sin ella
  async function montar(o) {
    const sello = await marca(o.web);
    if (!sello) return hacer(o, null);
    try { return await hacer(o, sello); }
    catch (e) {
      if ((o.senal && o.senal.aborted) || (e && e.name === 'AbortError')) throw e;
      console.warn('vídeo con marca', e);
      return hacer(o, null);
    }
  }
  async function hacer(o, sello) {
    const B = await mediabunny();
    const input = new B.Input({ source: new B.BlobSource(o.archivo), formats: B.ALL_FORMATS });
    let output = null;
    const sigue = () => { if (o.senal && o.senal.aborted) throw new DOMException('cancelado', 'AbortError'); };
    try {
      const pista = await input.getPrimaryVideoTrack();
      if (!pista) throw new Error('sin imagen');
      const codec = await pista.getCodec(), sr = o.sr, nc = o.canales.length;
      const lista = enLinea(o.tramos, o.canales[0].length / sr, await pista.computeDuration());
      if (!lista.length) throw new Error('sin tramos');
      const uno = lista.length === 1 ? lista[0] : null, margen = o.margen || 0.05;
      let quitar = 0, total = o.canales[0].length / sr;

      // ¿se puede copiar la imagen tal cual?
      const paquetes = new B.EncodedPacketSink(pista);
      let clave = null;
      if (!o.encima && !sello && uno && uno.o < Math.max(0.5, margen) && /^(avc|hevc)$/.test(codec)) {
        clave = await paquetes.getKeyPacket(uno.pos + 0.05, { verifyKeyPackets: true });
        if (clave && Math.abs(clave.timestamp - uno.pos) > margen && uno.pos > 0.05) clave = null;
        if (!clave && uno.pos <= 0.05) clave = await paquetes.getFirstKeyPacket({ verifyKeyPackets: true });
      }

      // tamaño para volver a codificar: 720p como mucho, en números pares
      const an = await pista.getDisplayWidth(), al = await pista.getDisplayHeight();
      const k = Math.min(1, 1280 / Math.max(an, al), 720 / Math.min(an, al));
      const width = Math.round(an * k / 2) * 2, height = Math.round(al * k / 2) * 2, bitrate = Math.round(Math.max(6e5, width * height * 3));
      let cv = codec;
      if (!clave) {
        if (!(await pista.canDecode())) throw new Error('no se puede leer la imagen');
        cv = null;
        for (const c of ['avc', 'vp9', 'vp8']) if (await B.canEncodeVideo(c, { width, height, bitrate })) { cv = c; break; }
        if (!cv) throw new Error('no se puede codificar la imagen');
      }
      const mp4 = cv === 'avc' || cv === 'hevc';
      const ca = mp4 ? await codecAudio(B, { numberOfChannels: nc, sampleRate: sr, bitrate: 160e3 }) : 'opus';

      const d = destino(B);
      output = new B.Output({ format: mp4 ? new B.Mp4OutputFormat({ fastStart: false }) : new B.WebMOutputFormat(), target: d.target });
      const fv = clave ? new B.EncodedVideoPacketSource(cv) : new B.VideoSampleSource({ codec: cv, bitrate, keyFrameInterval: 2 });
      const fa = new B.AudioSampleSource({ codec: ca, bitrate: 160e3 });
      output.addVideoTrack(fv, clave ? { rotation: await pista.getRotation() } : {});
      output.addAudioTrack(fa);
      await output.start();
      const avisar = t => { if (o.progreso) o.progreso(Math.min(1, t / total)); };

      async function imagenCopiada() {
        // el vídeo empieza en 0: se quita del sonido lo poco que hay antes de que arranque la canción
        const decoderConfig = await pista.getDecoderConfig(), fin = uno.pos + uno.dur * uno.rate;
        let primero = true;
        for await (const p of paquetes.packets(clave)) {
          sigue();
          if (p.type === 'key' && p.timestamp >= fin) break;
          const t = (p.timestamp - clave.timestamp) / uno.rate;
          if (t < 0 || p.timestamp >= fin + 0.5) continue;      // fotogramas de antes del clave (B); y el final, sin pasarse
          await fv.add(p.clone({ timestamp: t, duration: p.duration / uno.rate }), primero ? { decoderConfig } : undefined);
          primero = false; avisar(t);
        }
      }
      async function imagenNueva() {
        const lienzos = new B.CanvasSink(pista, { width, height, fit: 'fill', poolSize: 3 });
        let ult = -1;
        for (const x of lista) {
          for await (const c of lienzos.canvases(x.pos, x.pos + x.dur * x.rate)) {
            sigue();
            // el primero de todos, desde 0; y no más de 30 por segundo
            const t = ult < 0 ? 0 : x.o + Math.max(0, c.timestamp - x.pos) / x.rate;
            if (ult >= 0 && t - ult < 1 / 45) continue;   // con holgura: las cámaras no van exactas a 1/30
            const g = c.canvas.getContext('2d');
            if (o.encima) o.encima(g, width, height, t);
            if (sello) sello(g, width, height);
            const s = new B.VideoSample(c.canvas, { timestamp: t, duration: Math.max(1 / 60, c.duration / x.rate) });
            try { await fv.add(s); } finally { s.close(); }
            ult = t; avisar(t);
          }
        }
        if (ult < 0) throw new Error('sin fotogramas');
      }
      async function sonidoNuevo() {
        const n = o.canales[0].length, paso = sr;
        for (let i = quitar; i < n; i += paso) {
          sigue();
          const m = Math.min(paso, n - i), data = new Float32Array(m * nc), falta = Math.min(m, Math.max(0, -i));   // antes de 0, silencio
          o.canales.forEach((c, j) => data.set(c.subarray(i + falta, i + m), j * m + falta));
          const s = new B.AudioSample({ data, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: (i - quitar) / sr });
          try { await fa.add(s); } finally { s.close(); }
        }
      }
      // la imagen copiada empieza en su fotograma clave: el sonido se recorta (o espera en silencio) lo que haga falta
      if (clave) { const d = Math.max(-margen, uno.o + (clave.timestamp - uno.pos) / uno.rate); quitar = Math.round(d * sr); total -= d; }
      const cerrar = (p, f) => p.then(() => f.close());
      const r = await Promise.allSettled([cerrar(clave ? imagenCopiada() : imagenNueva(), fv), cerrar(sonidoNuevo(), fa)]);
      const malo = r.find(x => x.status === 'rejected');
      if (malo) throw malo.reason;
      sigue();
      await output.finalize();
      output = null;
      return { blob: d.blob(mp4 ? 'video/mp4' : 'video/webm'), ext: mp4 ? 'mp4' : 'webm', copiado: !!clave };
    } catch (e) {
      if (output) await output.cancel().catch(() => {});
      throw e;
    } finally { input.dispose(); }
  }

  // ---------- pantalla para montar y compartir ----------
  async function panel(o) {
    await listo;
    const K = window.PanelKit, corta = new AbortController();
    let url = '';
    K.abrir({
      titulo: tr('Vídeo con tu toma'),
      alCerrar() { corta.abort(); if (url) URL.revokeObjectURL(url); if (o.alCerrar) o.alCerrar(); },
      pintar(caja) {
        const barra = document.createElement('progress');
        barra.max = 1; barra.value = 0; barra.style.cssText = 'width:100%;height:14px;accent-color:var(--pk-acento)';
        const que = K.el('p', '', tr('Montando el vídeo…')), donde = K.el('p', 'pk-nota', tr('Todo se hace en tu aparato. No cierres esta pantalla.'));
        const no = K.boton(tr('Cancelar'), '', K.cerrar), acc = K.el('div', 'pk-acciones'); acc.append(no);
        barra.setAttribute('aria-label', que.textContent);
        caja.append(que, barra, donde, acc);
        if (window.Musica) window.Musica.despierto(true);
        o.preparar(x => { barra.value = x; }, corta.signal).then(r => {
          if (corta.signal.aborted) return;
          const nombre = o.nombre + '.' + r.ext, f = new File([r.blob], nombre, { type: r.blob.type });
          url = URL.createObjectURL(r.blob);
          const v = document.createElement('video');
          v.controls = true; v.playsInline = true; v.src = url;
          v.style.cssText = 'display:block;max-width:100%;max-height:60vh;margin:14px auto;border-radius:12px;background:#000';
          const pie = K.el('div', 'pk-acciones');
          const guardar = () => { const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); };
          let puede = false;
          try { puede = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) {}
          if (puede) pie.append(K.boton(tr('Compartir'), 'pk-fuerte', () => navigator.share({ files: [f] }).catch(e => { if (e.name !== 'AbortError') guardar(); })));
          pie.append(K.boton(tr('Guardar en el dispositivo'), puede ? '' : 'pk-fuerte', guardar));
          caja.replaceChildren(v, pie, K.el('p', 'pk-nota', tr('Comparte solo lo que tengas derecho a publicar.')));
        }).catch(e => {
          if (corta.signal.aborted) return;
          console.warn(e);
          caja.replaceChildren(K.el('p', '', tr('No se ha podido montar el vídeo en este navegador. Prueba con Chrome o Safari al día.')));
        }).finally(() => { if (window.Musica) window.Musica.despierto(false); });
      }
    });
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
      const sec = raiz.closest('.herramienta.fuera'), M = window.Musica;
      if (sec && M && M.abrirSeccion) M.abrirSeccion(sec.id.slice(2));      // se está en otra utilidad (menu-abajo.js)
      else if (marco.classList.contains('vid-mini')) raiz.scrollIntoView({ behavior: 'smooth', block: 'center' }); else o.alternar();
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

  window.Video = { mediabunny, es, sonido, visor, montar, panel, listo };
})();
