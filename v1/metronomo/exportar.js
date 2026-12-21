/*
 * exportar.js — «Descargar audio» de los metrónomos (nivel 2): el ritmo en un archivo, sin tocarlo en directo.
 *
 * Fabrica en segundos lo que suena ahora (1-10 minutos) o la secuencia abierta entera, con los mismos
 * sonidos, volúmenes, toque humano, jaleos, voz que cuenta y cuenta de entrada que tiene puestos la app.
 * Al acabar sale el panel de Grabacion (escuchar, compartir, guardar) y queda en «Mis grabaciones»,
 * así que se puede abrir en Practica o cantar encima en Afina.
 *
 * No hace falta cargarlo en las webs: lo carga grabar.js.
 *
 * Cómo: 1) guion(): lista de golpes con su hora (la misma cuenta que motor.js y secuencia.js);
 * 2) render(): se dibuja por trozos de TROZO segundos en OfflineAudioContext (con miles de golpes en uno
 * solo, el navegador se atasca) y se suman con la cola de cada trozo. FlamencoSonidos solo sabe tocar en un
 * contexto: se le pone el de fuera de línea, se programan los golpes y se le devuelve el de siempre en la
 * misma vuelta, de modo que lo que esté sonando no se entera.
 *
 * window.ExportarAudio = { guion(op), render(guion, op) -> Promise<{sr, pcm}|null>, abrir() }
 */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor, S = window.FlamencoSonidos, M = window.FlamencoMarcajes, G = window.Grabacion;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (window.ExportarAudio || !Motor || !S || !M || !G || !G.dialogo || !OAC) return;
  const App = window.MusicaApp || {};
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/exportar.js')).replace(/[^/]*$/, '');
  const SR = 48000, TROZO = 6, COLA = 3, ANTES = 0.25;   // ANTES: la voz y el toque humano pueden caer antes del golpe
  const MAX = G.MAX_SEG || 600;

  // ---------- guion ----------
  function marcajeDe(palo, id) {
    if (id === '__editor' && Motor.borrador) return Motor.borrador;
    const l = M[palo] || [];
    return l.find(m => m.id === id) || l[0];
  }
  const porTiempo = (palo, m) => m.pulsosPorTiempo || (M.pulsosPorTiempo ? M.pulsosPorTiempo(palo) : 1);

  // op: {segundos} lo que suena ahora, hasta acabar el compás; {tramos} una secuencia entera
  // (medio minuto de margen para que una secuencia de 10 minutos quepa con su cuenta de entrada)
  function guion(op) {
    const golpes = [], voces = [];
    const jalear = Motor.jaleos && M.crearJaleador ? M.crearJaleador() : null;
    let t = ANTES, compas = 0, cortado = false, anterior = '';

    function tocarCompas(palo, m, bpm, desde) {
      const sub = m.subdivision, total = m.pulsosPorCompas * sub, entrada = desde != null;
      const dtPulso = 60 / (bpm * porTiempo(palo, m));
      for (let paso = desde || 0; paso < total; paso++, t += dtPulso / sub) {
        const enPulso = paso % sub === 0;
        if (entrada) {
          if (enPulso) golpes.push({ t, inst: App.cuenta || 'nudillo', vel: paso / sub === m.pulsosPorCompas - 1 ? 0.95 : 0.6, cuenta: true });
        } else {
          for (const inst in m.pistas) if (m.pistas[inst][paso] > 0) golpes.push({ t, inst, vel: m.pistas[inst][paso] });
          const texto = jalear && jalear(palo, m, paso, compas);
          if (texto) golpes.push({ t, inst: 'jaleo', vel: 0.9, texto });
        }
        if (enPulso) voces.push({ item: { t, paso, pulso: paso / sub, entrada }, m, dt: dtPulso });
      }
      if (!entrada) compas++;
    }
    function cuentaEntrada(palo, m, bpm) {
      const ce = Motor.cuentaEntrada, n = m.pulsosPorCompas;
      if (ce) tocarCompas(palo, m, bpm, (n - (ce === 'mitad' ? Math.ceil(n / 2) : n)) * m.subdivision);
    }

    if (op.tramos) {
      // La misma cuenta que crearSecuenciador (secuencia.js): los tramos cambian siempre al empezar un compás
      op.tramos.forEach((tramo, k) => {
        const m = marcajeDe(tramo.palo, tramo.marcaje);
        if (!m || cortado) return;
        if (k === 0) cuentaEntrada(tramo.palo, m, tramo.bpm);
        if (jalear && anterior !== tramo.palo + '/' + tramo.marcaje) jalear.reiniciar();
        anterior = tramo.palo + '/' + tramo.marcaje;
        const tiempos = m.pulsosPorCompas / porTiempo(tramo.palo, m), t0 = t;
        const seg = tramo.duracion * (tramo.unidad === 'min' ? 60 : 1), porCompases = tramo.unidad === 'compases';
        for (let n = 0; ; n++) {
          const frac = Math.min(1, porCompases ? n / tramo.duracion : (t - t0) / seg);
          const bpm = tramo.bpmFinal ? Math.round(tramo.bpm + (tramo.bpmFinal - tramo.bpm) * frac) : tramo.bpm;
          const segCompas = tiempos * 60 / bpm, va = t - t0;
          if (t + segCompas > MAX + 30) { cortado = true; return; }
          tocarCompas(tramo.palo, m, bpm);
          if (porCompases ? n + 1 >= tramo.duracion : va + segCompas >= seg - segCompas / 2) return;
        }
      });
    } else {
      const e = Motor.estado(), m = marcajeDe(e.palo, e.marcaje);
      cuentaEntrada(e.palo, m, e.bpm);
      const segCompas = m.pulsosPorCompas * 60 / (e.bpm * porTiempo(e.palo, m)), fin = Math.min(op.segundos, MAX);
      do tocarCompas(e.palo, m, e.bpm); while (t < fin && t + segCompas <= MAX);
    }
    return { golpes, voces, segundos: t, cortado };
  }

  // ---------- dibujar ----------
  // op: {avance(0..1), cancelado() -> bool, voz: true|false}
  async function render(g, op) {
    op = op || {};
    await Motor.preparar();
    const V = window.VozCuenta, conVoz = op.voz !== false && V && V.activo && V._decirEn && await V._lista();
    const pcm = new Float32Array(Math.ceil((g.segundos + 1) * SR));
    const h = Motor.humano || 0;
    let iG = 0, iV = 0;
    for (let a = 0; a < g.segundos; a += TROZO) {
      const b = a + TROZO, desde = Math.max(0, a - ANTES);
      const oc = new OAC(1, Math.ceil((b - desde + COLA) * SR), SR);
      const general = S.destino(), volumen = general ? general.gain.value : 1, sintetica = S.vozSintetica;
      try {
        S.vozSintetica = false;   // la voz del sistema no se puede dibujar: sonaría por el altavoz
        S.init(oc, oc.destination);
        for (; iG < g.golpes.length && g.golpes[iG].t < b; iG++) {
          const x = g.golpes[iG], hh = x.cuenta ? undefined : h;
          const t = x.t - desde + (hh && x.inst !== 'jaleo' ? (Math.random() - 0.5) * 0.012 * h : 0);
          const vel = hh && x.inst !== 'jaleo' ? x.vel * (1 - Math.random() * 0.18 * h) : x.vel;
          S.play(x.inst, Math.max(0, t), { vel, humano: hh, texto: x.texto });
        }
        if (conVoz) {
          let previa = null;
          for (; iV < g.voces.length && g.voces[iV].item.t < b; iV++) {
            const v = g.voces[iV];
            previa = V._decirEn(oc, S.destino(), Object.assign({}, v.item, { t: v.item.t - desde }), v.m, v.dt, previa) || previa;
          }
          // el último número del trozo se apaga antes del primero del trozo siguiente, como en directo
          const sig = g.voces[iV];
          if (previa && sig && previa.fin > sig.item.t - desde) previa.g.gain.setTargetAtTime(0, sig.item.t - desde - 0.08, 0.008);
        }
      } finally {
        S.vozSintetica = sintetica;
        S.init(Motor.ctx, Motor.salida);
        if (S.setVolumenGeneral) { S.destino().gain.value = volumen; }
        if (general) setTimeout(() => general.disconnect(), 5000);   // lo ya programado en directo acaba de sonar
      }
      const x = (await oc.startRendering()).getChannelData(0), ini = Math.round(desde * SR);
      if (op.cancelado && op.cancelado()) return null;
      const n = Math.min(x.length, pcm.length - ini);
      for (let i = 0; i < n; i++) pcm[ini + i] += x[i];
      if (op.avance) op.avance(Math.min(1, b / g.segundos));
    }
    // donde la cola de un trozo pisa el siguiente se podría pasar de 1
    for (let i = 0; i < pcm.length; i++) if (pcm[i] > 1) pcm[i] = 1; else if (pcm[i] < -1) pcm[i] = -1;
    const fundido = Math.round(SR * 0.05);
    for (let i = 0; i < fundido; i++) pcm[pcm.length - 1 - i] *= i / fundido;
    return { sr: SR, pcm };
  }

  // ---------- ventana ----------
  const nombrePalo = p => { const i = M.info && M.info[p]; return tr((i && i.nombre) || p); };
  const tramosAbiertos = () => { const q = window.FlamencoSecuencia; return q && q.getTramos ? q.getTramos() : []; };

  function abrir() {
    const e = Motor.estado(), tramos = tramosAbiertos();
    const actual = marcajeDe(e.palo, e.marcaje);
    const d = G.dialogo('exp-panel', `<h2>⬇ ${tr('Descargar audio')}</h2>
      <p class="gr-dur">${tr('Crea un archivo con el ritmo tal como lo tienes puesto (sonidos, volumen, voz y cuenta de entrada), sin tener que grabarlo.')}</p>
      <label class="gr-sw"><input type="radio" name="que" value="ahora" checked> <span><b>${tr('Lo que suena ahora')}</b><br><small class="exp-ahora"></small></span></label>
      <label class="exp-dur"><span><b>${tr('Duración')}</b></span><select>${[1, 2, 3, 5, 10].map(n => `<option value="${n}"${n === 3 ? ' selected' : ''}>${n} min</option>`).join('')}</select></label>
      <label class="gr-sw exp-sec"${tramos.length ? '' : ' hidden'}><input type="radio" name="que" value="secuencia"> <span><b>${tr('La secuencia entera')}</b><br><small class="exp-tramos"></small></span></label>
      <p class="gr-estado" role="status"></p>
      <div class="gr-botones"><button type="button" class="gr-principal exp-crear">${tr('Crear audio')}</button>
      <button type="submit" class="gr-suave" formnovalidate>${tr('Cancelar')}</button></div>`);
    const $ = s => d.querySelector(s), que = () => d.querySelector('input[name=que]:checked').value;
    const describir = [nombrePalo(e.palo), actual ? tr(actual.nombre) : '', Math.round(e.bpm) + ' bpm'].filter(Boolean).join(' · ');
    $('.exp-ahora').textContent = describir;
    let previsto = null;
    if (tramos.length) {
      previsto = guion({ tramos });
      $('.exp-tramos').textContent = [...new Set(tramos.map(t => nombrePalo(t.palo)))].join(', ') + ' · ' + G.mmss(previsto.segundos);
    }
    const estado = $('.gr-estado'), dur = $('.exp-dur');
    const pintar = () => {
      dur.hidden = que() !== 'ahora';
      estado.textContent = que() === 'secuencia' && previsto.cortado ? tr('Máximo 10 minutos por grabación') + '.' : '';
    };
    d.addEventListener('change', pintar);
    let cerrado = false;
    d.addEventListener('close', () => { cerrado = true; });
    $('.exp-crear').onclick = async () => {
      const sec = que() === 'secuencia', crear = $('.exp-crear');
      crear.disabled = true;
      d.querySelectorAll('input,select').forEach(x => { x.disabled = true; });
      const avance = p => { estado.textContent = tr('Creando el audio…') + ' ' + Math.round(p * 100) + ' %'; };
      avance(0);
      let r;
      try {
        r = await render(guion(sec ? { tramos } : { segundos: +dur.querySelector('select').value * 60 }), { avance, cancelado: () => cerrado });
      } catch (err) {
        console.warn('ExportarAudio', err);
        estado.textContent = tr('No se pudo crear el audio.');
        crear.disabled = false;
        d.querySelectorAll('input,select').forEach(x => { x.disabled = false; });
        return;
      }
      if (!r || cerrado) return;
      d.close();
      G.panel({ sr: r.sr, fuente: r.pcm, mic: null }, {
        nueva: true, titulo: tr('Descargar audio'), nombre: sec ? tr('Secuencia') + ' · ' + nombrePalo(tramos[0].palo) : describir,
        datos: sec ? null : { palo: e.palo, marcaje: e.marcaje, bpm: e.bpm },
        texto: (App.nombre || '') + ' · ' + location.origin + location.pathname
      });
    };
  }

  // ---------- botón ----------
  function boton() {
    const ref = document.getElementById('misGrabaciones');
    if (!ref || document.getElementById('exportarAudio')) return;
    const css = document.createElement('style');
    css.textContent = `.exp-panel select{font:inherit;min-height:44px;padding:8px 10px;border-radius:10px;border:1.5px solid var(--linea,var(--borde,#ccc));background:#fff;color:#222}
      .gr-panel.exp-panel .gr-sw{margin-top:0}.gr-panel.exp-panel .gr-sw span{display:block}.exp-panel small{opacity:.75}.exp-panel [hidden]{display:none!important}.exp-panel .exp-dur{padding-inline-start:30px}`;
    document.head.appendChild(css);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'exportarAudio';
    b.textContent = '⬇ ' + tr('Descargar audio');
    b.title = tr('Crea un archivo con el ritmo tal como lo tienes puesto (sonidos, volumen, voz y cuenta de entrada), sin tener que grabarlo.');
    b.onclick = abrir;
    ref.after(b);
  }
  // los textos en otros idiomas, antes de poner el botón
  if (window.I18N && I18N.lang !== 'es') {
    const s = document.createElement('script');
    s.charset = 'utf-8'; s.src = BASE + 'exportar-i18n/' + I18N.lang + '.js';
    s.onload = s.onerror = boton;
    document.head.appendChild(s);
  } else boton();

  window.ExportarAudio = { guion, render, abrir };
})();
