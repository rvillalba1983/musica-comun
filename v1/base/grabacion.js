/*
 * grabacion.js — Grabar lo que suena en la app y el micrófono a la vez, y compartir el archivo.
 *
 * Nivel 1 (todas las apps). Lo usan los metrónomos (v1/metronomo/grabar.js) y sirve igual para
 * Practica (grabar encima de la canción) o cualquier app con un AudioContext.
 *
 * Todo con Web Audio (AudioWorklet, o ScriptProcessor si no hay): MediaRecorder falla en iPhone al
 * reabrir la PWA. Cada pista se guarda aparte (lo que suena y el micrófono) para poder, después,
 * cuadrar el desfase del micro (lo que se toca se oye tarde y entra tarde) y el volumen de cada una.
 *
 * window.Grabacion:
 *   microfono()                        -> MediaStream sin filtros (eco, ruido y ganancia apagados)
 *   grabar({ctx, fuente, flujo, maxSeg, alLimite, pitido})   maxSeg: 600 (MAX_SEG, 10 minutos) si no se dice
 *        pitido: true = pitido corto antes y después para cuadrar el micro (si no está apagado en ajustes);
 *        se recorta solo. La base debe empezar en grabador.desde (hora del ctx) o tras await grabador.listo
 *   dialogo(clase, html)               ventana con el estilo del panel (la usa exportar.js)
 *   aviso(texto)                       aviso corto abajo de la pantalla
 *                                      -> grabador {segundos(), parar() -> Promise<toma>, cancelar()}
 *        fuente: AudioNode con lo que suena (se le engancha, no se corta nada); flujo: MediaStream
 *        (si falta: Musica.microfono si existe, si no se pide). El micro se apaga al parar.
 *   toma = {sr, fuente: Float32Array, mic: Float32Array, latencia}  (latencia: s que se adelanta el micro)
 *   mezclar(toma, {volFuente, volMic, desfaseMs}) -> Float32Array mono (sin pasar de 0,95)
 *   codificar(pcm, sr)                 -> Promise<{blob, ext}>  Opus en .ogg (WebCodecs; lo abre WhatsApp),
 *                                         si no MP3 (lib/lame.min.js en un Worker), si no WAV
 *   compartir(blob, nombre, texto)     -> 'compartido' | 'cancelado' | 'descargado'
 *   descargar(blob, nombre)
 *   panel(toma, {titulo, fuenteNombre, nombre, texto, id, datos, clave, volFuente})
 *        ventana con escuchar, volumen de lo que suena, «Ajustar a tiempo», Compartir, Guardar en el
 *        dispositivo y Borrar. La mezcla se guarda sola en «Mis grabaciones» (id: la toma ya guardada;
 *        toma.mic null = una sola pista, sin ajustes). imagen: {blob, t0, rate} = lo grabado con la cámara (camara.js): botón
 *        «Vídeo», y se guarda con la toma (base 'musica-imagenes')
 *
 *   guardarVideo(toma, {nombre, datos, volFuente, imagen}) -> Promise<id>   guarda una toma con su imagen sin sacar el panel
 *
 * «Mis grabaciones», compartidas por TODAS las apps (mismo origen rvillalba1983.github.io = misma
 * IndexedDB 'musica-grabaciones'): se graba el ritmo en un metrónomo y se canta encima en Afina.
 *   biblioteca.guardar({id?, nombre, app, pcm, sr, datos}) -> id   lista() -> [{id, nombre, app, fecha, seg, datos}]
 *        datos: lo que la app quiera dejar para las demás (metrónomos: {palo, marcaje, bpm})
 *   biblioteca.cargar(id) -> {…, pcm: Float32Array}   borrar(id)   renombrar(id, nombre)
 *   biblioteca.importar(File) -> id   (cualquier audio que el navegador sepa abrir)
 *   ajustes.get() / ajustes.set({desfaseMs})  ajustes comunes a todas las apps (localStorage 'musica-comun:grabacion')
 *        retraso: {ms, salidaMs} último retraso real del micro medido en este aparato (alinear o «Medir el
 *        retraso» de Practica) y la latencia de salida que decía el navegador entonces
 *   retrasoPrevisto(ctx, latSalida, entrada)  s: lo medido si lo hay (corregido si cambió la salida, p. ej.
 *        auriculares Bluetooth), si no lo que dice el navegador
 *   alinear(toma) -> Promise<bool>  mide el retraso real en la propia toma (lo que el micro oyó de la
 *        base) y lo pone en toma.latencia; false si no se pudo (auriculares): queda el previsto
 *   pitido                             el pitido para cuadrar, para quien capture por su cuenta (Practica):
 *        activo() / poner(bool)        ajuste común a todas las apps (de serie, encendido)
 *        tocar(ctx, pista, espera) -> Promise<{t, desde, listo, oido(previsto)} | null>   suena en t y se manda
 *             también a pista (AudioNode: lo que se captura como base); desde: hora en que puede empezar la base
 *        enchufarPitido(caja) (en Grabacion)   pone en marcha el interruptor input.gr-pit que haya en caja
 *        cuadrar(mic, pista, sr, i0, i1, previsto, salida) -> {seg, mic, desde, hasta, derivaMs}
 *             i0/i1: muestra aproximada de cada pitido (la exacta se busca en la pista digital);
 *             seg: retraso medido (null si no se oyó); mic: con la deriva corregida; desde/hasta: recorte
 *   biblioteca.on('cambio', fn)   avisa al guardar o borrar (también desde otras pestañas)
 *   grabarEncima(id, {ctx, salida, texto})  suena esa grabación, se graba el micro encima y sale el panel
 *                                      (id null: graba solo el micrófono). ctx puede ser una función
 *   lista(contenedor, {ctx, texto, conGrabar})  la lista (conGrabar: botón «Grabar» solo con el micro arriba) con Escuchar, Grabar encima, Compartir, Borrar y «Abrir un audio».
 *        filtro(m), nota: solo las que cumplan, con ese texto arriba (video-solo.js)
 */
(function () {
  'use strict';
  if (window.Grabacion) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);
  const BASE = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/grabacion.js');
  const LAME = new URL('lib/lame.min.js', BASE).href;

  // ---------- textos en otros idiomas: grabacion-i18n/<idioma>.js (inglés a mano; el resto, traducción
  // automática desde el inglés). Se carga mientras se lee la página, como los diccionarios de i18n.js.
  if (window.I18N && window.I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('grabacion-i18n/' + window.I18N.lang + '.js', BASE).href + '"><\/script>');
  }

  // ---------- micrófono ----------
  async function microfono() {
    if (pitido.activo()) cargarEco().catch(() => {});   // para tenerlo a mano al empezar
    if (window.Musica && window.Musica.microfono) return window.Musica.microfono.pedir('grabacion');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(tr('Este navegador no deja usar el micrófono.'));
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
      });
    } catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw new Error(tr('No hay permiso para el micrófono. Actívalo en los ajustes del navegador para esta web.'));
      if (e && e.name === 'NotFoundError') throw new Error(tr('No se encuentra ningún micrófono.'));
      throw e;
    }
  }
  function soltarMicro(flujo, propio) {
    if (window.Musica && window.Musica.microfono && !propio) { window.Musica.microfono.soltar('grabacion'); return; }
    if (flujo) flujo.getTracks().forEach(t => t.stop());
  }

  // ---------- captura ----------
  // Dos canales: 0 = lo que suena, 1 = micrófono. Se guardan en Int16 (la mitad de memoria).
  const TROZO = 8192;
  const WORKLET = `
    const a16 = x => (x > 1 ? 32767 : x < -1 ? -32768 : (x * 32767) | 0);
    class GrabacionCaptura extends AudioWorkletProcessor {
      constructor() { super(); this.n = 0; this.vivo = true; this.nuevo();
        this.port.onmessage = e => { if (e.data === 'fin') { this.enviar(); this.vivo = false; this.port.postMessage('fin'); } }; }
      nuevo() { this.a = new Int16Array(${TROZO}); this.b = new Int16Array(${TROZO}); }
      enviar() { if (!this.n) return; this.port.postMessage([this.a.subarray(0, this.n), this.b.subarray(0, this.n)], [this.a.buffer, this.b.buffer]); this.n = 0; this.nuevo(); }
      process(ins) {
        if (!this.vivo) return false;
        const i = ins[0], c0 = i && i[0], c1 = i && i[1];
        const len = c0 ? c0.length : 128;          // sin entrada activa: silencio, para no perder el paso
        for (let k = 0; k < len; k++) {
          this.a[this.n] = c0 ? a16(c0[k]) : 0;
          this.b[this.n] = c1 ? a16(c1[k]) : 0;
          if (++this.n === ${TROZO}) this.enviar();
        }
        return true;
      }
    }
    registerProcessor('grabacion-captura', GrabacionCaptura);`;
  const cargados = new WeakSet();

  async function nodoCaptura(ctx, alTrozo) {
    if (ctx.audioWorklet && window.AudioWorkletNode) {
      try {
        if (!cargados.has(ctx)) {
          const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
          await ctx.audioWorklet.addModule(url);
          cargados.add(ctx);
        }
        const n = new AudioWorkletNode(ctx, 'grabacion-captura', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
          channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete'
        });
        let finOk = null;
        n.port.onmessage = e => { if (e.data === 'fin') { if (finOk) finOk(); } else alTrozo(e.data[0], e.data[1]); };
        return { nodo: n, fin: () => new Promise(ok => { finOk = ok; n.port.postMessage('fin'); setTimeout(ok, 500); }) };
      } catch (e) { console.warn('Grabacion: sin AudioWorklet', e); }
    }
    // Navegadores viejos: ScriptProcessor (obsoleto pero universal)
    const n = ctx.createScriptProcessor(4096, 2, 1);
    n.channelCountMode = 'explicit'; n.channelInterpretation = 'discrete';
    const a16 = x => (x > 1 ? 32767 : x < -1 ? -32768 : (x * 32767) | 0);
    n.onaudioprocess = e => {
      const c0 = e.inputBuffer.getChannelData(0), c1 = e.inputBuffer.getChannelData(1);
      const a = new Int16Array(c0.length), b = new Int16Array(c0.length);
      for (let k = 0; k < c0.length; k++) { a[k] = a16(c0[k]); b[k] = a16(c1[k]); }
      alTrozo(a, b);
    };
    return { nodo: n, fin: () => Promise.resolve() };
  }

  // Lito, 20-dic: cada grabación dura como mucho 10 minutos (se guarda en el aparato, no en el servidor)
  const MAX_SEG = 600;

  async function grabar(o) {
    const ctx = o.ctx, propio = !o.flujo && !(window.Musica && window.Musica.microfono);
    const flujo = o.flujo || await microfono();
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) {} }
    const trozosA = [], trozosB = [];
    let muestras = 0, parado = false, pit = null;
    const maxSeg = o.maxSeg || MAX_SEG, previo = () => (pit ? P_ESPERA + P_CORTE : 0);
    const cap = await nodoCaptura(ctx, (a, b) => {
      if (parado) return;
      trozosA.push(a); trozosB.push(b); muestras += a.length;
      if (muestras >= (maxSeg + previo()) * ctx.sampleRate && o.alLimite) { const f = o.alLimite; o.alLimite = null; f(); }
    });
    // Cada pista a mono por separado y luego juntas en dos canales
    const mono = () => { const g = ctx.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; g.channelInterpretation = 'speakers'; return g; };
    const mA = mono(), mB = mono(), junta = ctx.createChannelMerger(2), mudo = ctx.createGain();
    mudo.gain.value = 0;
    const mic = ctx.createMediaStreamSource(flujo);
    if (o.fuente) o.fuente.connect(mA);
    mic.connect(mB);
    mA.connect(junta, 0, 0); mB.connect(junta, 0, 1);
    junta.connect(cap.nodo); cap.nodo.connect(mudo); mudo.connect(ctx.destination);   // sin conectar no avanza; el micro no se oye

    // latencia de entrada del micro (si el navegador la da)
    const pista = flujo.getAudioTracks()[0];
    const ajustes = pista && pista.getSettings ? pista.getSettings() : {};
    const entrada = typeof ajustes.latency === 'number' ? ajustes.latency : 0.02;

    function desmontar() {
      try { if (o.fuente) o.fuente.disconnect(mA); } catch (e) {}
      [mic, mA, mB, junta, cap.nodo, mudo].forEach(n => { try { n.disconnect(); } catch (e) {} });
      soltarMicro(flujo, propio);
    }
    const unir = l => {
      const n = l.reduce((s, x) => s + x.length, 0), f = new Float32Array(n);
      let p = 0;
      for (const x of l) { for (let k = 0; k < x.length; k++) f[p + k] = x[k] / 32768; p += x.length; }
      return f;
    };
    const tIni = ctx.currentTime;
    if (o.pitido) pit = await pitido.tocar(ctx, mA, P_ESPERA);
    return {
      flujo,                 // el micro (para grabar además con la cámara)
      conPitido: !!pit,
      desde: pit ? pit.desde : 0,
      listo: pit ? pit.listo : Promise.resolve(),
      segundos: () => Math.max(0, muestras / ctx.sampleRate - previo()),
      async parar(latenciaSalida) {
        const sr = ctx.sampleRate, salida = salidaNav(ctx), previsto = retrasoPrevisto(ctx, latenciaSalida, entrada);
        const fin = pit ? await pitido.tocar(ctx, mA) : null;
        if (fin) await fin.oido(previsto);
        await cap.fin();
        parado = true;
        desmontar();
        const toma = { sr, fuente: unir(trozosA), mic: unir(trozosB), salida, latencia: previsto, inicio: tIni };   // inicio: hora del ctx de la primera muestra
        if (pit) {
          const i = t => Math.round((t - tIni) * sr);
          const c = pitido.cuadrar(toma.mic, toma.fuente, sr, i(pit.t), fin ? i(fin.t) : null, previsto, salida);
          toma.inicio += c.desde / sr;
          toma.fuente = toma.fuente.subarray(c.desde, c.hasta);
          toma.mic = c.mic.subarray(c.desde, c.hasta + Math.round((c.seg == null ? previsto : c.seg) * sr));
          toma.pitido = { oido: c.seg != null, derivaMs: c.derivaMs };
          if (c.seg != null) { toma.latencia = c.seg; toma.latenciaAuto = true; }
        }
        return toma;
      },
      cancelar() { parado = true; desmontar(); trozosA.length = trozosB.length = 0; }
    };
  }

  // ---------- retraso del micro ----------
  // Lo que se toca encima entra tarde: la base tarda en salir por el altavoz (salida) y lo tocado en
  // entrar por el micro (entrada). Lo que dice el navegador se suele quedar corto (en Android, decenas
  // de ms), así que se mide de verdad cuando se puede: en cada toma, con lo que el micro oyó de la base,
  // y se recuerda para cuando no se puede (con auriculares el micro no oye la base).
  const salidaNav = ctx => (ctx && (ctx.outputLatency || 0) + (ctx.baseLatency || 0)) || 0;
  function retrasoPrevisto(ctx, latSalida, entrada) {
    const r = ajustes.get().retraso;
    if (r && r.ms > 0) return Math.max(0, Math.min(P_MAX, r.ms / 1000 + salidaNav(ctx) - (r.salidaMs || 0) / 1000));
    return Math.max(0, (latSalida == null ? salidaNav(ctx) : latSalida) + (entrada == null ? 0.02 : entrada));
  }
  function recordarRetraso(seg, salida) {
    ajustes.set({ retraso: { ms: Math.round(seg * 10000) / 10, salidaMs: Math.round((salida || 0) * 10000) / 10 } });
  }
  async function alinear(toma) {
    if (!toma || !toma.mic || !toma.fuente || !toma.fuente.length) return false;
    if (toma.latenciaAuto) return true;
    // el pitido se oye mucho mejor que la base: si no se oyó, lo que saliera de la base sería inventado
    if (toma.pitido) return false;
    let r = null;
    try { r = (await cargarEco()).medir(toma.fuente, toma.mic, toma.sr, toma.latencia); } catch (e) { console.warn('Grabacion: alinear', e); }
    if (!r) return false;
    toma.latenciaPrevista = toma.latencia;
    toma.latencia = r.seg;
    toma.latenciaAuto = true;
    recordarRetraso(r.seg, toma.salida);
    return true;
  }

  // ---------- pitido para cuadrar (idea de Lito, 22-dic) ----------
  // Un chirrido corto que no se parece a nada musical, antes y después de lo que se graba. El primero dice
  // el retraso del micro sin dudas (con un clic que se repite, la base sola puede confundir un golpe con el
  // siguiente); el segundo, si el micro y el altavoz se han ido separando. Eco.pitido / Eco.buscarPitido.
  const P_MAX = 1.5;   // mayor retraso que se busca: un altavoz Bluetooth pasa de 0,8 s y el pitido se quedaba en la toma
  const P_CORTE = 0.6, P_BASE = 0.75, P_ESPERA = 0.3;   // s desde el pitido: hasta dónde se recorta y cuándo empieza la base;
  // espera: el micro recién abierto tarda un momento en asentarse (el retraso puede saltar unos ms)
  const pitido = {
    activo: () => ajustes.get().pitido !== false,
    poner: si => ajustes.set({ pitido: !!si }),
    async tocar(ctx, pista, espera) {
      if (!pitido.activo()) return null;
      let E = null;
      try { E = await Promise.race([cargarEco(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) {}
      if (!E || !E.pitido || ctx.state !== 'running') return null;   // eco.js de antes, aún en la caché
      const sr = ctx.sampleRate, x = E.pitido(sr), b = ctx.createBuffer(1, x.length, sr);
      b.getChannelData(0).set(x);
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = b; g.gain.value = 0.35; s.connect(g); g.connect(ctx.destination);
      if (pista) g.connect(pista);   // también en la pista digital: ahí se ve en qué muestra exacta sonó
      const t = Math.ceil((ctx.currentTime + (espera || 0.08)) * sr) / sr;
      s.start(t);
      const hasta = h => new Promise(ok => setTimeout(ok, Math.max(0, (h - ctx.currentTime) * 1000)));
      return { t, desde: t + P_BASE, listo: hasta(t + P_BASE - 0.05),
               oido: previsto => hasta(t + x.length / sr + Math.min(P_MAX, (previsto || 0) + 0.25)) };
    },
    cuadrar(mic, pista, sr, i0, i1, previsto, salida) {
      const E = window.Eco, n = mic.length;
      // La hora del ctx no vale como posición: al arrancar, el navegador se salta trozos (~10 ms)
      const exacta = i => {
        const a = Math.max(0, i - Math.round(0.3 * sr)), p = E.buscarPitido(pista, sr, a, 0, 0.6, true);
        return p ? a + Math.round(p.seg * sr) : i;
      };
      i0 = exacta(i0); if (i1 != null) i1 = exacta(i1);
      const desde = Math.min(n, Math.max(0, i0 + Math.round(P_CORTE * sr)));
      const r = { seg: null, mic, desde, hasta: i1 == null ? n : Math.max(desde, Math.min(n, i1)), derivaMs: 0 };
      try {
        const a = E.buscarPitido(mic, sr, i0, 0, P_MAX);
        const b = i1 == null ? null : a ? E.buscarPitido(mic, sr, i1, Math.max(0, a.seg - 0.12), a.seg + 0.12) : E.buscarPitido(mic, sr, i1, 0, P_MAX);
        if (a || b) { r.seg = (a || b).seg; recordarRetraso(r.seg, salida); }
        // deriva: se han separado poco a poco (como mucho 0,4 ms por segundo). Un salto mayor es un corte
        // suelto y no se sabe dónde fue: no se toca.
        const dif = a && b ? b.seg - a.seg : 0, largo = (i1 - i0) / sr;
        if (Math.abs(dif) > 0.003 && Math.abs(dif) <= 0.005 + largo * 0.0004) {
          const out = new Float32Array(n), k = dif * sr / (i1 - i0);
          for (let i = 0; i < n; i++) {
            const x = i + k * (i - i0), j = Math.floor(x), f = x - j;
            out[i] = j >= 0 && j < n - 1 ? mic[j] * (1 - f) + mic[j + 1] * f : 0;
          }
          r.mic = out; r.derivaMs = Math.round(dif * 10000) / 10;
        }
      } catch (e) { console.warn('Grabacion: pitido', e); }
      return r;
    }
  };

  // ---------- mezcla ----------
  function pico(x) { let m = 0; for (let i = 0; i < x.length; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > m) m = v; } return m; }
  function mezclar(toma, op) {
    op = op || {};
    // pistaDigital:false = no se mezcla la pista digital limpia; eco:true = el micro sin lo que sonó por el altavoz
    const volF = op.pistaDigital === false ? 0 : (op.volFuente == null ? 0.6 : op.volFuente);
    const volM = op.volMic == null ? 1 : op.volMic;
    if (!toma.mic) return toma.fuente.slice();
    const mic = op.eco && toma.micLimpio ? toma.micLimpio : toma.mic;
    // El micro se iguala (pico 0,9, como mucho x8): en el móvil entra flojo
    const pm = pico(mic), gM = volM * (pm > 0.001 ? Math.min(8, 0.9 / pm) : 1);
    // Lo que se toca entra tarde (salida + entrada): el micro se adelanta
    const d = Math.round((toma.latencia + (op.desfaseMs || 0) / 1000) * toma.sr);
    const n = Math.max(0, Math.min(toma.fuente.length, mic.length - d));
    const out = new Float32Array(n);
    const F = toma.fuente, Mi = mic;
    for (let i = 0; i < n; i++) {
      const j = i + d;
      out[i] = volF * F[i] + (j >= 0 && j < Mi.length ? gM * Mi[j] : 0);
    }
    const p = pico(out);
    if (p > 0.95) { const k = 0.95 / p; for (let i = 0; i < n; i++) out[i] *= k; }
    // fundido de 10 ms al principio y al final (sin chasquidos)
    const f = Math.min(n >> 1, Math.round(toma.sr * 0.01));
    for (let i = 0; i < f; i++) { const k = i / f; out[i] *= k; out[n - 1 - i] *= k; }
    return out;
  }

  // ---------- codificar ----------
  async function a48k(pcm, sr) {
    if (sr === 48000) return pcm;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const n = Math.ceil(pcm.length * 48000 / sr);
    const oc = new OAC(1, n, 48000);
    const b = oc.createBuffer(1, pcm.length, sr);
    b.getChannelData(0).set(pcm);
    const s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start();
    return (await oc.startRendering()).getChannelData(0);
  }

  // Ogg (RFC 3533) con Opus (RFC 7845)
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; t[i] = r >>> 0; }
    return t;
  })();
  function paginaOgg(paquetes, tipo, granulo, serie, num) {
    const lazos = [];
    paquetes.forEach(p => { let l = p.length; while (l >= 255) { lazos.push(255); l -= 255; } lazos.push(l); });
    const cuerpo = paquetes.reduce((s, p) => s + p.length, 0);
    const b = new Uint8Array(27 + lazos.length + cuerpo), v = new DataView(b.buffer);
    b.set([0x4f, 0x67, 0x67, 0x53]); b[4] = 0; b[5] = tipo;
    v.setUint32(6, granulo % 4294967296, true); v.setUint32(10, Math.floor(granulo / 4294967296), true);
    v.setUint32(14, serie, true); v.setUint32(18, num, true); v.setUint32(22, 0, true);
    b[26] = lazos.length; b.set(lazos, 27);
    let p = 27 + lazos.length;
    paquetes.forEach(q => { b.set(q, p); p += q.length; });
    let c = 0;
    for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255]) >>> 0;
    v.setUint32(22, c, true);
    return b;
  }
  function ogg(paquetes, preSkip, total) {
    const serie = (Math.random() * 0xffffffff) >>> 0, txt = new TextEncoder();
    const cab = new Uint8Array(19), cv = new DataView(cab.buffer);
    cab.set(txt.encode('OpusHead')); cab[8] = 1; cab[9] = 1;
    cv.setUint16(10, preSkip, true); cv.setUint32(12, 48000, true); cv.setInt16(16, 0, true); cab[18] = 0;
    const vendedor = txt.encode('musica-comun');
    const tags = new Uint8Array(8 + 4 + vendedor.length + 4), tv = new DataView(tags.buffer);
    tags.set(txt.encode('OpusTags')); tv.setUint32(8, vendedor.length, true); tags.set(vendedor, 12); tv.setUint32(12 + vendedor.length, 0, true);
    const paginas = [paginaOgg([cab], 2, 0, serie, 0), paginaOgg([tags], 0, 0, serie, 1)];
    const fin = preSkip + total;
    let g = 0, num = 2, grupo = [], seg = 0;
    paquetes.forEach((p, i) => {
      const s = Math.floor(p.datos.length / 255) + 1;
      if (seg + s > 255 || grupo.length >= 50) { paginas.push(paginaOgg(grupo, 0, Math.min(g, fin), serie, num++)); grupo = []; seg = 0; }
      grupo.push(p.datos); seg += s; g += p.muestras;
      if (i === paquetes.length - 1) paginas.push(paginaOgg(grupo, 4, Math.min(g, fin), serie, num++));
    });
    return new Blob(paginas, { type: 'audio/ogg' });
  }

  async function opus(pcm, sr) {
    if (!window.AudioEncoder || !window.AudioData) return null;
    const conf = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 96000 };
    try { if (!(await AudioEncoder.isConfigSupported(conf)).supported) return null; } catch (e) { return null; }
    const x = await a48k(pcm, sr);
    const paquetes = [];
    let preSkip = 312, fallo = null;
    const enc = new AudioEncoder({
      output(chunk, meta) {
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && d.byteLength >= 12) {
          const u = new Uint8Array(d.buffer ? d.buffer : d, d.byteOffset || 0, d.byteLength);
          if (String.fromCharCode.apply(null, u.subarray(0, 8)) === 'OpusHead') preSkip = u[10] | (u[11] << 8);
        }
        const datos = new Uint8Array(chunk.byteLength); chunk.copyTo(datos);
        paquetes.push({ datos, muestras: chunk.duration ? Math.round(chunk.duration * 48000 / 1e6) : 960 });
      },
      error(e) { fallo = e; }
    });
    enc.configure(conf);
    const PASO = 48000;
    for (let i = 0; i < x.length; i += PASO) {
      const trozo = x.slice(i, Math.min(x.length, i + PASO));
      const ad = new AudioData({ format: 'f32', sampleRate: 48000, numberOfFrames: trozo.length, numberOfChannels: 1,
                                 timestamp: Math.round(i * 1e6 / 48000), data: trozo });
      enc.encode(ad); ad.close();
    }
    await enc.flush(); enc.close();
    if (fallo || !paquetes.length) return null;
    return ogg(paquetes, preSkip, x.length);
  }

  function mp3(pcm, sr) {
    if (!window.Worker || [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].indexOf(sr) < 0) return Promise.resolve(null);
    const src = `importScripts(${JSON.stringify(LAME)});
      onmessage = e => {
        const x = e.data.pcm, enc = new lamejs.Mp3Encoder(1, e.data.sr, 96), out = [], b = new Int16Array(1152);
        for (let i = 0; i < x.length; i += 1152) {
          const n = Math.min(1152, x.length - i);
          for (let k = 0; k < n; k++) { const v = x[i + k]; b[k] = v > 1 ? 32767 : v < -1 ? -32768 : v * 32767; }
          const r = enc.encodeBuffer(n === 1152 ? b : b.subarray(0, n)); if (r.length) out.push(new Uint8Array(r));
        }
        const r = enc.flush(); if (r.length) out.push(new Uint8Array(r));
        postMessage(out);
      };`;
    return new Promise(ok => {
      let w;
      try { w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); } catch (e) { ok(null); return; }
      w.onmessage = e => { w.terminate(); ok(new Blob(e.data, { type: 'audio/mpeg' })); };
      w.onerror = () => { w.terminate(); ok(null); };
      w.postMessage({ pcm, sr });
    });
  }

  function wav(pcm, sr) {
    const n = pcm.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const e = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    e(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); e(8, 'WAVE'); e(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    e(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x * 32767, true); }
    return new Blob([b], { type: 'audio/wav' });
  }

  async function codificar(pcm, sr) {
    let b = null;
    try { b = await opus(pcm, sr); } catch (e) { console.warn('Grabacion: Opus', e); }
    if (b) return { blob: b, ext: 'ogg' };
    try { b = await mp3(pcm, sr); } catch (e) { console.warn('Grabacion: MP3', e); }
    if (b) return { blob: b, ext: 'mp3' };
    return { blob: wav(pcm, sr), ext: 'wav' };
  }

  // ---------- compartir ----------
  function descargar(blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function puedeCompartir(blob, nombre) {
    try {
      const f = new File([blob], nombre, { type: blob.type });
      return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] }));
    } catch (e) { return false; }
  }
  async function compartir(blob, nombre, texto) {
    const f = new File([blob], nombre, { type: blob.type });
    if (puedeCompartir(blob, nombre)) {
      try { await navigator.share({ files: [f], title: nombre, text: texto || '' }); return 'compartido'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
    }
    descargar(blob, nombre);
    return 'descargado';
  }

  // ---------- biblioteca (compartida por todas las apps del mismo origen) ----------
  const DBN = 'musica-grabaciones';
  let dbp = null;
  function abrirDB() {
    dbp = dbp || new Promise((ok, mal) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', { keyPath: 'id' }); d.createObjectStore('audio', { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    return dbp;
  }
  function txDB(modo, fn) {
    return abrirDB().then(d => new Promise((ok, mal) => {
      const t = d.transaction(['meta', 'audio'], modo);
      const r = fn(t.objectStore('meta'), t.objectStore('audio'));
      t.oncomplete = () => ok(r instanceof IDBRequest ? r.result : r);
      t.onerror = () => mal(t.error); t.onabort = () => mal(t.error);
    }));
  }
  const oyentes = [];
  let canal = null;
  try { canal = new BroadcastChannel(DBN); canal.onmessage = () => oyentes.forEach(f => f()); } catch (e) {}
  function avisarCambio() { oyentes.forEach(f => { try { f(); } catch (e) {} }); if (canal) canal.postMessage(1); }
  const aI16 = x => { const r = new Int16Array(x.length); for (let i = 0; i < x.length; i++) { const v = x[i]; r[i] = v > 1 ? 32767 : v < -1 ? -32768 : v * 32767; } return r; };
  const deI16 = x => { const r = new Float32Array(x.length); for (let i = 0; i < x.length; i++) r[i] = x[i] / 32768; return r; };
  const WEB = () => location.pathname.split('/').filter(Boolean)[0] || '';
  const APPN = () => (window.MusicaApp && window.MusicaApp.nombre) || document.title;

  // La imagen de lo grabado con la cámara va en otra base (así las versiones de esta página que estén en la caché
  // siguen abriendo la de siempre): {id: el de la grabación, blob, tramos (los de Video.montar), web: la carpeta de la app que lo hizo}
  let dbi = null;
  const imagenes = {
    tx(modo, fn) {
      dbi = dbi || new Promise((ok, mal) => {
        const r = indexedDB.open('musica-imagenes', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('imagen', { keyPath: 'id' });
        r.onsuccess = () => ok(r.result); r.onerror = () => { dbi = null; mal(r.error); };
      });
      return dbi.then(d => new Promise((ok, mal) => {
        const t = d.transaction('imagen', modo), r = fn(t.objectStore('imagen'));
        t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error);
      }));
    },
    guardar: x => imagenes.tx('readwrite', s => s.put(Object.assign({ web: WEB() }, x))),
    cargar: id => imagenes.tx('readonly', s => s.get(id)),
    borrar: id => imagenes.tx('readwrite', s => s.delete(id)),
    ids: () => imagenes.tx('readonly', s => s.getAllKeys()).then(l => l || [], () => [])
  };
  // los vídeos de antes de guardar la carpeta: por el nombre de la app
  const webDe = n => { const a = (window.AppsLito || []).find(x => x[1] === n || x[2] === n); return a ? a[0] : WEB(); };
  // video.js (con panel.js) solo se carga al hacer un vídeo
  const guion = src => new Promise((ok, mal) => {
    const s = document.createElement('script'); s.charset = 'utf-8'; s.src = new URL(src, BASE).href;
    s.onload = ok; s.onerror = () => mal(new Error(src)); document.head.appendChild(s);
  });
  const cargarVideo = async () => { if (!window.PanelKit) await guion('panel.js'); if (!window.Video) await guion('video.js'); return window.Video; };
  // compas: lo que dibuja compas-video.js encima de la imagen (el metrónomo «En círculo» o «En fila»), o nada; conCompas es la vista elegida ('' sin él)
  const conVista = x => (x.conCompas && x.compas ? Object.assign({}, x.compas, { vista: x.conCompas === 'fila' ? 'fila' : 'circulo' }) : null);
  async function hacerVideo(blob, tramos, pcm, sr, nombre, compas, alCerrar, web) {
    const V = await cargarVideo();
    if (compas && !window.CompasVideo) await guion('compas-video.js');
    const encima = compas ? window.CompasVideo.crear(compas) : null;
    return V.panel({ nombre: aArchivo(nombre), alCerrar, preparar: (progreso, senal) => V.montar({ archivo: blob, tramos, canales: [pcm], sr, margen: 1, encima, web, progreso, senal }) });
  }

  // guarda una toma con su imagen sin sacar el panel: cuadra y mezcla con los ajustes de siempre
  async function guardarVideo(toma, o) {
    if (toma.mic) await alinear(toma);
    const des = ajustes.get().desfaseMs || 0, pcm = mezclar(toma, { volFuente: o.volFuente, desfaseMs: des });
    const id = await biblioteca.guardar({ nombre: o.nombre, datos: o.datos, pcm, sr: toma.sr });
    try { await imagenes.guardar({ id, blob: o.imagen.blob, tramos: [{ t: o.imagen.t0 - (toma.mic ? toma.latencia + des / 1000 : 0), pos: 0, rate: o.imagen.rate }] }); }
    catch (e) { await biblioteca.borrar(id).catch(() => {}); throw new Error(tr('No queda sitio en este aparato para guardar el vídeo. Compártelo o descárgalo ahora.')); }
    avisarCambio();
    return id;
  }

  // dos vídeos a la vez, para ver el progreso (comparar.js)
  async function comparar(videos) {
    callar();
    if (!window.PanelKit) await guion('panel.js');
    if (!window.Comparar) await guion('comparar.js');
    return window.Comparar.abrir({
      videos: videos.map(m => ({ id: m.id, nombre: m.nombre, fecha: m.fecha, etiqueta: fechaCorta(m.fecha) + ' · ' + m.nombre })),
      cargar: async id => { const [t, im] = await Promise.all([biblioteca.cargar(id), imagenes.cargar(id)]); return { pcm: t.pcm, sr: t.sr, blob: im.blob, tramos: im.tramos, compas: im.compas }; }
    });
  }

  const biblioteca = {
    async guardar(o) {
      const id = o.id || ('g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      const previo = o.id ? await txDB('readonly', m => m.get(o.id)) : null;
      const meta = { id, nombre: o.nombre || tr('Grabación'), app: o.app || APPN(), fecha: (previo && previo.fecha) || Date.now(),
                     seg: o.pcm.length / o.sr, sr: o.sr, datos: o.datos || (previo && previo.datos) || null };
      const pcm = aI16(o.pcm);
      await txDB('readwrite', (m, a) => { m.put(meta); a.put({ id, sr: o.sr, pcm: pcm.buffer }); });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      avisarCambio();
      return id;
    },
    async lista() { const l = await txDB('readonly', m => m.getAll()); return (l || []).sort((x, y) => y.fecha - x.fecha); },
    async cargar(id) {
      const r = await txDB('readonly', (m, a) => ({ m: m.get(id), a: a.get(id) }));
      if (!r.m.result || !r.a.result) return null;
      return Object.assign({}, r.m.result, { sr: r.a.result.sr, pcm: deI16(new Int16Array(r.a.result.pcm)) });
    },
    async borrar(id) { await txDB('readwrite', (m, a) => { m.delete(id); a.delete(id); }); await imagenes.borrar(id).catch(() => {}); avisarCambio(); },
    async renombrar(id, nombre) {
      const m0 = await txDB('readonly', m => m.get(id));
      if (!m0) return;
      m0.nombre = nombre; await txDB('readwrite', m => m.put(m0)); avisarCambio();
    },
    // apunta algo junto a la grabación sin tocar el audio (las notas de «Pasar a notas»)
    async anotar(id, datos) {
      await txDB('readwrite', m => { const r = m.get(id); r.onsuccess = () => { const x = r.result; if (x) { x.datos = Object.assign({}, x.datos, datos); m.put(x); } }; });
      avisarCambio();
    },
    async importar(file) {
      const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
      try {
        const b = await ac.decodeAudioData(await file.arrayBuffer());
        const pcm = new Float32Array(b.length);
        for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) pcm[i] += d[i] / b.numberOfChannels; }
        return await biblioteca.guardar({ nombre: file.name.replace(/\.[^.]+$/, ''), app: tr('Archivo'), pcm, sr: b.sampleRate });
      } finally { ac.close().catch(() => {}); }
    },
    on(ev, fn) { if (ev === 'cambio') oyentes.push(fn); }
  };

  // ---------- escuchar ----------
  let oido = null;
  function oir(pcm, sr, alFin, desde) {
    callar();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const b = ac.createBuffer(1, pcm.length, sr);
    b.getChannelData(0).set(pcm);
    const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination);
    desde = Math.max(0, Math.min(desde || 0, pcm.length / sr - 0.05));
    const yo = { ac, s, alFin, segundos: () => Math.min(pcm.length / sr, desde + ac.currentTime) };
    s.onended = () => { if (oido === yo) callar(); };
    s.start(0, desde); oido = yo;
    return yo;
  }
  function callar() {
    if (!oido) return;
    const o = oido; oido = null;
    try { o.s.stop(); } catch (e) {}
    o.ac.close().catch(() => {});
    if (o.alFin) o.alFin();
  }

  // ---------- estilos ----------
  const CSS = `
  .gr-panel{border:0;border-radius:18px;padding:0;max-width:min(440px,calc(100vw - 24px));width:100%;max-height:calc(100dvh - 24px);
    background:var(--cal,var(--tarjeta,#fff));color:var(--tinta,#222);box-shadow:0 20px 60px rgba(0,0,0,.35);font:inherit}
  .gr-panel::backdrop{background:rgba(20,12,8,.55)}
  .gr-panel form{padding:20px 20px 16px;display:grid;gap:14px}
  .gr-panel h2{margin:0;font-family:var(--display,var(--titulo,inherit));font-weight:400;font-size:1.45rem;line-height:1.2}
  .gr-panel .gr-dur{margin:-8px 0 0;color:var(--polvo,var(--tinta-2,#666));font-size:.92rem}
  .gr-panel label{display:grid;gap:4px;font-size:.95rem}
  .gr-panel label span{display:flex;justify-content:space-between;gap:8px}
  .gr-panel output{color:var(--polvo,var(--tinta-2,#666));font-variant-numeric:tabular-nums}
  .gr-panel input[type=range]{width:100%;accent-color:var(--almagra,var(--rojo,#b33))}
  .gr-panel input[type=text]{font:inherit;padding:8px 10px;border-radius:10px;border:1.5px solid var(--linea,var(--borde,#ccc));background:#fff;color:inherit}
  .gr-panel .gr-ayuda{margin:-8px 0 0;font-size:.82rem;color:var(--polvo,var(--tinta-2,#666))}
  .gr-panel .gr-sw{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:.95rem}
  .gr-panel .gr-sw input{width:20px;height:20px;flex:none}
  .gr-panel .gr-ayuda-eco{margin-top:2px}
  .gr-panel button,.gr-lista button,.gr-lista .gr-abrir{min-height:44px;border-radius:999px;border:1.5px solid var(--linea,var(--borde,#ccc));background:var(--cal-2,var(--boton,#f4f4f4));
    padding:8px 16px;font:inherit;font-weight:600;cursor:pointer;color:inherit}
  .gr-panel button:disabled{opacity:.55;cursor:progress}
  .gr-panel .gr-principal{background:var(--almagra,var(--rojo,#b33));border-color:var(--almagra,var(--rojo,#b33));color:#fff}
  .gr-panel .gr-botones{display:grid;gap:8px}
  .gr-panel .gr-estado{margin:0;font-size:.88rem;color:var(--polvo,var(--tinta-2,#666));min-height:1.3em}
  .gr-panel .gr-fila{display:flex;gap:8px;flex-wrap:wrap}.gr-panel .gr-fila>*{flex:1}
  .gr-panel .gr-suave{background:transparent;border-color:transparent;font-weight:500}
  .gr-vivo{text-align:center}
  .gr-vivo .gr-reloj{font-size:3rem;font-variant-numeric:tabular-nums;margin:0;line-height:1.1}
  .gr-vivo .gr-reloj::before{content:"";display:inline-block;width:.42em;height:.42em;border-radius:50%;background:#d22;margin-right:.3em;vertical-align:.12em;animation:gr-late 1s infinite}
  @keyframes gr-late{50%{opacity:.25}}
  .gr-vivo .gr-queda{margin:0;font-weight:600;color:var(--almagra,var(--rojo,#b33))}
  .gr-aviso{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1001;max-width:min(92vw,460px);
    padding:12px 18px;border-radius:12px;background:#1d1813;color:#f4eee3;font:inherit;font-size:15px;box-shadow:0 10px 30px rgba(0,0,0,.35);text-align:center;transition:opacity .3s}
  .gr-vistas{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:.95rem}
  .gr-vistas span{flex:1 1 100%}
  .gr-panel .gr-vistas button{flex:1}
  .gr-panel .gr-vistas button[aria-pressed=true]{background:var(--almagra,var(--rojo,#b33));border-color:var(--almagra,var(--rojo,#b33));color:#fff}
  .gr-lista{display:grid;gap:12px}
  .gr-lista ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
  .gr-lista li{border:1.5px solid var(--linea,var(--raya,#ddd));border-radius:14px;padding:10px 12px;display:grid;gap:8px;background:rgba(255,255,255,.5)}
  .gr-lista li b{display:block;overflow-wrap:anywhere}
  .gr-lista li small{color:var(--polvo,var(--tinta-2,#666))}
  .gr-lista .gr-acc{display:flex;gap:6px;flex-wrap:wrap}
  .gr-lista .gr-acc button{min-height:38px;padding:5px 12px;font-size:.9rem}
  .gr-lista .gr-nueva{justify-self:start;background:var(--almagra,var(--rojo,#b33));border-color:var(--almagra,var(--rojo,#b33));color:#fff}
  .gr-lista .gr-acc .gr-encima{background:var(--almagra,var(--rojo,#b33));border-color:var(--almagra,var(--rojo,#b33));color:#fff}
  .gr-lista .gr-ap{display:grid;gap:8px;border-top:1px solid var(--linea,var(--raya,#ddd));padding-top:8px}
  .gr-lista .gr-ap li{border:0;padding:0;background:none;display:flex;align-items:center;gap:8px}
  .gr-lista .gr-ap-t{flex:1;overflow-wrap:anywhere}
  .gr-lista .gr-ap button{min-height:38px;padding:5px 12px;font-size:.9rem;justify-self:start}
  .gr-lista .gr-ap-nuevo{display:flex;align-items:center;gap:8px}.gr-lista .gr-ap-nuevo[hidden]{display:none}
  .gr-lista .gr-ap-nuevo input{flex:1;min-width:0;font:inherit;padding:8px 10px;border-radius:10px;border:1.5px solid var(--linea,var(--borde,#ccc));background:#fff;color:#222}
  .gr-lista .gr-vacia{margin:0;color:var(--polvo,var(--tinta-2,#666))}
  .gr-lista .gr-comparar{justify-self:start}
  .gr-lista .gr-abrir{display:inline-flex;align-items:center;justify-self:start;gap:6px}
  .gr-lista .gr-abrir input{display:none}
  .gr-lista .gr-nota{margin:0;font-size:.85rem;color:var(--polvo,var(--tinta-2,#666))}`;
  // El «Ajustar a tiempo» depende del móvil/ordenador, no de la app: se recuerda uno para todas
  const COMUN = 'musica-comun:grabacion';
  // Ajustes de grabación comunes a todas las apps de este móvil/ordenador (mismo origen).
  // desfaseMs: «Ajustar a tiempo»; Practica o quien mida el retraso del micro puede escribirlo aquí.
  const ajustes = {
    get() { try { return JSON.parse(localStorage.getItem(COMUN)) || {}; } catch (e) { return {}; } },
    set(o) { try { localStorage.setItem(COMUN, JSON.stringify(Object.assign(ajustes.get(), o))); } catch (e) {} }
  };
  // 20-dic: el retraso del micro ya se mide solo; «Ajustar a tiempo» puesto a mano para tapar el retraso
  // de antes ahora sobraría, así que se vuelve a 0 una vez.
  if (ajustes.get().version !== 2) ajustes.set({ version: 2, desfaseMs: 0 });
  let estilo = false;
  function ponerEstilo() { if (estilo) return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); estilo = true; }
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const fechaCorta = t => { try { return new Date(t).toLocaleString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const aArchivo = n => (String(n).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'grabacion').slice(0, 60);
  function dialogo(clase, html) {
    ponerEstilo();
    const d = document.createElement('dialog');
    d.className = 'gr-panel ' + (clase || '');
    d.innerHTML = '<form method="dialog">' + html + '</form>';
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    return d;
  }

  // ---------- aviso corto abajo de la pantalla ----------
  let avisoT = 0;
  function aviso(texto, ms) {
    ponerEstilo();
    let a = document.querySelector('.gr-aviso');
    if (!a) { a = document.createElement('div'); a.className = 'gr-aviso'; a.setAttribute('role', 'status'); document.body.appendChild(a); }
    a.textContent = texto; a.style.opacity = 1;
    clearTimeout(avisoT);
    avisoT = setTimeout(() => { a.style.opacity = 0; setTimeout(() => a.remove(), 350); }, ms || 5000);
  }

  // ---------- ventana mientras se graba (para «Grabar encima») ----------
  function ventanaGrabando(titulo, subtitulo, alParar, max) {
    const d = dialogo('gr-vivo', `<h2></h2><p class="gr-dur"></p><p class="gr-reloj">0:00</p>
      <p class="gr-queda" role="status" hidden>${tr('Queda medio minuto')}</p>
      <button type="button" class="gr-principal">■ ${tr('Parar')}</button>`);
    d.querySelector('h2').textContent = titulo;
    d.querySelector('.gr-dur').textContent = subtitulo || '';
    const parar = () => { if (alParar) { const f = alParar; alParar = null; f(); } };
    d.querySelector('button').onclick = parar;
    d.addEventListener('cancel', e => { e.preventDefault(); parar(); });
    return {
      tick: s => {
        d.querySelector('.gr-reloj').textContent = mmss(s) + (max ? ' / ' + mmss(max) : '');
        if (max) d.querySelector('.gr-queda').hidden = s < max - 30;
      },
      cerrar: () => d.close()
    };
  }

  // interruptor del pitido (panel del resultado y «Ajustar el retraso» de Practica)
  function htmlPitido() {
    return `<label class="gr-sw"><input type="checkbox" class="gr-pit"> <span>${tr('Pitido para cuadrar')}</span></label>
      <p class="gr-ayuda" style="margin-top:2px">${tr('Suena un momento al empezar y al acabar para cuadrar lo tuyo con la base. No queda en la grabación.')}</p>`;
  }
  function enchufarPitido(caja) { const c = caja.querySelector('.gr-pit'); if (c) { c.checked = pitido.activo(); c.onchange = () => pitido.poner(c.checked); } }

  // ---------- panel con el resultado ----------
  function panel(toma, op) {
    op = op || {};
    callar();   // lo que sonara en la lista: aquí el botón empieza en «Escuchar»
    const doble = !!toma.mic;
    const clave = (op.clave || (window.MusicaApp && window.MusicaApp.prefijo) || 'musica') + ':grabacion';
    let guardado = {}, comun = {};
    try { guardado = JSON.parse(localStorage.getItem(clave)) || {}; } catch (e) {}
    comun = ajustes.get();
    const aj = { volFuente: guardado.volFuente == null ? (op.volFuente == null ? 0.6 : op.volFuente) : guardado.volFuente,
                 desfaseMs: comun.desfaseMs || 0, pistaDigital: guardado.pistaDigital !== false, eco: guardado.eco !== false };
    const d = dialogo('', `
      <h2></h2>
      <p class="gr-dur"></p>
      <label><span><b>${tr('Nombre')}</b></span><input type="text" class="gr-nombre" maxlength="80"></label>
      ${op.imagen ? `<button type="button" class="gr-principal gr-video">🎥 ${tr('Ver y compartir el vídeo')}</button>
      ${op.imagen.compas ? `<div class="gr-vistas" role="group" aria-label="${tr('El metrónomo en el vídeo')}"><span>${tr('El metrónomo en el vídeo')}</span><button type="button" data-vista="circulo">${tr('En círculo')}</button><button type="button" data-vista="fila">${tr('En fila')}</button></div>` : ''}` : ''}
      <button type="button" class="gr-escuchar" autofocus>▶ ${tr('Escuchar')}</button>
      <div class="gr-ajustes"${doble ? '' : ' hidden'}>
      <label><span><b class="gr-vf"></b><output class="gr-vfo"></output></span>
        <input type="range" class="gr-vol" min="0" max="150" step="5"></label>
      <label style="margin-top:12px"><span><b>${tr('Ajustar a tiempo')}</b><output class="gr-dso"></output></span>
        <input type="range" class="gr-des" min="-400" max="400" step="10"></label>
      <p class="gr-ayuda" style="margin-top:4px">${tr('Si lo que tocas o cantas va adelantado o atrasado, mueve esto hasta que cuadre.')}</p>
      <p class="gr-ayuda gr-pit-res" style="margin-top:4px" hidden></p>
      <label class="gr-sw"><input type="checkbox" class="gr-dig"> <span>${tr('Mezclar la pista digital limpia')}</span></label>
      <label class="gr-sw gr-sw-eco" hidden><input type="checkbox" class="gr-eco"> <span>${tr('Quitar del micro el clic del altavoz')}</span></label>
      <p class="gr-ayuda gr-ayuda-eco" hidden>${tr('Con auriculares no hace falta. Sin ellos, quita lo que el micro oyó del altavoz.')}</p>
      ${toma.pitido || op.conPitido ? htmlPitido() : ''}
      </div>
      <p class="gr-estado" role="status"></p>
      <div class="gr-botones">
        <button type="button" class="gr-principal gr-compartir" hidden>${tr('Compartir (WhatsApp, Drive…)')}</button>
        <button type="button" class="gr-guardar">${tr('Guardar en el dispositivo')}</button>
        <div class="gr-fila"><button type="button" class="gr-borrar gr-suave">🗑 ${tr('Borrar')}</button>
        <button type="button" class="gr-cerrar">${tr('Listo')}</button></div>
      </div>`);
    const $ = s => d.querySelector(s);
    $('h2').textContent = op.titulo || tr('Tu grabación');
    $('.gr-vf').textContent = tr('Volumen') + ' · ' + (op.fuenteNombre || tr('Metrónomo'));
    const vol = $('.gr-vol'), des = $('.gr-des'), estado = $('.gr-estado'), nombre = $('.gr-nombre');
    vol.value = Math.round(aj.volFuente * 100); des.value = aj.desfaseMs;
    const dig = $('.gr-dig'), eco = $('.gr-eco');
    dig.checked = aj.pistaDigital; eco.checked = aj.eco;
    nombre.value = op.nombre || tr('Grabación');
    enchufarPitido(d);
    if (toma.pitido) {
      const p = $('.gr-pit-res');
      if (toma.pitido.oido) p.textContent = '✓ ' + tr('Cuadrado con el pitido') + ': ' + Math.round(toma.latencia * 1000) + ' ms';
      else if (!comun.retraso) p.textContent = tr('El micro no oyó el pitido. Con auriculares, acerca uno al micro al empezar: basta con hacerlo una vez.');
      p.hidden = !p.textContent;
    }
    const pintar = () => { $('.gr-vfo').textContent = vol.value + ' %'; $('.gr-dso').textContent = (des.value > 0 ? '+' : '') + des.value + ' ms'; };
    pintar();

    let pcm = null, archivo = null, version = 0, temporizador = null, id = op.id || null, borrado = false;
    // el nombre de la ficha se fija ya: si se prepara dos veces seguidas no se guarda por duplicado
    const idNuevo = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const btnC = $('.gr-compartir'), btnG = $('.gr-guardar'), btnO = $('.gr-escuchar');
    const nota = () => tr('Guardada en Mis grabaciones: ábrela en cualquier app (metrónomos, Afina…) para grabar encima.');
    function rehacer() { pcm = mezclar(toma, aj); $('.gr-dur').textContent = mmss(pcm.length / toma.sr); }
    // qué trozo de la imagen va con la mezcla: el micro se adelanta su retraso, y la imagen con él (con una sola pista no hay nada que adelantar)
    const tramos = () => [{ t: op.imagen.t0 - (doble ? toma.latencia + aj.desfaseMs / 1000 : 0), pos: 0, rate: op.imagen.rate }];
    let imagenGuardada = !!op.id, sinSitio = false;
    async function guardarImagen() {
      if (!op.imagen || !id || borrado) return;
      try { await imagenes.guardar({ id, blob: op.imagen.blob, tramos: tramos(), compas: op.imagen.compas, conCompas: op.imagen.conCompas }); if (!imagenGuardada) { imagenGuardada = true; avisarCambio(); } }
      catch (e) { console.warn('Grabacion: imagen', e); if (!sinSitio) { sinSitio = true; aviso(tr('No queda sitio en este aparato para guardar el vídeo. Compártelo o descárgalo ahora.'), 9000); } }
    }
    async function preparar() {
      const v = ++version;
      archivo = null; btnC.disabled = btnG.disabled = true;
      estado.textContent = tr('Preparando el archivo…');
      if ((doble || op.nueva) && !borrado) {
        try { id = await biblioteca.guardar({ id: id || idNuevo, nombre: nombre.value.trim() || tr('Grabación'), pcm, sr: toma.sr, datos: op.datos }); }
        catch (e) { console.warn('Grabacion: no se pudo guardar', e); }
        guardarImagen();
      }
      const r = await codificar(pcm, toma.sr);
      if (v !== version) return;
      archivo = { blob: r.blob, ext: r.ext };
      btnC.hidden = !puedeCompartir(r.blob, 'a.' + r.ext);
      btnC.disabled = btnG.disabled = false;
      const kb = r.blob.size / 1024, tam = kb < 1000 ? Math.max(1, Math.round(kb)) + ' KB' : (kb / 1024).toFixed(1).replace('.', ',') + ' MB';
      estado.textContent = (id && !borrado ? nota() + ' ' : '') + '(' + tam + ')';
    }
    const nombreArchivo = () => aArchivo(nombre.value) + '.' + archivo.ext;
    function pararOir() { callar(); }
    function cambiado() {
      aj.volFuente = vol.value / 100; aj.desfaseMs = +des.value; aj.pistaDigital = dig.checked; aj.eco = eco.checked; pintar();
      try { localStorage.setItem(clave, JSON.stringify({ volFuente: aj.volFuente, pistaDigital: aj.pistaDigital, eco: aj.eco })); } catch (e) {}
      ajustes.set({ desfaseMs: aj.desfaseMs });
      clearTimeout(temporizador);
      const oyendo = !!oido;
      temporizador = setTimeout(() => { rehacer(); if (oyendo) escuchar(); preparar(); }, 350);
    }
    function escuchar() {
      oir(pcm, toma.sr, () => { btnO.textContent = '▶ ' + tr('Escuchar'); });
      btnO.textContent = '■ ' + tr('Parar');
    }
    btnO.onclick = () => (oido ? pararOir() : escuchar());
    vol.oninput = cambiado; des.oninput = cambiado; dig.onchange = cambiado; eco.onchange = cambiado;
    nombre.onchange = () => { if (id && !borrado) biblioteca.renombrar(id, nombre.value.trim() || tr('Grabación')); };
    btnC.onclick = async () => {
      if (!archivo) return;
      const r = await compartir(archivo.blob, nombreArchivo(), op.texto);
      if (r === 'descargado') estado.textContent = tr('Guardado en Descargas.');
    };
    btnG.onclick = () => { if (archivo) { descargar(archivo.blob, nombreArchivo()); estado.textContent = tr('Guardado en Descargas.'); } };
    if (op.imagen) $('.gr-video').onclick = async () => {
      const b = $('.gr-video'); b.disabled = true;
      // al cerrar el vídeo se vuelve aquí, por si se quiere cambiar el volumen
      try { await hacerVideo(op.imagen.blob, tramos(), pcm, toma.sr, nombre.value, conVista(op.imagen), () => panel(toma, Object.assign({}, op, { id, nombre: nombre.value }))); d.close(); }
      catch (e) { console.warn(e); b.disabled = false; }
    };
    if (op.imagen && op.imagen.compas) {
      const bs = d.querySelectorAll('[data-vista]'), ver = () => bs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === op.imagen.conCompas)));
      bs.forEach(b => { b.onclick = () => { op.imagen.conCompas = op.imagen.conCompas === b.dataset.vista ? '' : b.dataset.vista; ver(); guardarImagen(); }; });
      ver();
    }
    const btnB = $('.gr-borrar');
    btnB.hidden = !(doble || id || op.nueva);
    btnB.onclick = async () => {
      if (!btnB.dataset.seguro) { btnB.dataset.seguro = 1; btnB.textContent = '🗑 ' + tr('¿Seguro? Pulsa otra vez'); setTimeout(() => { delete btnB.dataset.seguro; btnB.textContent = '🗑 ' + tr('Borrar'); }, 3000); return; }
      borrado = true; version++;
      if (id) await biblioteca.borrar(id);
      d.close();
    };
    $('.gr-cerrar').onclick = () => d.close();
    d.addEventListener('close', () => { pararOir(); if (op.alCerrar) op.alCerrar(); });
    rehacer();
    preparar();
    // cancelación de eco: se calcula en segundo plano al abrir (si el micro oyó el altavoz); luego se rehace la mezcla
    if (doble && toma.micLimpio === undefined && toma.fuente && toma.fuente.length) {
      toma.micLimpio = null;
      // primero el retraso real del micro (si oyó la base): la mezcla se rehace ya cuadrada
      const ya = !!toma.latenciaAuto;   // con el pitido viene cuadrada: no hay que rehacer la mezcla
      alinear(toma).then(ok => { if (ok && !ya && !borrado) { rehacer(); if (oido) escuchar(); preparar(); } })
        .then(cargarEco).then(E => E.limpiar(toma.fuente, toma.mic, toma.sr, p => { if (!borrado && !toma.micLimpio) estado.textContent = tr('Limpiando el eco del altavoz…') + ' ' + Math.round(p * 100) + ' %'; }))
        .then(r => {
          if (!r || borrado) return;
          toma.micLimpio = r.mic;
          $('.gr-sw-eco').hidden = false; $('.gr-ayuda-eco').hidden = false;
          if (aj.eco) { rehacer(); preparar(); }
        }).catch(e => console.warn('Grabacion: eco', e));
    }
    return d;
  }
  let libEco = null;
  function cargarEco() {
    if (window.Eco) return Promise.resolve(window.Eco);
    return libEco || (libEco = new Promise((ok, mal) => {
      const sc = document.createElement('script');
      sc.src = new URL('eco.js', BASE).href;
      sc.onload = () => ok(window.Eco); sc.onerror = () => { libEco = null; mal(new Error('eco')); };
      document.head.appendChild(sc);
    }));
  }
  // consejo de los auriculares: las tres primeras veces que se graba con un clic o una base que suena
  function consejoAuriculares() {
    const c = ajustes.get().consejoAuriculares || 0;
    if (c >= 3) return;
    ajustes.set({ consejoAuriculares: c + 1 });
    aviso(tr('Mejor con auriculares: sin ellos el micro oye también el clic del altavoz.'), 6000);
  }

  // ---------- grabar encima de una grabación ----------
  async function grabarEncima(idOToma, op) {
    op = op || {};
    const AC = window.AudioContext || window.webkitAudioContext;
    // el contexto se crea/reanuda ya, dentro del toque
    const ctx = (typeof op.ctx === 'function' ? op.ctx() : op.ctx) || (window.Musica && window.Musica.ctx ? window.Musica.ctx() : new AC({ latencyHint: 'interactive' }));
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    callar();
    // sin base (null): solo el micrófono
    const sola = idOToma == null;
    const base = sola ? { nombre: tr('Grabación') + ' ' + fechaCorta(Date.now()), pcm: new Float32Array(1), sr: ctx.sampleRate }
      : typeof idOToma === 'string' ? await biblioteca.cargar(idOToma) : idOToma;
    if (!base) throw new Error(tr('No se encuentra esa grabación.'));
    const flujo = await microfono();
    const b = ctx.createBuffer(1, base.pcm.length, base.sr);
    b.getChannelData(0).set(base.pcm);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.connect(g); g.connect(op.salida || (window.Musica && window.Musica.salida) || ctx.destination);
    let rec = null, reloj = 0, acabado = false, alTope = false;
    // solo el micrófono: hasta 10 minutos; encima: lo que dure la base y un poco más, sin pasar de 10
    const maxSeg = sola ? MAX_SEG : Math.min(MAX_SEG, base.pcm.length / base.sr + 60);
    const terminar = async () => {
      if (acabado) return; acabado = true;
      clearInterval(reloj);
      if (!rec) { v.cerrar(); return; }
      try { src.stop(); } catch (e) {}
      const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
      const toma = await rec.parar(lat);
      try { g.disconnect(); } catch (e) {}
      v.cerrar();
      if (alTope) aviso(tr('Máximo 10 minutos por grabación'));
      if (toma.fuente.length < 0.3 * toma.sr) { if (op.alCerrar) op.alCerrar(); return; }   // parada antes de empezar
      // fuera el silencio de antes de arrancar (se deja un poco)
      const n0 = toma.pitido ? 0 : Math.round(0.3 * toma.sr);   // con pitido ya viene recortada
      toma.fuente = toma.fuente.subarray(n0); toma.mic = toma.mic.subarray(n0);
      if (sola) { panel({ sr: toma.sr, fuente: toma.mic, mic: null }, { nueva: true, nombre: base.nombre, texto: op.texto, alCerrar: op.alCerrar }); return; }
      panel(toma, { fuenteNombre: base.nombre, nombre: base.nombre + ' + 🎙', clave: 'musica-encima', volFuente: 0.8, conPitido: true,
                    texto: op.texto, alCerrar: op.alCerrar });
    };
    const v = ventanaGrabando(sola ? tr('Grabando') : tr('Grabando encima'), sola ? '' : base.nombre + ' · ' + tr('Con auriculares queda más limpio.'), terminar, maxSeg >= MAX_SEG ? MAX_SEG : 0);
    try {
      rec = await grabar({ ctx, fuente: g, flujo, maxSeg, pitido: !sola, alLimite: () => { alTope = maxSeg >= MAX_SEG; terminar(); } });
    } catch (e) { v.cerrar(); try { src.disconnect(); } catch (e2) {} throw e; }
    if (acabado) { rec.cancelar(); try { src.disconnect(); g.disconnect(); } catch (e) {} return; }   // «Parar» durante el pitido
    if (!sola) src.onended = () => setTimeout(terminar, 700);
    src.start(Math.max(ctx.currentTime + (rec.conPitido ? 0 : 0.4), rec.desde));
    reloj = setInterval(() => v.tick(Math.max(0, rec.segundos() - (rec.conPitido ? 0.15 : 0.4))), 250);
  }

  // ---------- lista «Mis grabaciones» ----------
  function lista(caja, op) {
    op = op || {};
    ponerEstilo();
    caja.classList.add('gr-lista');
    caja.innerHTML = (op.conGrabar ? `<button type="button" class="gr-nueva">⏺ ${tr('Grabar')}</button>` : '') + `<p class="gr-nota">${op.filtro ? op.nota || '' : tr('Lo que grabas en cualquiera de las apps (metrónomos, Afina…) aparece aquí, en este móvil u ordenador. Elige una y pulsa Grabar encima para cantar o tocar sobre ella.') + ' ' + tr('Máximo 10 minutos por grabación') + '.'}</p>
      <button type="button" class="gr-comparar" hidden>🎥 ${tr('Comparar vídeos')}</button>
      <p class="gr-vacia" hidden>${tr('Aún no hay grabaciones.')}</p><ul></ul>
      <label class="gr-abrir"${op.filtro ? ' hidden' : ''}>📂 ${tr('Abrir un audio…')}<input type="file" accept="audio/*"></label>
      <p class="gr-estado gr-nota" role="status"></p>`;
    const ul = caja.querySelector('ul'), btnV = caja.querySelector('.gr-comparar'), estado = caja.querySelector('.gr-estado');
    const error = e => { estado.textContent = (e && e.message) || String(e); };
    const nueva = caja.querySelector('.gr-nueva');
    if (nueva) nueva.onclick = () => { estado.textContent = ''; quitar(); grabarEncima(null, op).catch(error); };
    // la que suena (o se está cargando): su botón dice «Parar», también si la lista se vuelve a pintar
    let puesta = null;
    const rotular = b => { b.textContent = puesta && b.dataset.id === puesta.id ? '■ ' + tr('Parar') : '▶ ' + tr('Escuchar'); };
    const rotulos = () => ul.querySelectorAll('.gr-oir').forEach(rotular);
    const quitar = () => { puesta = null; callar(); rotulos(); };
    // apuntes con su minuto (datos.apuntes = [{t, texto}]): «2:14, el bajo entra tarde»
    const cajas = new Map();
    let abierta = null;                      // grabación con los apuntes a la vista
    const apuntesDe = m => ((m.datos && Array.isArray(m.datos.apuntes) && m.datos.apuntes) || []).filter(x => x && typeof x.texto === 'string' && isFinite(x.t)).map(x => ({ t: Math.max(0, Number(x.t)), texto: x.texto })).sort((x, y) => x.t - y.t);
    async function poner(id, desde) {
      quitar();
      const yo = puesta = { id }; rotulos();
      const acabada = () => { if (puesta === yo) { puesta = null; rotulos(); } };
      try {
        const t = await biblioteca.cargar(id);
        if (puesta !== yo) return;                             // se paró o se eligió otra mientras cargaba
        if (!t || !caja.isConnected) { acabada(); return; }
        yo.oido = oir(t.pcm, t.sr, acabada, desde);
      } catch (e) { acabada(); error(e); }
    }
    async function pintar() {
      const l = (await biblioteca.lista().catch(() => [])).filter(op.filtro || (() => true)), conVideo = await imagenes.ids();
      caja.querySelector('.gr-vacia').hidden = l.length > 0;
      const videos = l.filter(m => conVideo.includes(m.id));
      btnV.hidden = videos.length < 2;
      btnV.onclick = async () => {
        btnV.disabled = true;
        try { await comparar(videos); const dl = caja.closest('dialog'); if (dl) dl.close(); } catch (e) { error(e); }
        btnV.disabled = false;
      };
      // si se estaba escribiendo un apunte, sigue ahí al volver a pintar
      const e0 = ul.querySelector('.gr-ap-nuevo'), a0 = e0 && { t: e0.dataset.t, x: e0.querySelector('input').value, foco: e0.contains(document.activeElement) };
      ul.innerHTML = '';
      l.forEach(m => {
        const li = document.createElement('li');
        li.innerHTML = `<div><b></b><small></small></div><div class="gr-acc">
          <button type="button" class="gr-oir">▶ ${tr('Escuchar')}</button>
          ${conVideo.includes(m.id) ? `<button type="button" class="gr-ver">🎥 ${tr('Vídeo')}</button>` : ''}
          <button type="button" class="gr-encima">🎙 ${tr('Grabar encima')}</button>
          <button type="button" class="gr-apu" aria-expanded="${abierta === m.id}">✎ ${tr('Apuntes')}${apuntesDe(m).length ? ' (' + apuntesDe(m).length + ')' : ''}</button>
          <button type="button" class="gr-comp">⤴ ${tr('Compartir')}</button>
          <button type="button" class="gr-del" aria-label="${tr('Borrar')}">🗑</button></div>`;
        li.querySelector('b').textContent = m.nombre;
        li.querySelector('small').textContent = [m.app, fechaCorta(m.fecha), mmss(m.seg)].filter(Boolean).join(' · ');
        const bo = li.querySelector('.gr-oir');
        bo.dataset.id = m.id; rotular(bo);
        bo.onclick = () => { if (puesta && puesta.id === m.id) quitar(); else poner(m.id); };
        const bv = li.querySelector('.gr-ver');
        if (bv) bv.onclick = async () => {
          bv.disabled = true;
          try {
            const [t, im] = await Promise.all([biblioteca.cargar(m.id), imagenes.cargar(m.id)]), dl = caja.closest('dialog');
            quitar();
            await hacerVideo(im.blob, im.tramos, t.pcm, t.sr, m.nombre, conVista(im), null, im.web || webDe(m.app));
            if (dl) dl.close();   // la ventana de la lista taparía la del vídeo
          } catch (e) { error(e); }
          bv.disabled = false;
        };
        li.querySelector('.gr-encima').onclick = () => {
          estado.textContent = ''; quitar();
          if (op.antesDeGrabar) op.antesDeGrabar();
          grabarEncima(m.id, op).catch(error);
        };
        li.querySelector('.gr-comp').onclick = async () => {
          quitar();
          const t = await biblioteca.cargar(m.id); if (!t) return;
          panel({ sr: t.sr, fuente: t.pcm, mic: null }, { id: m.id, nombre: m.nombre, titulo: m.nombre, texto: op.texto });
        };
        const bd = li.querySelector('.gr-del');
        bd.onclick = () => {
          if (!bd.dataset.seguro) { bd.dataset.seguro = 1; bd.textContent = '🗑 ' + tr('¿Seguro? Pulsa otra vez'); setTimeout(() => { delete bd.dataset.seguro; bd.textContent = '🗑'; }, 3000); return; }
          if (puesta && puesta.id === m.id) quitar();
          biblioteca.borrar(m.id);
        };
        li.querySelector('.gr-apu').onclick = () => { abierta = abierta === m.id ? null : m.id; pintar().then(() => { const b = [...ul.querySelectorAll('.gr-apu')][l.indexOf(m)]; if (b) b.focus(); }); };
        if (abierta === m.id) li.appendChild(cajaApuntes(m, a0));
        // botones de la app: op.extras = [{texto, si(m), abrir(m, caja, {oir(seg)})}]. La caja queda abierta al volver a pintar
        (op.extras || []).forEach((x, i) => {
          if (x.si && !x.si(m)) return;
          const b = document.createElement('button'), k = m.id + ' ' + i;
          b.type = 'button'; b.className = 'gr-extra'; b.textContent = x.texto; b.setAttribute('aria-expanded', cajas.has(k));
          b.onclick = () => {
            if (cajas.has(k)) { cajas.get(k).remove(); cajas.delete(k); }
            else { const c = document.createElement('div'); c.className = 'gr-ap'; cajas.set(k, c); li.appendChild(c); x.abrir(m, c, { oir: seg => poner(m.id, seg) }); }
            b.setAttribute('aria-expanded', cajas.has(k));
          };
          li.querySelector('.gr-comp').before(b);
          if (cajas.has(k)) li.appendChild(cajas.get(k));
        });
        ul.appendChild(li);
      });
      if (a0 && a0.foco) { const i = ul.querySelector('.gr-ap-nuevo input'); if (i) i.focus(); }
    }
    function cajaApuntes(m, a0) {
      const d = document.createElement('div'), l = apuntesDe(m);
      d.className = 'gr-ap';
      d.innerHTML = `<ul>${l.map((x, i) => `<li><button type="button" class="gr-ir" data-i="${i}">▶ <span translate="no">${mmss(x.t)}</span></button><span class="gr-ap-t" translate="no"></span><button type="button" class="gr-ap-x" data-i="${i}" aria-label="${tr('Borrar')}">×</button></li>`).join('')}</ul>
        ${l.length ? '' : `<p class="gr-nota">${tr('Escucha y toca «Apuntar aquí» cuando oigas algo que arreglar.')}</p>`}
        <button type="button" class="gr-ap-mas">✎ ${tr('Apuntar aquí')}</button>
        <div class="gr-ap-nuevo" hidden><b translate="no"></b><input type="text" maxlength="200" autocomplete="off" aria-label="${tr('Apuntes')}"><button type="button">${tr('Guardar')}</button></div>`;
      d.querySelectorAll('.gr-ap-t').forEach((e, i) => { e.textContent = l[i].texto; });
      const nuevo = d.querySelector('.gr-ap-nuevo'), txt = nuevo.querySelector('input');
      const escribir = t => { nuevo.dataset.t = t; nuevo.querySelector('b').textContent = mmss(t); nuevo.hidden = false; };
      const poner1 = ls => biblioteca.anotar(m.id, { apuntes: ls }).catch(error);
      const guardar = () => { const x = txt.value.replace(/\s+/g, ' ').trim(); txt.value = ''; nuevo.hidden = true; if (x) poner1(l.concat({ t: Number(nuevo.dataset.t), texto: x })); };
      if (a0 && a0.t != null) { escribir(Number(a0.t)); txt.value = a0.x; if (!a0.x && !a0.foco) nuevo.hidden = true; }
      d.querySelector('.gr-ap-mas').onclick = () => {
        escribir(puesta && puesta.id === m.id && puesta.oido ? Math.floor(puesta.oido.segundos()) : 0); txt.focus();
      };
      nuevo.querySelector('button').onclick = guardar;
      txt.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } };
      d.querySelectorAll('.gr-ir').forEach(b => { b.onclick = () => poner(m.id, Math.max(0, l[b.dataset.i].t - 2)); });      // dos segundos antes, para oírlo venir
      d.querySelectorAll('.gr-ap-x').forEach(b => { b.onclick = () => poner1(l.filter((x, i) => i !== Number(b.dataset.i))); });
      return d;
    }
    caja.querySelector('input[type=file]').onchange = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      estado.textContent = tr('Abriendo…');
      try { await biblioteca.importar(f); estado.textContent = ''; }
      catch (err) { estado.textContent = tr('No se pudo abrir ese audio.'); }
    };
    biblioteca.on('cambio', pintar);
    pintar();
    return { pintar };
  }

  window.Grabacion = { microfono, grabar, mezclar, codificar, compartir, descargar, puedeCompartir, panel,
                       biblioteca, ajustes, cargarVideo, retrasoPrevisto, alinear, pitido, enchufarPitido, guardarVideo, grabarEncima, lista, ventanaGrabando, dialogo, oir, callar, mmss, aviso, consejoAuriculares, MAX_SEG };
})();
