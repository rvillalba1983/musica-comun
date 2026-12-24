/*
 * grabador.js — "Tus sonidos": grabar o subir tus propios golpes (y jaleos o coros) y elegir cuál suena.
 * Los instrumentos salen de FlamencoSonidos.CATALOGO; claves del navegador con MusicaApp.prefijo.
 *
 * Cada grabación se recorta (quita silencios) y se normaliza. Los golpes (palmas, cajón,
 * nudillos) se cortan justo en el ataque para que caigan a tiempo.
 * - Si has entrado con Google (window.JaleosNube, ver nube.js), se sube a Supabase y lo ve
 *   todo el mundo. Por defecto suenan las del autor de la web y las tuyas; las de otras
 *   personas se pueden elegir una a una. Cada uno borra lo suyo; el autor, todo.
 * - Si no, se guarda solo en este navegador (IndexedDB). Al entrar el autor, las de su
 *   navegador se suben solas.
 * Por instrumento se elige qué suena: el sonido sintético, todas las grabaciones (alternando)
 * o una toma concreta. Se pasa a FlamencoSonidos.ponerGrabaciones(instrumento, ...).
 * Pinta su interfaz dentro de #jaleosPropios.
 */
(function () {
  'use strict';
  const S = window.FlamencoSonidos, M = window.FlamencoMarcajes, N = window.JaleosNube;
  const caja = document.getElementById('jaleosPropios');
  if (!caja || !S) return;

  const App = window.MusicaApp || {};
  // Instrumentos del catálogo de sonidos.js de cada web; 'jaleo' (jaleos, coros) es voz, el resto golpes
  const INSTR = S.CATALOGO.map(c => ({ id: c.id, nombre: c.nombre, golpe: c.id !== 'jaleo' }));
  // Cómo se llaman las voces en esta web: jaleo/jaleos (flamenco), coro/coros (latino)
  const VOZ = App.voces || { uno: 'jaleo', varios: 'jaleos' };
  const datosDe = id => INSTR.find(i => i.id === id);
  const SEG_GRABAR = { golpe: 1.5, voz: 3 };     // duración máxima de una toma con el micro
  const SEG_MAX = { golpe: 0.8, voz: 5 };        // duración máxima tras recortar
  const DB = App.prefijo || 'metronomo-flamenco', ALMACEN = 'jaleos';
  const ELECCION = DB + ':eleccion';

  // ---------- IndexedDB ----------
  function abrir() {
    return new Promise((ok, mal) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN, { keyPath: 'id', autoIncrement: true });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
  }
  async function tx(modo, fn) {
    const db = await abrir();
    return new Promise((ok, mal) => {
      const t = db.transaction(ALMACEN, modo);
      const res = fn(t.objectStore(ALMACEN));
      t.oncomplete = () => ok(res && res.result);
      t.onerror = () => mal(t.error);
    });
  }
  // las grabaciones antiguas no tenían instrumento: eran jaleos
  const todas = () => tx('readonly', s => s.getAll())
    .then(l => (l || []).map(j => Object.assign({ instrumento: 'jaleo' }, j)));
  const guardar = j => tx('readwrite', s => s.add(j));
  const borrar = id => tx('readwrite', s => s.delete(id));

  // ---------- Procesado ----------
  function aMono(buffer) {
    const n = buffer.length, mono = new Float32Array(n);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < n; i++) mono[i] += d[i] / buffer.numberOfChannels;
    }
    return mono;
  }
  function energia(mono, v) {
    const rms = [];
    for (let i = 0; i < mono.length; i += v) {
      let s = 0;
      for (let k = i; k < Math.min(mono.length, i + v); k++) s += mono[k] * mono[k];
      rms.push(Math.sqrt(s / v));
    }
    return rms;
  }
  function normalizar(out, sr, ataque) {
    let pico = 0;
    for (const x of out) pico = Math.max(pico, Math.abs(x));
    const g = 0.9 / pico, fundido = Math.floor(sr * 0.04);
    for (let i = 0; i < out.length; i++) {
      let e = g;
      if (i < ataque) e *= i / ataque;
      if (i > out.length - fundido) e *= (out.length - i) / fundido;
      out[i] *= e;
    }
    return out;
  }
  // Voz: quita silencios de delante y detrás.
  function limpiarVoz(buffer) {
    const sr = buffer.sampleRate, mono = aMono(buffer);
    const v = Math.max(1, Math.floor(sr * 0.01));
    const rms = energia(mono, v), max = Math.max(...rms);
    if (max < 0.005) return null;
    const umbral = max * 0.08;
    const a = rms.findIndex(x => x > umbral);
    const b = rms.length - 1 - [...rms].reverse().findIndex(x => x > umbral);
    let out = mono.slice(Math.max(0, (a - 3) * v), Math.min(mono.length, (b + 15) * v));
    if (out.length > sr * SEG_MAX.voz) out = out.slice(0, sr * SEG_MAX.voz);
    return { pcm: normalizar(out, sr, 64), sr };
  }
  // Golpe: empieza 2 ms antes del ataque (para que suene a tiempo) y acaba al apagarse.
  // Si hay varios golpes, se queda con el más fuerte.
  function limpiarGolpe(buffer) {
    const sr = buffer.sampleRate, mono = aMono(buffer);
    let pico = 0, iPico = 0;
    for (let i = 0; i < mono.length; i++) if (Math.abs(mono[i]) > pico) { pico = Math.abs(mono[i]); iPico = i; }
    if (pico < 0.02) return null;
    // ataque: primer punto, hasta 60 ms antes del pico, que supera el 15 % del pico
    let ini = iPico;
    const limite = Math.max(0, iPico - Math.floor(sr * 0.06));
    for (let i = limite; i <= iPico; i++) if (Math.abs(mono[i]) > pico * 0.15) { ini = i; break; }
    ini = Math.max(0, ini - Math.floor(sr * 0.002));
    // final: cuando la energía cae por debajo del 3 % durante 30 ms
    const v = Math.max(1, Math.floor(sr * 0.005));
    let fin = Math.min(mono.length, ini + Math.floor(sr * SEG_MAX.golpe)), bajos = 0;
    for (let i = iPico; i < fin; i += v) {
      let s = 0;
      for (let k = i; k < Math.min(mono.length, i + v); k++) s += mono[k] * mono[k];
      bajos = Math.sqrt(s / v) < pico * 0.03 ? bajos + 1 : 0;
      if (bajos >= 6) { fin = i + v; break; }
    }
    return { pcm: normalizar(mono.slice(ini, fin), sr, 8), sr };
  }

  const quiereAutor = /[?&]autor\b/.test(location.search);
  if (quiereAutor) {   // el autor va directo a la sección de Sonidos
    setTimeout(() => { const t = document.getElementById('panelSonidos'); if (window.MandosMenu) MandosMenu.abrir(t); if (t) t.scrollIntoView({ behavior: 'smooth' }); }, 300);
  }

  // Duración de los golpes grabados: la misma que el sonido de serie de cada instrumento,
  // para que una grabación propia no descuadre el compás. Los jaleos no se tocan.
  const LARGO_RESERVA = {}; S.CATALOGO.forEach(c => { if (c.largo) LARGO_RESERVA[c.id] = c.largo; });
  function largoDe(inst) {
    const R = window.FlamencoSonidosReales;
    const b64 = R && R.sonidos && R.sonidos[inst] && R.sonidos[inst][0];
    if (b64) return Math.floor(b64.length * 3 / 4 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)) / R.sr;
    return LARGO_RESERVA[inst] || 0;
  }
  function ajustarLargo(pcm, sr, inst) {
    const seg = largoDe(inst);
    if (!seg) return pcm;
    const n = Math.round(seg * sr);
    if (pcm.length === n) return pcm;
    const out = new Float32Array(n);                 // si es más corta, el resto queda en silencio
    out.set(pcm.subarray(0, n));
    if (pcm.length > n) {                            // si es más larga, se corta con un fundido de 20 ms
      const f = Math.min(n, Math.floor(sr * 0.02));
      for (let i = 0; i < f; i++) out[n - 1 - i] *= i / f;
    }
    return out;
  }

  // ---------- Estado ----------
  let admin = false, yo = null;   // yo = {id, nombre, admin} si hay sesión
  let nube = [];        // [{id, instrumento, texto, ruta, pcm, sr}]
  let locales = [];     // [{id, instrumento, texto, pcm, sr}]
  let actual = App.grabarPrimero || INSTR[0].id;
  const eleccion = JSON.parse(localStorage.getItem(ELECCION) || '{}');   // instrumento -> 'auto'|'sintetico'|'todas'|clave
  const clave = j => (j.ruta ? 'n:' : 'l:') + j.id;
  const tomasDe = inst => nube.concat(locales).filter(j => j.instrumento === inst);
  const esMia = j => !j.ruta || (!!yo && j.autor === yo.id);
  const deConfianza = j => esMia(j) || !N || N.esOficial(j);       // las que suenan sin elegirlas
  const tomasBase = inst => tomasDe(inst).filter(deConfianza);
  const deQuien = j => !j.ruta ? 'este navegador' : esMia(j) ? 'tuya · web' : N.esOficial(j) ? 'web'
    : 'de ' + (j.autor_nombre || 'alguien').split(' ')[0];
  const puedoBorrar = j => !j.ruta || (!!yo && (yo.admin || j.autor === yo.id));

  function aplicar() {
    INSTR.forEach(i => {
      const tomas = tomasBase(i.id);
      let e = eleccion[i.id] || 'auto';
      // Jaleos: siempre todas las grabadas, una distinta cada vez (antes 'auto' dejaba solo la primera)
      if (i.id === 'jaleo') e = 'todas';
      let usar;
      if (e === 'sintetico' || e === 'serie-turnar') usar = [];
      else if (e === 'todas') usar = tomas;
      else usar = tomasDe(i.id).filter(j => clave(j) === e);
      // 'auto' o toma elegida que ya no existe: la primera grabación (siempre la misma)
      if (e !== 'sintetico' && e !== 'serie-turnar' && e !== 'todas' && !usar.length) usar = tomas.slice(0, 1);
      S.alternar[i.id] = e === 'todas' || e === 'serie-turnar';
      S.ponerGrabaciones(i.id, usar.map(j => ({
        pcm: i.golpe ? ajustarLargo(j.pcm, j.sr, i.id) : j.pcm, sr: j.sr, texto: j.texto })));
    });
  }

  // ---------- Guardar una toma ----------
  async function procesar(datos, inst, texto) {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const buf = await ac.decodeAudioData(datos);
      const limpio = datosDe(inst).golpe ? limpiarGolpe(buf) : limpiarVoz(buf);
      if (!limpio) return null;
      if (datosDe(inst).golpe) limpio.pcm = ajustarLargo(limpio.pcm, limpio.sr, inst);
      const t = texto || `${datosDe(inst).nombre} ${tomasDe(inst).length + 1}`;
      if (yo) {
        const lim = (N.LIMITES || {}).audios || 2;
        // 2 por cada sonido; en jaleos (coros), 2 por cada frase (supabase/limites-jaleos.sql hace lo mismo)
        const esVoz = inst === 'jaleo';
        if (!yo.admin && nube.filter(j => j.instrumento === inst && j.autor === yo.id && (!esVoz || j.texto === t)).length >= lim) {
          throw new Error(esVoz
            ? `Límite: puedes tener ${lim} audios de cada ${VOZ.uno} en la web y ya tienes ${lim} de «${t}». Borra uno de los tuyos o elige otra frase.`
            : `Límite: puedes tener ${lim} audios de ${datosDe(inst).nombre.toLowerCase()} en la web. Borra uno de los tuyos para subir otro.`);
        }
        aviso('Subiendo a la web…');
        await N.subir({ instrumento: inst, texto: t, sr: limpio.sr, pcm: limpio.pcm });
        await cargarNube();
        return 'web';
      }
      await guardar({ instrumento: inst, texto: t, sr: limpio.sr, pcm: limpio.pcm, fecha: Date.now() });
      return 'local';
    } finally { ac.close(); }
  }
  const textoElegido = () => actual === 'jaleo' ? caja.querySelector('.frase').value : null;

  // ---------- Grabación ----------
  let grabando = null;
  async function empezar() {
    const flujo = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: actual === 'jaleo', autoGainControl: false }
    });
    const trozos = [];
    const rec = new MediaRecorder(flujo);
    rec.ondataavailable = e => e.data.size && trozos.push(e.data);
    const fin = new Promise(ok => { rec.onstop = ok; });
    const inst = actual, texto = textoElegido();
    rec.start();
    const tope = setTimeout(parar, (datosDe(inst).golpe ? SEG_GRABAR.golpe : SEG_GRABAR.voz) * 1000);
    grabando = { rec, flujo, tope };
    pintarBoton();
    await fin;
    flujo.getTracks().forEach(t => t.stop());
    const blob = new Blob(trozos, { type: rec.mimeType });
    const r = await procesar(await blob.arrayBuffer(), inst, texto);
    aviso(!r ? 'No se ha oído nada. Acércate al micrófono y prueba otra vez.'
             : r === 'web' ? 'Guardado en la web.' : 'Guardado en este navegador.');
    await refrescar();
  }
  function parar() {
    if (!grabando) return;
    clearTimeout(grabando.tope);
    if (grabando.rec.state !== 'inactive') grabando.rec.stop();
    grabando = null;
    pintarBoton();
  }

  async function subirArchivos(archivos) {
    const inst = actual, texto = textoElegido();
    let bien = 0; const mal = [];
    for (const f of archivos) {
      aviso(`Procesando ${f.name}…`);
      try {
        const r = await procesar(await f.arrayBuffer(), inst, texto);
        if (!r) mal.push(f.name + ' (no se oye nada)'); else bien++;
      } catch (e) {
        if (/^Límite/.test(e.message || '')) { aviso(e.message); await refrescar(); return; }
        mal.push(f.name + ' (formato no compatible)');
      }
    }
    aviso((bien ? `${bien} audio(s) añadidos a ${datosDe(inst).nombre}${texto ? ' como «' + texto + '»' : ''}${yo ? ' en la web' : ' en este navegador'}.` : '') +
          (mal.length ? ' No se pudieron usar: ' + mal.join(', ') + '.' : ''));
    await refrescar();
  }

  // ---------- Escuchar ----------
  let ctxEscucha = null;
  function escuchar(j) {
    if (j.sintetico) {                 // sonido de serie hecho por síntesis: lo toca sonidos.js
      const Mo = window.FlamencoMotor;
      if (Mo && Mo.preparar) Mo.preparar();
      S.probarDeSerie(j.instrumento);
      return;
    }
    ctxEscucha = ctxEscucha || new (window.AudioContext || window.webkitAudioContext)();
    ctxEscucha.resume();
    const b = ctxEscucha.createBuffer(1, j.pcm.length, j.sr);
    b.copyToChannel(j.pcm, 0);
    const s = ctxEscucha.createBufferSource();
    s.buffer = b; s.connect(ctxEscucha.destination); s.start();
  }

  // ---------- Web (Supabase) ----------
  async function cargarNube() {
    if (!N || !N.disponible) return;
    try {
      const lista = await N.listar();
      const yaBajados = new Map(nube.map(j => [j.id, j]));
      nube = (await Promise.all(lista.map(async j => {
        if (yaBajados.has(j.id)) return yaBajados.get(j.id);
        try { return Object.assign({}, j, await N.descargar(j)); } catch (e) { console.warn(e); return null; }
      }))).filter(Boolean);
    } catch (e) { console.warn('Sonidos de la web no disponibles:', e.message || e); }
  }

  let subiendo = null;
  function subirLocales() {          // una sola subida a la vez (la sesión avisa varias veces)
    subiendo = subiendo || subirLocalesYa().finally(() => { subiendo = null; });
    return subiendo;
  }
  async function subirLocalesYa() {
    const lista = await todas().catch(() => []);
    if (!lista.length) return;
    aviso(`Subiendo ${lista.length} grabación(es) de este navegador a la web…`);
    for (const j of lista) {
      await N.subir({ instrumento: j.instrumento, pcm: j.pcm, sr: j.sr, texto: j.texto });
      await borrar(j.id);
      // si estaba elegida, sigue elegida (ahora como toma de la web): se elige "todas"
      if (eleccion[j.instrumento] === 'l:' + j.id) eleccion[j.instrumento] = 'todas';
    }
    localStorage.setItem(ELECCION, JSON.stringify(eleccion));
    aviso('Tus grabaciones de este navegador ya están en la web.');
    await cargarNube();
  }

  // El login está arriba a la derecha (sesion.js); aquí solo se mira si la cuenta es la del autor.
  async function revisarSesion() {
    if (!N || !N.disponible) return;
    const usuario = await N.sesion().catch(() => null);
    yo = usuario ? await N.yo().catch(() => null) : null;
    admin = !!(yo && yo.admin);
    if (admin) {
      try { await subirLocales(); } catch (e) { aviso('No se pudieron subir: ' + (e.message || e)); }
      // restos de usuarios borrados por inactividad (la base de datos no puede borrar los archivos)
      if (N.limpiarHuerfanos) N.limpiarHuerfanos().catch(() => {});
    }
  }

  // ---------- Interfaz ----------
  function frases() {
    const set = new Set();
    const info = (M && M.info) || {};
    Object.keys(info).forEach(p => ((info[p].jaleos || {}).textos || []).forEach(t => set.add(t)));
    if (!set.size) ['¡Olé!', '¡Eso es!', '¡Arsa!', '¡Vamos!'].forEach(t => set.add(t));
    return [...set];
  }
  const PALOS_DE = t => {
    const info = (M && M.info) || {};
    return Object.keys(info).filter(p => ((info[p].jaleos || {}).textos || []).includes(t))
      .map(p => info[p].nombre).join(', ');
  };
  function aviso(t) { caja.querySelector('.aviso').textContent = t; }
  function pintarBoton() {
    const b = caja.querySelector('.grabar');
    b.classList.toggle('activo', !!grabando);
    b.textContent = grabando ? '■ Parar' : '● Grabar';
  }

  // Sonidos de serie de un instrumento (grabaciones libres incluidas en la web): se ven y se
  // escuchan en la lista, pero no se pueden borrar.
  const serieCache = {};
  function serieDe(inst) {
    if (serieCache[inst]) return serieCache[inst];
    const R = window.FlamencoSonidosReales, lista = R && R.sonidos && R.sonidos[inst];
    if (!lista) {
      // Sin grabación de serie suena la síntesis: también se puede escuchar (si sonidos.js lo permite)
      if (inst === 'jaleo' || typeof S.probarDeSerie !== 'function') return [];
      const c = S.CATALOGO.find(x => x.id === inst);
      return (serieCache[inst] = [{ serie: true, sintetico: true, instrumento: inst, texto: 'Sonido de serie', largo: (c && c.largo) || 0.2 }]);
    }
    return (serieCache[inst] = lista.map((b64, k) => {
      const bin = atob(b64), n = bin.length, pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const c = bin.charCodeAt(i), mag = (Math.pow(256, (c & 0x7f) / 127) - 1) / 255;
        pcm[i] = c & 0x80 ? -mag : mag;
      }
      return { serie: true, instrumento: inst, texto: 'Sonido de serie' + (lista.length > 1 ? ' ' + (k + 1) : ''), pcm, sr: R.sr };
    }));
  }

  function fila(j, quitar) {
    const li = document.createElement('li');
    if (j.serie) li.className = 'serie';
    const seg = j.sintetico ? j.largo : j.pcm.length / j.sr, dur = seg.toFixed(seg < 1 ? 2 : 1);
    const palos = j.instrumento === 'jaleo' ? PALOS_DE(j.texto) : '';
    const donde = j.serie ? 'viene con la web' : deQuien(j);
    const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');     // el nombre lo pone quien lo subió
    li.innerHTML = `<button class="oir" title="Escuchar">▶</button>
      <span><b></b> <small>${dur} s · ${esc(donde)}${palos ? ' · ' + palos : ''}</small></span>
      ${j.serie ? '<span class="bloqueado" title="Los sonidos de serie no se pueden borrar">🔒</span>'
        : quitar ? '<button class="quitar" title="Borrar">✕</button>' : '<span></span>'}`;
    li.querySelector('b').textContent = j.texto;
    li.querySelector('.oir').onclick = () => escuchar(j);
    if (quitar) li.querySelector('.quitar').onclick = quitar;
    return li;
  }

  // Opciones de «qué suena» para un instrumento; el visor (app.js) las muestra junto a cada fila.
  function eleccionDe(inst) {
    const tomas = tomasDe(inst), esJaleo = inst === 'jaleo', opciones = [];
    const op = (v, t) => opciones.push([v, t]);
    if (!esJaleo) {
      op('sintetico', 'Sonido de serie, siempre el mismo');
      if (S.tieneDeSerie && S.tieneDeSerie(inst)) op('serie-turnar', 'Sonido de serie, turnando varias tomas');
    }
    const base = tomasBase(inst);
    if (!esJaleo) tomas.forEach(j => op(clave(j), (esMia(j) ? 'Mi grabación: ' : N.esOficial(j) ? 'De la web: ' : deQuien(j).replace(/^de/, 'De') + ': ') + j.texto + ' (siempre la misma)'));
    if (base.length > 1 || esJaleo) op('todas', esJaleo ? 'Todas las grabadas' : `Las ${base.length} grabaciones, turnándose`);
    let e = eleccion[inst] || 'auto';
    if (e === 'auto') e = esJaleo ? 'todas' : base.length ? clave(base[0]) : 'sintetico';
    if (!opciones.some(o => o[0] === e)) e = base.length > 1 ? 'todas' : base.length ? clave(base[0]) : 'sintetico';
    const corto = e === 'sintetico' ? 'serie' : e === 'serie-turnar' ? 'serie, turnando' : e === 'todas' ? (esJaleo ? tomas.length + ' grabados' : 'grabaciones, turnando') : 'grabación';
    const ayuda = e === 'sintetico'
      ? 'Suena siempre el mismo golpe de serie (grabación real), sin cambios de timbre.'
      : e === 'serie-turnar'
        ? 'Cada golpe usa una toma de serie distinta: más natural, pero el timbre va cambiando.'
        : e === 'todas'
          ? (esJaleo ? `Suenan tus ${VOZ.varios} grabados, uno distinto cada vez.` : 'Cada golpe usa una de tus grabaciones: más natural, pero el timbre va cambiando.')
          : 'Suena siempre esta grabación, sin cambios de timbre.';
    return { opciones, valor: e, corto, ayuda, tomas: tomas.length };
  }
  window.ElegirSonido = {
    de: eleccionDe,
    elegir(inst, v) {
      eleccion[inst] = v;
      localStorage.setItem(ELECCION, JSON.stringify(eleccion));
      aplicar(); avisarCambio();
    },
    // Lleva a «Tus sonidos» con ese instrumento elegido, para grabar o subir
    grabar(inst) {
      if (!grabando && datosDe(inst)) { actual = inst; aviso(''); refrescar(); }
      const t = document.getElementById('panelSonidos'); if (window.MandosMenu) MandosMenu.abrir(t); if (t) t.scrollIntoView({ behavior: 'smooth' });
    },
  };
  const avisarCambio = () => document.dispatchEvent(new CustomEvent('flamenco:sonidos'));

  async function refrescar() {
    try { locales = await todas(); } catch (e) { locales = []; aviso('Este navegador no deja guardar grabaciones.'); }
    aplicar();
    const ul = caja.querySelector('.tomas');
    ul.innerHTML = '';
    const tomas = tomasDe(actual);
    serieDe(actual).forEach(j => ul.appendChild(fila(j)));
    tomas.forEach(j => ul.appendChild(fila(j, j.ruta
      ? (puedoBorrar(j) ? async () => {
          try { await N.borrar(j); nube = nube.filter(x => x.id !== j.id); refrescar(); }
          catch (e) { aviso('No se pudo borrar: ' + (e.message || e)); }
        } : null)
      : async () => { await borrar(j.id); refrescar(); })));
    if (!yo && tomas.some(j => j.ruta)) {
      const li = document.createElement('li'); li.className = 'vacio';
      li.innerHTML = 'Entra con Google (arriba a la derecha) para subir tus sonidos a la web. Cada uno puede borrar los suyos.';
      ul.appendChild(li);
    }
    if (!tomas.length) {
      const li = document.createElement('li'); li.className = 'vacio';
      li.textContent = actual === 'jaleo' ? `Aún no hay ${VOZ.varios} grabados, así que no sonará ninguno.`
        : 'Aún no tienes grabaciones propias de este sonido: suena el de serie.';
      ul.appendChild(li);
    }
    // contador en cada pestaña
    caja.querySelectorAll('.instr button').forEach(b => {
      const n = tomasDe(b.dataset.id).length;
      b.querySelector('small').textContent = n ? n : '';
      b.setAttribute('aria-pressed', b.dataset.id === actual);
    });
    caja.querySelector('.frase').hidden = actual !== 'jaleo';
    caja.querySelector('.publico').hidden = !yo;
    avisarCambio();
    document.dispatchEvent(new CustomEvent('jaleos-cambiados', { detail: { total: tomasDe('jaleo').length } }));
  }

  caja.innerHTML = `
    <p class="nota">${App.notaGrabar || `Un solo golpe por toma (o un ${VOZ.uno} con su frase). También valen notas de voz del móvil.`}</p>
    <div class="instr" role="group" aria-label="Instrumento">
      ${INSTR.map(i => `<button data-id="${i.id}">${i.nombre} <small></small></button>`).join('')}
    </div>
    <div class="grabador">
      <select class="frase" aria-label="Frase del ${VOZ.uno}" hidden></select>
      <button class="grabar">● Grabar</button>
      <label class="subir">⬆ Subir<input type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg,.opus,.aac,.amr,.3gp" multiple hidden></label>
    </div>
    <p class="aviso" role="status"></p>
    <p class="nota publico" hidden>Lo que subas a la web será público, con tu nombre de pila. Sube solo lo que sea tuyo.</p>
    <ul class="tomas"></ul>`;

  const sel = caja.querySelector('.frase');
  frases().forEach(t => { const o = document.createElement('option'); o.textContent = t; sel.appendChild(o); });
  caja.querySelectorAll('.instr button').forEach(b => b.onclick = () => {
    if (grabando) return;
    actual = b.dataset.id; aviso(''); refrescar();
  });
  const entrada = caja.querySelector('.subir input');
  entrada.onchange = () => {
    const lista = [...entrada.files];
    entrada.value = '';
    if (lista.length) subirArchivos(lista).catch(e => aviso('Error al subir: ' + (e.message || e)));
  };
  caja.querySelector('.grabar').onclick = () => {
    if (grabando) return parar();
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      aviso('Este navegador no permite grabar desde la página.');
      return;
    }
    empezar().catch(e => {
      grabando = null; pintarBoton();
      aviso(e && e.name === 'NotAllowedError'
        ? 'Hace falta dar permiso al micrófono para grabar.'
        : /^Límite/.test(e && e.message || '') ? e.message
        : 'No se ha podido grabar: ' + (e && e.message || e));
    });
  };

  refrescar()
    .then(cargarNube).then(refrescar)
    .then(revisarSesion).then(refrescar);
  if (N) N.alCambiarSesion(() => revisarSesion().then(refrescar));
})();
