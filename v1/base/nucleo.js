/*
 * nucleo.js — Lo común a todas las utilidades (y a las apps que salgan de esta base).
 *
 * Nivel 1 (todas las apps). Se carga después de js/config.js de la web (window.MusicaApp).
 *
 * window.Musica:
 *   APP                         window.MusicaApp (lo propio de la web: web, nombre, prefijo, herramientas…)
 *   ctx()                       AudioContext compartido (se crea/reanuda con un gesto)
 *   salida                      nodo de salida común (volumen + recorte suave)
 *   microfono.pedir(quien)      -> MediaStream sin filtros (eco, ruido, ganancia apagados)
 *   microfono.soltar(quien)     lo suelta; el micro se apaga cuando nadie lo usa
 *   notas: nombre(midi, {octava, bemol}), frec(midi), midiDe(frec), cents(frec, midi)
 *   ajustes: get(clave, def), set(clave, valor)        localStorage propio de la app
 *   on(evento, fn), emitir(evento, datos)              las utilidades se hablan por aquí
 *   enviar(destino, datos)       emite y lleva la vista a esa utilidad, con aviso
 *   registrar({id, titulo, icono, resumen, crear})     cada utilidad se apunta así
 *   aviso(texto)                 mensaje corto abajo
 *   despierto(true|false)        mantener la pantalla encendida (Wake Lock)
 *   db                           IndexedDB '<prefijo>' (almacenes tomas, canciones): guardar(almacen, obj), todos(almacen), borrar(almacen, id)
 *   aWav(canales, sr)            Blob WAV 16 bits
 */
(function () {
  'use strict';
  const APP = window.MusicaApp || window.PERFIL || {};
  const WEB = APP.web || 'musica';
  const PREFIJO = APP.prefijo || ('musica-' + WEB);     // no cambiarlo nunca: se perdería lo guardado
  const M = window.Musica = { APP, PERFIL: APP, WEB, PREFIJO };

  // ---------- ajustes ----------
  const PRE = PREFIJO + ':';
  M.ajustes = {
    get(k, def) { try { const v = localStorage.getItem(PRE + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- eventos ----------
  const oyentes = {};
  M.on = (ev, fn) => { (oyentes[ev] = oyentes[ev] || []).push(fn); };
  M.emitir = (ev, d) => { (oyentes[ev] || []).forEach(fn => { try { fn(d); } catch (e) { console.error(e); } }); };

  // ---------- audio ----------
  let ctx = null;
  M.ctx = function () {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'interactive' });
      // salida común: volumen general y un recorte suave para que nada sature en el móvil
      const vol = ctx.createGain();
      vol.gain.value = 1;
      const rec = ctx.createWaveShaper();
      const n = 2048, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(1.2 * x) / Math.tanh(1.2); }
      rec.curve = c;
      vol.connect(rec); rec.connect(ctx.destination);
      M.salida = vol;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  };
  // iPhone: el primer toque desbloquea el audio
  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }, { capture: true, passive: true }));

  // ---------- micrófono ----------
  const usuarios = new Set();
  let flujo = null, pidiendo = null;
  M.microfono = {
    async pedir(quien) {
      usuarios.add(quien);
      if (flujo && flujo.active) return flujo;
      if (!pidiendo) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Este navegador no deja usar el micrófono. Abre la web con https en Chrome, Safari o Firefox.');
        pidiendo = navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
        }).then(s => { flujo = s; return s; }).finally(() => { pidiendo = null; });
      }
      try { return await pidiendo; }
      catch (e) {
        usuarios.delete(quien);
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw new Error('No hay permiso para el micrófono. Actívalo en los ajustes del navegador para esta web.');
        if (e && e.name === 'NotFoundError') throw new Error('No se encuentra ningún micrófono.');
        throw e;
      }
    },
    soltar(quien) {
      usuarios.delete(quien);
      if (!usuarios.size && flujo) { flujo.getTracks().forEach(t => t.stop()); flujo = null; }
    },
    enUso: () => usuarios.size > 0
  };
  // al ocultar la app se suelta el micro (iPhone lo exige; además ahorra batería)
  document.addEventListener('visibilitychange', () => { if (document.hidden) M.emitir('oculta'); });

  // ---------- notas ----------
  const LATINA = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  const LATINA_B = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  const ANGLO = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const ANGLO_B = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const lang = (window.I18N && window.I18N.lang) || 'es';
  const latinaPorDefecto = /^(es|it|fr|pt|ro|ca|gl|eu|ru|uk|el|tr|he|ar|fa)$/.test(lang);
  // Perfil común: La (440/442…) y notación se eligen una vez y valen para todas las apps
  // (mismo origen, misma localStorage). Si no hay perfil, manda el ajuste propio de cada app.
  const PERFIL = 'musica-comun:perfil';
  const perfil = M.perfil = {
    leer() { try { return JSON.parse(localStorage.getItem(PERFIL)) || {}; } catch (e) { return {}; } },
    poner(k, v) { try { const p = perfil.leer(); p[k] = v; localStorage.setItem(PERFIL, JSON.stringify(p)); } catch (e) {} }
  };
  const notas = M.notas = {
    get latina() { const p = perfil.leer().notacion; return (p || M.ajustes.get('notacion', APP.notacion || (latinaPorDefecto ? 'latina' : 'anglo'))) === 'latina'; },
    set latina(v) { const n = v ? 'latina' : 'anglo'; M.ajustes.set('notacion', n); perfil.poner('notacion', n); M.emitir('notacion', v); },
    get la() { return perfil.leer().la || M.ajustes.get('la', APP.laDefecto || 440); },
    set la(v) { M.ajustes.set('la', v); perfil.poner('la', v); M.emitir('la', v); },
    lista(bemol) { return notas.latina ? (bemol ? LATINA_B : LATINA) : (bemol ? ANGLO_B : ANGLO); },
    clase(pc, bemol) { return notas.lista(bemol)[((pc % 12) + 12) % 12]; },
    nombre(midi, o) {
      o = o || {};
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      const n = notas.lista(o.bemol)[pc];
      return o.octava === false ? n : n + (Math.floor(Math.round(midi) / 12) - 1);
    },
    frec(midi, la) { return (la || notas.la) * Math.pow(2, (midi - 69) / 12); },
    midiDe(f, la) { return 69 + 12 * Math.log2(f / (la || notas.la)); },
    // nombre de nota (C, C#, Db, Do, Re♭, Sol#…) -> clase 0..11, o -1
    leer(txt) {
      if (!txt) return -1;
      let s = String(txt).trim().replace('♯', '#').replace('♭', 'b');
      const lat = s.match(/^(do|re|mi|fa|sol|la|si)(#|b)?/i);
      let pc, alt;
      if (lat) { pc = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 }[lat[1].toLowerCase()]; alt = lat[2]; }
      else {
        const an = s.match(/^([A-Ga-g])(#|b)?/);
        if (!an) return -1;
        pc = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[an[1].toLowerCase()]; alt = an[2];
      }
      if (alt === '#') pc++; else if (alt === 'b') pc--;
      return (pc + 12) % 12;
    }
  };

  // si otra pestaña o app cambia el perfil, aquí también se entera
  window.addEventListener('storage', e => {
    if (e.key !== PERFIL) return;
    try {
      const n = JSON.parse(e.newValue) || {}, o = JSON.parse(e.oldValue) || {};
      if (n.la !== o.la && n.la) M.emitir('la', n.la);
      if (n.notacion !== o.notacion && n.notacion) M.emitir('notacion', n.notacion === 'latina');
    } catch (err) {}
  });

  // ---------- registro de utilidades ----------
  const herramientas = M.herramientas = {};
  M.registrar = h => { herramientas[h.id] = h; };

  M.enviar = function (destino, datos, texto) {
    M.emitir('a:' + destino, datos);
    const h = herramientas[destino];
    const sec = document.getElementById('h-' + destino);
    if (sec) {
      if (sec.tagName === 'DETAILS') sec.open = true;
      if (M.abrirSeccion) M.abrirSeccion(destino);      // una utilidad por pantalla (menu-abajo.js, una-a-una.js)
      else sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      sec.classList.remove('recibe'); void sec.offsetWidth; sec.classList.add('recibe');
    }
    if (texto || h) M.aviso(texto || ('Enviado a ' + h.titulo));
  };

  // ---------- aviso ----------
  let caja = null, tAviso = 0;
  M.aviso = function (t, ms) {
    if (!caja) {
      caja = document.createElement('div');
      caja.className = 'aviso';
      caja.setAttribute('role', 'status');
    }
    // a pantalla completa solo se ve lo que está dentro de ese elemento
    const sitio = document.fullscreenElement || document.body;
    if (caja.parentNode !== sitio) sitio.appendChild(caja);
    caja.textContent = t;
    caja.classList.add('ver');
    clearTimeout(tAviso);
    tAviso = setTimeout(() => caja.classList.remove('ver'), ms || 2600);
  };

  // ---------- pantalla encendida ----------
  let candado = null, quiere = 0;
  async function pedirCandado() {
    try { if ('wakeLock' in navigator && !candado) { candado = await navigator.wakeLock.request('screen'); candado.addEventListener('release', () => { candado = null; }); } } catch (e) {}
  }
  M.despierto = function (si) {
    quiere = Math.max(0, quiere + (si ? 1 : -1));
    if (quiere) pedirCandado();
    else if (candado) { candado.release().catch(() => {}); candado = null; }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && quiere) pedirCandado(); });

  // ---------- IndexedDB ----------
  let dbp = null;
  function abrir() {
    if (dbp) return dbp;
    dbp = new Promise((ok, mal) => {
      const r = indexedDB.open(PREFIJO, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        ['tomas', 'canciones'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    return dbp;
  }
  function tx(alm, modo, fn) {
    return abrir().then(d => new Promise((ok, mal) => {
      const t = d.transaction(alm, modo), s = t.objectStore(alm);
      const r = fn(s);
      t.oncomplete = () => ok(r && r.result);
      t.onerror = () => mal(t.error);
    }));
  }
  M.db = {
    guardar: (alm, o) => tx(alm, 'readwrite', s => s.put(o)),
    todos: (alm) => tx(alm, 'readonly', s => s.getAll()),
    uno: (alm, id) => tx(alm, 'readonly', s => s.get(id)),
    borrar: (alm, id) => tx(alm, 'readwrite', s => s.delete(id))
  };

  // ---------- WAV ----------
  M.aWav = function (canales, sr) {
    const nc = canales.length, n = canales[0].length;
    const b = new ArrayBuffer(44 + n * 2 * nc), v = new DataView(b);
    const txt = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2 * nc, true); txt(8, 'WAVE');
    txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * nc, true); v.setUint16(32, 2 * nc, true); v.setUint16(34, 16, true);
    txt(36, 'data'); v.setUint32(40, n * 2 * nc, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
      const x = Math.max(-1, Math.min(1, canales[c][i]));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2;
    }
    return new Blob([b], { type: 'audio/wav' });
  };

  // ---------- utilidades de interfaz ----------
  M.el = function (html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  M.tiempo = function (s) {
    s = Math.max(0, s || 0);
    const m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  };
  M.descargar = function (blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
})();
