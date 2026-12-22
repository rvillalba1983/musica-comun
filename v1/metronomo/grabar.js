/*
 * grabar.js — Botones «Grabar» y «Mis grabaciones» de los metrónomos (nivel 2).
 *
 * Graba a la vez el metrónomo (Motor.salida: todo lo que suena, voz que cuenta incluida) y el
 * micrófono, con la pieza común v1/base/grabacion.js (Web Audio, sin MediaRecorder). Al parar sale
 * el panel para cuadrar y compartir (WhatsApp, Drive…) o guardar; la toma queda en «Mis grabaciones»,
 * que comparten todas las apps (se puede abrir en Afina y cantar encima).
 * «Grabar en vídeo» hace lo mismo con la cámara (v1/base/camara.js, que se carga al pulsarlo) y añade el vídeo al panel.
 * Carga también exportar.js («Descargar audio»: el ritmo en un archivo sin tocarlo en directo).
 *, silencios.js («Silencios al azar») y reloj-midi.js («Reloj MIDI»).
 * Los botones se ponen detrás de #contarVoz (o al final de .opciones-visual).
 */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor, G = window.Grabacion;
  if (!Motor || !G) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);
  const App = window.MusicaApp || {};

  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/grabar.js')).replace(/[^/]*$/, '');

  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('../base/camara-i18n/' + encodeURIComponent(I18N.lang) + '.js', BASE).href + '"><\/script>');
  }

  const css = document.createElement('style');
  css.textContent = `.conmutar.grabar-toma .punto{color:#d22}
    .conmutar.grabar-toma.grabando{background:#c62020!important;border-color:#c62020!important;color:#fff!important;font-variant-numeric:tabular-nums}

    .gr-mis .gr-lista{margin-top:4px}`;
  document.head.appendChild(css);

  function montar() {
    const ref = document.getElementById('contarVoz');
    const zona = ref ? ref.parentNode : document.querySelector('.opciones-visual');
    if (!zona) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar grabar-toma'; b.id = 'grabarToma';
    b.title = tr('Graba el metrónomo y lo que tocas o cantas por el micrófono, para compartirlo o guardarlo') + '. ' + tr('Máximo 10 minutos por grabación') + '.';
    const mis = document.createElement('button');
    mis.type = 'button'; mis.className = 'conmutar'; mis.id = 'misGrabaciones';
    mis.textContent = '🎧 ' + tr('Mis grabaciones');
    mis.title = tr('Lo que has grabado en esta app y en las demás (Afina…): escuchar, compartir o grabar encima');
    const cam = document.createElement('button');
    cam.type = 'button'; cam.className = 'conmutar'; cam.id = 'grabarVideo';
    cam.textContent = '🎥 ' + tr('Grabar en vídeo');
    cam.title = tr('Te graba con la cámara mientras suena el metrónomo, para compartirlo o guardarlo');
    cam.hidden = !(G.cargarVideo && window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    if (ref) { ref.after(b); b.after(cam); cam.after(mis); } else zona.append(b, cam, mis);

    let rec = null, arrancado = false, reloj = 0, ocupado = false;
    // 10 minutos por grabación (Lito, 20-dic); con un grabacion.js anterior en caché, sin aviso
    const MAX = G.MAX_SEG || 600, avisar = t => { if (G.aviso) G.aviso(t); };
    // Todo lo que suena: Motor.salida (motor.js nuevo) o la salida general de los sonidos (antes del refuerzo)
    const fuente = () => Motor.salida || (window.FlamencoSonidos.destino && window.FlamencoSonidos.destino());
    const reposo = () => { b.classList.remove('grabando'); b.innerHTML = '<span class="punto">●</span> '; b.append(tr('Grabar')); b.setAttribute('aria-pressed', 'false'); };
    reposo();

    function nombreToma() {
      const e = Motor.estado(), M = window.FlamencoMarcajes;
      const info = M && M.info && M.info[e.palo];
      const palo = (info && info.nombre) || e.palo || '';
      return [palo ? tr(palo) : App.nombre, e.bpm ? Math.round(e.bpm) + ' bpm' : ''].filter(Boolean).join(' · ');
    }

    // el panel con lo grabado
    function resultado(toma, imagen) {
      const e = Motor.estado();
      G.panel(toma, { nombre: nombreToma(), datos: { palo: e.palo, marcaje: e.marcaje, bpm: e.bpm }, fuenteNombre: tr('Metrónomo'), clave: App.prefijo, conPitido: true,
                      texto: (App.nombre || '') + ' · ' + location.origin + location.pathname, imagen });
    }

    // ---------- con la cámara ----------
    let vista = null;
    // El metrónomo dentro del vídeo, «En círculo» o «En fila»: se apunta a qué hora suena cada paso y compas-video.js lo dibuja al montarlo
    const AJ_COMPAS = 'musica-comun:compas-video';
    const dato = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
    let apunte = null, claves = null, luz = null;
    const nombreInst = i => {
      const S = window.FlamencoSonidos, c = (S.CATALOGO || []).find(x => x.id === i);
      return tr(S.nombreDe ? S.nombreDe(i) : (c && c.nombre) || i);
    };
    function apuntarNuevo() {
      claves = new Map(); luz = null;
      apunte = { vista: '', compas: tr('Compás'), marcajes: [], golpes: [], estilo: {
        fondo: '#fff', letra: dato('--body') || 'sans-serif', celda: dato('--cal-2') || '#f2e8d5', linea: dato('--linea') || '#d9c6a6', tinta: dato('--tinta') || '#222', suave: '#f6e7c4',
        azul: dato('--azul') || '#1d4c8f', almagra: dato('--almagra') || '#a8321f', ocre: dato('--ocre') || '#d49a2a', ocre2: dato('--ocre-2') || '#e9bc5c',
        cal: dato('--cal') || '#faf5ea', borde: dato('--cal-3') || '#e8d9be', polvo: dato('--polvo') || '#77604f', verde: dato('--verde') || '#2e6a4c', teja: dato('--teja') || '#b9643a',
        numeros: dato('--display') || 'sans-serif' } };
    }
    // el número del marcaje en apunte.marcajes; se apunta si es nuevo (en una secuencia cambian)
    function deMarcaje(palo) {
      const m = Motor.marcaje(), k = palo + JSON.stringify([m.id, m.pulsosPorCompas, m.subdivision, m.pistas]);
      if (!claves.has(k)) {
        const M = window.FlamencoMarcajes, info = M && M.info && M.info[palo];
        claves.set(k, apunte.marcajes.push({ titulo: tr((info && info.nombre) || palo || App.nombre || ''), pulsos: m.pulsosPorCompas, sub: m.subdivision, acentos: m.acentos || [1],
          etiquetas: m.etiquetas || null, filas: Object.keys(m.pistas).map(i => [nombreInst(i), Array.from(m.pistas[i], v => +v || 0)]) }) - 1);
      }
      return claves.get(k);
    }
    const deItem = new WeakMap();
    Motor.on('programado', p => {
      if (!apunte) return;
      const i = deMarcaje(p.palo);
      deItem.set(p, i); apunte.golpes.push([p.t, i, p.callado ? -1 : p.paso, p.compas, p.dura]);
    });
    const encender = p => { if (!vista || !vista.repintar || !apunte || !deItem.has(p)) return; luz = { m: deItem.get(p), e: p.callado ? null : { paso: p.paso, compas: p.compas } }; vista.repintar(); };
    Motor.on('paso', encender); Motor.on('callado', encender);
    Motor.on('paso', p => { if (vista && !(p.paso % ((Motor.marcaje() || {}).subdivision || 1))) vista.pulso(p.pulso + 1); });
    async function conCamara() {
      if (ocupado || rec) return;
      cam.disabled = true;
      try {
        const guion = f => new Promise((ok, mal) => { const s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASE + '../base/' + f; s.onload = ok; s.onerror = () => mal(new Error(f)); document.head.appendChild(s); });
        await Promise.all([window.Camara || guion('camara.js'), window.CompasVideo || guion('compas-video.js').catch(() => {})]);
      } catch (e) { avisar(tr('No se ha podido encender la cámara. Cierra otras apps que la estén usando y prueba otra vez.')); return; } finally { cam.disabled = false; }
      if (ocupado || rec) return;
      let r = null, im = null, mio = false, ctxIm = 0;
      ocupado = true;   // el botón Grabar espera
      if (window.CompasVideo) apuntarNuevo();
      const capa = apunte && {
        titulo: tr('El metrónomo en el vídeo'), vistas: [{ id: 'circulo', nombre: tr('En círculo') }, { id: 'fila', nombre: tr('En fila') }],
        vista: 'circulo',
        alCambiar(x) { try { localStorage.setItem(AJ_COMPAS, x || 'no'); } catch (e) {} },
        pintar(c, w, h) { apunte.vista = capa.vista; CompasVideo.pintar(c, w, h, apunte, luz ? luz.m : deMarcaje(Motor.estado().palo), luz && luz.e); }
      };
      if (capa) try { const x = localStorage.getItem(AJ_COMPAS); if (x) capa.vista = x === 'no' ? '' : x; } catch (e) {}
      Camara.ventana({
        maxSeg: MAX, capa,
        async empezar(v) {
          const listo = Motor.preparar();   // dentro del toque
          G.cargarVideo().then(V => V.mediabunny()).catch(() => {});   // para tenerlo a mano al acabar
          let flujo = null;
          try {
            flujo = await G.microfono();
            await listo;
            if (!(await v.esperar())) { flujo.getTracks().forEach(t => t.stop()); return; }
            const yaSonaba = Motor.estado().sonando;
            r = await G.grabar({ ctx: Motor.ctx, fuente: fuente(), flujo, maxSeg: MAX, pitido: true, alLimite: () => { v.parar(); avisar(tr('Máximo 10 minutos por grabación')); } });
            flujo = null;   // desde aquí lo apaga la grabación
            if (r.conPitido) { v.estado(tr('Pitido para cuadrar') + '…'); await r.listo; }
            if (v.cerrada) { r.cancelar(); r = null; return; }
            im = await Camara.grabar(v.flujo, r.flujo);
            ctxIm = Motor.ctx.currentTime;
            if (v.cerrada) { im.parar(); r.cancelar(); r = null; return; }
            vista = v;
            v.grabando(() => r ? r.segundos() : 0);
            mio = !yaSonaba;
            if (!Motor.estado().sonando) await Motor.start();
          } catch (e) {
            if (flujo) flujo.getTracks().forEach(t => t.stop());
            if (r) { r.cancelar(); r = null; }
            throw e;
          }
        },
        async parar() {
          vista = null;
          const g = r; r = null;
          await new Promise(ok => setTimeout(ok, 300));
          const lat = Motor.latencia ? Motor.latencia() : 0, acaba = im.parar();
          if (mio && Motor.estado().sonando) Motor.stop();
          const blob = await acaba;
          const toma = await g.parar(lat);
          if (toma.fuente.length < 0.5 * toma.sr) return;
          let imagen = null;
          if (blob.size) {
            await G.cargarVideo().catch(() => {});
            const c = await Camara.cuadrar(blob, toma, ctxIm - toma.inicio);
            // fuera lo de antes de que hubiera imagen: el sonido y el vídeo empiezan a la vez
            const n = Math.max(0, Math.min(toma.fuente.length >> 1, Math.round((c.t0 - toma.latencia) * toma.sr)));
            // y acaban a la vez
            const fin = c.dur ? Math.max(n, Math.round((c.t0 + c.dur / c.rate - toma.latencia) * toma.sr)) : toma.fuente.length;
            toma.fuente = toma.fuente.subarray(n, fin); toma.mic = toma.mic.subarray(n);
            imagen = { blob, t0: c.t0 - n / toma.sr, rate: c.rate };
            if (apunte && apunte.golpes.length) {
              // las horas, contadas desde el principio de la toma
              const cero = toma.inicio + n / toma.sr, hasta = toma.fuente.length / toma.sr;
              apunte.golpes = apunte.golpes.map(g => [g[0] - cero, ...g.slice(1)]).filter(g => g[0] > -5 && g[0] < hasta);
              imagen.compas = apunte; imagen.conCompas = capa.vista;
            }
          }
          setTimeout(() => resultado(toma, imagen), 0);   // con la pantalla de la cámara ya cerrada
        },
        alCerrar() { vista = null; apunte = null; ocupado = false; if (mio && r && Motor.estado().sonando) Motor.stop(); }
      });
    }
    cam.onclick = conCamara;

    async function empezar() {
      ocupado = true;
      b.textContent = '⏺ ' + tr('Pidiendo el micrófono…');
      const yaSonaba = Motor.estado().sonando;
      try {
        // Dentro del toque. Con un motor.js anterior (aún en la caché del navegador) no hay preparar():
        // se arranca el metrónomo ya, que crea el audio igual.
        const listo = Motor.preparar ? Motor.preparar()
          : Motor.ctx ? Motor.ctx.resume() : Motor.start();
        const flujo = await G.microfono();
        await listo;
        rec = await G.grabar({ ctx: Motor.ctx, fuente: fuente(), flujo, maxSeg: MAX, pitido: true, alLimite: () => { parar(); avisar(tr('Máximo 10 minutos por grabación')); } });
        if (G.consejoAuriculares) G.consejoAuriculares();
        // pitido para cuadrar: el metrónomo arranca cuando acaba (con un grabacion.js anterior no hay)
        if (rec.conPitido && !yaSonaba) { b.textContent = '⏺ ' + tr('Pitido para cuadrar') + '…'; await rec.listo; }
      } catch (e) {
        ocupado = false; reposo();
        if (!yaSonaba && Motor.estado().sonando) Motor.stop();
        alert((e && e.message) || e);
        return;
      }
      ocupado = false;
      b.classList.add('grabando'); b.setAttribute('aria-pressed', 'true');
      b.textContent = '■ 0:00';
      let queda = false;
      reloj = setInterval(() => {
        if (!rec) return;
        const s = rec.segundos();
        b.textContent = '■ ' + G.mmss(s) + ' / ' + G.mmss(MAX);
        if (!queda && s >= MAX - 30) { queda = true; avisar(tr('Queda medio minuto')); }
      }, 250);
      arrancado = !yaSonaba;
      if (!Motor.estado().sonando) await Motor.start();
    }

    async function parar() {
      if (!rec || ocupado) return;
      ocupado = true;
      clearInterval(reloj);
      const r = rec; rec = null;
      // un poco más de cola para que entre el último golpe
      await new Promise(ok => setTimeout(ok, 300));
      // se para antes de cerrar la toma: así el pitido del final suena solo
      const lat = Motor.latencia ? Motor.latencia() : 0;
      if (arrancado && Motor.estado().sonando) Motor.stop();
      const toma = await r.parar(lat);
      arrancado = false; ocupado = false; reposo();
      if (toma.fuente.length < 0.3 * toma.sr) return;   // parada casi al empezar: no hay nada
      resultado(toma);
    }
    b.onclick = () => { if (ocupado) return; if (rec) parar(); else empezar(); };

    mis.onclick = () => {
      const d = document.createElement('dialog');
      d.className = 'gr-panel gr-mis';
      d.innerHTML = `<form method="dialog"><h2>🎧 ${tr('Mis grabaciones')}</h2><div></div>
        <button type="submit" class="gr-suave">${tr('Cerrar')}</button></form>`;
      document.body.appendChild(d);
      d.addEventListener('close', () => { G.callar(); d.remove(); });
      G.lista(d.querySelector('div'), {
        ctx: () => { if (Motor.estado().sonando) Motor.stop(); if (Motor.preparar) Motor.preparar(); return Motor.ctx || undefined; },
        texto: (App.nombre || '') + ' · ' + location.origin + location.pathname
      });
      d.showModal ? d.showModal() : d.setAttribute('open', '');
    };
    ['exportar.js', 'silencios.js', 'reloj-midi.js'].forEach(f => {
      const ex = document.createElement('script');
      ex.charset = 'utf-8'; ex.src = BASE + f;
      document.head.appendChild(ex);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
