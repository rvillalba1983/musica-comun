/*
 * pista.js — Bases con el clic en un solo oído: la música por un canal, para la sala, y el clic por el otro, para el músico
 * (nivel 2: utilidades). Lo usan Directo (lanzar la base en el escenario) y Practica (clic encima de la canción).
 * Necesita nucleo.js, panel.js (textos de pista-i18n/) y pulso.js (sacar el tempo).
 *
 * El clic no va en el archivo: se programa con el reloj del audio, el mismo que toca la música, así que no se separan.
 * Con cada canción de Practica se guarda dónde cae: r.pista = {clic, bpm, uno, pulsos, cuenta, fijo}
 *   clic: si suena;  bpm: con decimales;  uno: segundo del primer «1»;  pulsos: por compás;  cuenta: compases de entrada;
 *   fijo: false si el tempo de la grabación cambia
 * Lo del aparato (qué oído, volúmenes) va en localStorage 'musica-comun:pista', igual para las dos apps.
 *
 * window.Pista:
 *   listo                     Promise: textos cargados
 *   ajustes()                 {lado: 'i' | 'd' | 'dos', musica, clic, propia (música en el oído del clic), todo}
 *   mesa(ctx)                 {musica, clic: los nodos de entrada, usar(si, conClic)}. Sin usar, la música pasa tal cual
 *   destinoClic()             nodo para el clic de la app si se ha elegido separar en todo el concierto; si no, null
 *   clic(ctx, destino)        {poner({t0, pos, rate, a, b, pista, alPulso}), parar()}: clics a partir del segundo pos de la canción,
 *                             que suena en el instante t0 del reloj; a y b, si se repite un trozo
 *   tocar(ctx, buffer, pista, {desde, hasta, sinCuenta, alPulso(n, enCompas, enCuenta), alEmpezar, alFin})
 *                             -> {parar(), conClic(si), sonando}. Se para sola al final
 *   canciones                 {lista(), leer(id), anadir(archivo) -> registro, ponerPista(id, pista), idDe(archivo)}: la biblioteca de Practica
 *   decodificar(blob) -> Promise<AudioBuffer>
 *   editor(caja, {pista, pulsos, bpm, buffer() -> Promise, guardar(pista), nombre, clase, antes()})  clic sí o no, tempo, dónde cae y prueba.
 *                             Devuelve {parar(), poner(pista)}
 *   oidos(caja, {clase, concierto})   qué oído, volúmenes y prueba
 */
(function () {
  'use strict';
  if (window.Pista) return;
  const M = window.Musica;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/pista.js')).replace(/[^/]*$/, '');
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  const listo = window.PanelKit ? PanelKit.textos(new URL('pista-i18n', DIR).href) : Promise.resolve();

  // ---------- ajustes del aparato ----------
  const CLAVE = 'musica-comun:pista', DEF = { lado: 'i', musica: 1, clic: 0.7, propia: 0, todo: false };
  let aj = null;
  function ajustes() {
    if (!aj) { try { aj = Object.assign({}, DEF, JSON.parse(localStorage.getItem(CLAVE))); } catch (e) { aj = Object.assign({}, DEF); } }
    return aj;
  }
  function ajustar(k, v) {
    ajustes()[k] = v;
    try { localStorage.setItem(CLAVE, JSON.stringify(aj)); } catch (e) {}
    if (laMesa) laMesa.repartir();
  }
  window.addEventListener('storage', e => { if (e.key === CLAVE) { aj = null; if (laMesa) laMesa.repartir(); } });

  // ---------- mesa: quién sale por cada lado ----------
  let laMesa = null;
  function mesa(ctx) {
    if (laMesa && laMesa.ctx === ctx) return laMesa;
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const musica = g(1), clic = g(0), estereo = g(1), mono = g(1), lados = ctx.createChannelMerger(2);
    const mI = g(0), mD = g(0), cI = g(0), cD = g(0);
    mono.channelCount = 1; mono.channelCountMode = 'explicit';      // (izquierda + derecha) / 2
    clic.channelCount = 1; clic.channelCountMode = 'explicit';
    musica.connect(estereo); estereo.connect(ctx.destination);
    musica.connect(mono); mono.connect(mI); mono.connect(mD); clic.connect(cI); clic.connect(cD);
    mI.connect(lados, 0, 0); cI.connect(lados, 0, 0); mD.connect(lados, 0, 1); cD.connect(lados, 0, 1);
    lados.connect(ctx.destination);
    let enUso = false, conClic = false;
    function repartir() {
      const a = ajustes(), t = ctx.currentTime, pon = (n, v) => n.gain.setTargetAtTime(v, t, 0.015);
      const izq = a.lado === 'i', dos = a.lado === 'dos', separar = enUso && !dos && (conClic || a.todo);
      pon(musica, enUso ? a.musica : 1);
      pon(estereo, separar ? 0 : 1);
      pon(mI, !separar ? 0 : izq ? a.propia : 1); pon(mD, !separar ? 0 : izq ? 1 : a.propia);
      pon(clic, a.clic); pon(cI, dos || izq ? 1 : 0); pon(cD, dos || !izq ? 1 : 0);
    }
    laMesa = { ctx, musica, clic, repartir, usar(si, con) { enUso = !!si; conClic = !!con; repartir(); } };
    repartir();
    return laMesa;
  }
  const destinoClic = () => (ajustes().todo && ajustes().lado !== 'dos' ? mesa(M.ctx()).clic : null);

  // ---------- el clic ----------
  const onda = (sr, fuerte) => {                        // golpe seco de madera: ruido corto y un tono que cae
    const x = new Float32Array(Math.round(sr * 0.05)), f0 = fuerte ? 1700 : 1150, f1 = fuerte ? 1000 : 700;
    let fase = 0, antes = 0, pico = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr, r = Math.random() * 2 - 1;
      fase += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / 0.008)) / sr;
      x[i] = Math.sin(fase) * Math.exp(-t / 0.011) + 0.5 * (r - antes) * Math.exp(-t / 0.002);
      antes = r; pico = Math.max(pico, Math.abs(x[i]));
    }
    const k = (fuerte ? 0.95 : 0.6) / pico;
    for (let i = 0; i < x.length; i++) x[i] *= k;
    return x;
  };
  const ondas = {};
  const golpes = sr => ondas[sr] || (ondas[sr] = [onda(sr, true), onda(sr, false)]);
  const vale = p => !!p && p.bpm > 0 && p.uno >= 0;
  const ADELANTO = 3;                                   // segundos programados por delante: aguanta con la pantalla bloqueada

  function clic(ctx, destino) {
    const [f, s] = golpes(ctx.sampleRate).map(x => { const b = ctx.createBuffer(1, x.length, ctx.sampleRate); b.copyToChannel(x, 0); return b; });
    let tramo = null, reloj = 0, puestos = [];
    function parar() {
      clearInterval(reloj); tramo = null;
      const t = ctx.currentTime;
      puestos.forEach(p => { if (p.t > t) { try { p.n.stop(); } catch (e) {} p.n.disconnect(); } clearTimeout(p.aviso); });
      puestos = [];
    }
    function programar() {
      const q = tramo, p = q.pista, T = 60 / p.bpm, tope = ctx.currentTime + ADELANTO, pul = p.pulsos || 4;
      for (;;) {
        const seg = p.uno + q.k * T;                    // segundo de la canción donde cae este pulso
        if (q.b > q.a && seg >= q.b - 1e-4) {           // vuelve al principio del trozo que se repite
          const t = q.t0 + (q.b - q.pos) / q.rate;
          if (t > tope) break;
          q.t0 = t; q.pos = q.a; q.k = Math.ceil((q.a - p.uno) / T - 1e-4);
          continue;
        }
        const t = q.t0 + (seg - q.pos) / q.rate;
        if (t > tope || seg >= q.hasta) break;
        const en = ((q.k % pul) + pul) % pul, k = q.k;
        if (t > ctx.currentTime - 0.02) {
          const n = ctx.createBufferSource(), o = { n, t };
          n.buffer = en ? s : f; n.connect(destino); n.start(Math.max(t, ctx.currentTime));
          if (q.alPulso) o.aviso = setTimeout(() => q.alPulso(k, en, k < 0), Math.max(0, (t - ctx.currentTime) * 1000));
          puestos.push(o);
        }
        q.k++;
      }
      puestos = puestos.filter(x => x.t > ctx.currentTime - 1);
    }
    return {
      parar,
      poner(o) {
        parar();
        if (!vale(o.pista)) return;
        tramo = Object.assign({ rate: 1, a: 0, b: 0, hasta: Infinity }, o);
        // un clic que cae justo donde se empieza también suena
        tramo.k = Math.ceil((o.pos - o.pista.uno) / (60 / o.pista.bpm) - 0.02);
        programar(); reloj = setInterval(programar, 400);
      }
    };
  }

  // segundo de la canción en el que empieza a contar (negativo: antes de que suene la música)
  const inicio = p => Math.min(0, p.uno - (p.cuenta || 0) * (p.pulsos || 4) * 60 / p.bpm);

  function tocar(ctx, buffer, pista, o) {
    o = o || {};
    const m = mesa(ctx), con = vale(pista) && pista.clic !== false, hasta = Math.min(buffer.duration, o.hasta || Infinity);
    const desde = o.desde > 0 ? o.desde : con && !o.sinCuenta ? inicio(pista) : 0;
    const g = ctx.createGain(), gc = ctx.createGain(), src = ctx.createBufferSource(), c = clic(ctx, gc);
    let vivo = true, aviso = 0;
    m.usar(true, con);
    g.connect(m.musica); gc.connect(m.clic); gc.gain.value = con ? 1 : 0;
    src.buffer = buffer; src.connect(g);
    const t0 = ctx.currentTime + 0.12, tMusica = t0 + Math.max(0, -desde);
    if (desde > 0) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + 0.02); }
    src.start(tMusica, Math.max(0, desde), hasta - Math.max(0, desde));
    if (vale(pista)) c.poner({ t0, pos: desde, pista, hasta, alPulso: o.alPulso });
    if (o.alEmpezar) aviso = setTimeout(() => { if (vivo) o.alEmpezar(); }, (tMusica - ctx.currentTime) * 1000);
    const acabar = () => {
      if (!vivo) return;
      vivo = false; clearTimeout(aviso); c.parar();
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.06); gc.gain.setTargetAtTime(0, t, 0.01);
      try { src.stop(t + 0.35); } catch (e) {}
      setTimeout(() => { g.disconnect(); gc.disconnect(); src.buffer = null; }, 500);
      if (window.Movil) Movil.sonando(false);
      if (o.alFin) o.alFin();
    };
    src.onended = acabar;
    if (window.Movil) Movil.sonando(true, o.nombre || '');
    return { parar: acabar, conClic(si) { gc.gain.setTargetAtTime(si ? 1 : 0, ctx.currentTime, 0.01); }, get sonando() { return vivo; } };
  }

  // ---------- la biblioteca de canciones de Practica (IndexedDB 'musica-practica'), también desde otras apps ----------
  function abrirBase() {
    return new Promise((ok, mal) => {
      const r = indexedDB.open('musica-practica', 1);
      r.onupgradeneeded = () => ['tomas', 'canciones'].forEach(n => r.result.createObjectStore(n, { keyPath: 'id' }));   // igual que nucleo.js
      r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
    });
  }
  async function tx(modo, fn) {
    const db = await abrirBase();
    try {
      return await new Promise((ok, mal) => {
        const t = db.transaction('canciones', modo), r = fn(t.objectStore('canciones'));
        t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error);
      });
    } finally { db.close(); }
  }
  const canciones = {
    idDe: f => 'c' + (f.name + '|' + f.size + '|' + (f.lastModified || 0)).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7).toString(36).replace('-', 'n'),
    leer: id => tx('readonly', s => s.get(id)),
    // solo los datos ligeros, no el audio
    async lista() {
      const l = [];
      await tx('readonly', s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; const v = Object.assign({}, c.value); delete v.archivo; l.push(v); c.continue(); }; });
      return l.sort((a, b) => (b.usada || 0) - (a.usada || 0));
    },
    async anadir(f) {
      const id = canciones.idDe(f), ya = await canciones.leer(id);
      if (ya) return ya;
      const buf = await decodificar(f), r = { id, nombre: f.name.replace(/\.[a-z0-9]{2,5}$/i, ''), tipo: f.type, tam: f.size, archivo: f, fecha: Date.now(), usada: Date.now(), dur: buf.duration, bucles: [], rate: 1, semis: 0 };
      await tx('readwrite', s => s.put(r));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return r;
    },
    ponerPista: (id, pista) => tx('readwrite', s => { const q = s.get(id); q.onsuccess = () => { if (q.result) s.put(Object.assign(q.result, { pista })); }; })
  };
  async function decodificar(b) {
    const ab = await b.arrayBuffer(), ctx = M.ctx();
    return new Promise((ok, mal) => { const p = ctx.decodeAudioData(ab, ok, mal); if (p && p.then) p.then(ok, mal); });
  }

  // ---------- archivo con el clic ya dentro, para otro reproductor o para el técnico ----------
  async function wav(buf, p) {
    const sr = buf.sampleRate, a = ajustes(), T = 60 / p.bpm, pul = p.pulsos || 4, ini = inicio(p), antes = Math.round(-ini * sr);
    const n = antes + buf.length, mus = new Float32Array(n), cl = new Float32Array(n), nc = buf.numberOfChannels, [f, s] = golpes(sr);
    for (let c = 0; c < nc; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) mus[antes + i] += d[i] / nc; }
    for (let k = Math.ceil((ini - p.uno) / T - 0.02); ; k++) {
      const i0 = Math.round((p.uno + k * T - ini) * sr); if (i0 >= n) break;
      const g = ((k % pul) + pul) % pul ? s : f;
      for (let i = 0; i < g.length && i0 + i < n; i++) if (i0 + i >= 0) cl[i0 + i] = g[i] * a.clic;
    }
    return M.aWav(a.lado === 'd' ? [mus, cl] : [cl, mus], sr);
  }

  // ---------- pantallas ----------
  const CSS = `
.ps{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin:10px 0}.ps p{margin:0}.ps [hidden]{display:none!important}
.ps-nota{font-size:.9rem;opacity:.8}.ps-est{font-weight:600}.ps-est:empty{display:none}.ps-est.mal{color:#FF9A5C}
.ps-f{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
.ps-f label,.ps-r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;min-width:0;max-width:100%}
.ps-f input[type=number],.ps-f select{min-height:44px;padding:4px 8px;border-radius:10px;border:1px solid rgba(128,128,128,.6);background:none;color:inherit;font:inherit;width:auto}
.ps-f select{max-width:100%}.ps-lr{flex-wrap:wrap}.ps-f select option{color:#222;background:#fff}.ps-f input[type=number]{width:6.5em}
.ps-si{display:flex;gap:10px;align-items:center;font-weight:600;min-height:44px;cursor:pointer}.ps-si input{width:22px;height:22px;flex:none}
.ps-r{flex-wrap:wrap}.ps-r span{flex:1 1 11em}.ps-r input{flex:2 1 160px;min-height:40px;min-width:0}
.ps-lr{direction:ltr;display:inline-flex;gap:10px}.ps-lr b{padding:6px 18px;border-radius:10px;border:2px solid currentColor;opacity:.35}.ps-lr b.suena{opacity:1}`;
  function estilo() { if (!document.getElementById('pista-css')) { const s = el('style', '', CSS); s.id = 'pista-css'; document.head.appendChild(s); } }
  const boton = (clase, t, f) => { const b = el('button', clase || '', tr(t)); b.type = 'button'; b.onclick = f; return b; };
  function casilla(t, si, f) { const l = el('label', 'ps-si'), i = el('input'); i.type = 'checkbox'; i.checked = si; i.onchange = () => f(i.checked); l.append(i, el('span', '', tr(t))); l.i = i; return l; }
  // lo que se toca aquí no llega al formulario de la app
  const aislar = raiz => { ['input', 'change'].forEach(t => raiz.addEventListener(t, e => e.stopPropagation())); raiz.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } }); };

  function editor(caja, o) {
    estilo();
    const raiz = el('div', 'ps'); caja.textContent = ''; caja.append(raiz); aislar(raiz);
    let p = Object.assign({ clic: false }, o.pista), suena = null, turno = 0, vivo = true, ui = null;
    const guardar = () => { o.guardar(Object.assign({}, p)); pintar(); };
    const callar = () => { turno++; if (suena) suena.parar(); };
    const errar = e => { console.warn('pista:', e); ui.estado.textContent = tr('No se puede abrir ese archivo. Prueba con MP3, M4A, WAV, OGG o FLAC.'); ui.estado.className = 'ps-est mal'; };
    async function buscar(cerca) {
      callar(); const yo = ++turno;
      ui.estado.className = 'ps-est'; ui.estado.textContent = tr('Buscando el pulso…'); ui.cuerpo.hidden = true;
      try {
        const r = await Pulso.analizar(await o.buffer(), cerca ? { cerca } : null);
        if (!vivo || yo !== turno) return;
        if (r && r.claridad >= 1.3) Object.assign(p, { bpm: r.bpm, uno: r.uno, fijo: r.fijo });
        else Object.assign(p, { bpm: cerca || o.bpm || 100, uno: 0, fijo: null });
        guardar();
      } catch (e) { if (vivo && yo === turno) errar(e); }
    }
    async function oir(final) {
      if (suena) { callar(); return; }
      if (o.antes) o.antes();
      const ctx = M.ctx(), yo = ++turno;
      let b; try { b = await o.buffer(); } catch (e) { errar(e); return; }
      if (!vivo || yo !== turno) return;
      const op = final ? { desde: Math.max(0, b.duration - 12) } : { hasta: p.uno + 12 };
      suena = tocar(ctx, b, p, Object.assign(op, { nombre: o.nombre, alFin() { suena = null; if (laMesa) laMesa.usar(false); if (vivo) pintar(); } }));
      pintar();
    }
    // al mover el clic mientras suena, se vuelve a oír desde el principio con el cambio puesto
    const mover = s => {
      const T = 60 / p.bpm; let u = p.uno + s;
      while (u < 0) u += T * (p.pulsos || 4);
      p.uno = u; const sonaba = !!suena; callar(); guardar(); if (sonaba) oir();
    };
    const tempo = v => { if (v >= 20 && v <= 320) { p.bpm = v; callar(); guardar(); } else pintar(); };
    function pintar() {
      const hay = vale(p);
      ui.si.i.checked = !!p.clic; ui.cuerpo.hidden = !p.clic || !hay;
      if (!hay) { if (!p.clic) ui.estado.textContent = ''; return; }
      ui.bpm.value = +p.bpm.toFixed(2); ui.pulsos.value = p.pulsos || 4; ui.cuenta.value = p.cuenta || 0;
      ui.estado.hidden = !p.clic;
      ui.estado.className = 'ps-est' + (p.fijo ? '' : ' mal');
      ui.estado.textContent = tr(p.fijo ? 'El tempo es fijo: el clic cuadra de principio a fin.' : p.fijo === false ? 'El tempo de esta grabación cambia: el clic se irá separando.' : 'No hay un pulso claro. Escribe el tempo a mano.');
      ui.oir1.textContent = tr(suena ? 'Parar' : 'Oír el principio'); ui.oir2.hidden = !!suena;
    }
    listo.then(() => {
      if (!vivo) return;
      const num = (min, max, f) => { const i = el('input'); i.type = 'number'; i.min = min; i.max = max; i.step = 'any'; i.inputMode = 'decimal'; i.onchange = () => f(parseFloat(i.value)); return i; };
      const eleg = (l, f) => { const s = el('select'); l.forEach(v => { const x = el('option', '', v); x.value = v; x.setAttribute('translate', 'no'); s.append(x); }); s.onchange = () => f(+s.value); return s; };
      const con = (t, i) => { const l = el('label', '', tr(t)); l.append(i); return l; }, fila = (...x) => { const d = el('div', 'ps-f'); d.append(...x); return d; };
      const b = (t, f) => boton(o.clase, t, f), paso = (t, f) => { const x = b('', f); x.textContent = t; x.setAttribute('translate', 'no'); return x; };
      ui = { estado: el('p', 'ps-est'), cuerpo: el('div', 'ps') };
      ui.estado.setAttribute('role', 'status');
      ui.si = casilla('Poner clic a esta canción', !!p.clic, si => {
        callar(); p.clic = si;
        if (si && p.pulsos == null) { p.pulsos = o.pulsos || 4; p.cuenta = 1; }
        if (si && !vale(p)) buscar(o.bpm); else guardar();
      });
      ui.bpm = num(20, 320, tempo);
      ui.pulsos = eleg([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], v => { p.pulsos = v; callar(); guardar(); });
      ui.cuenta = eleg([0, 1, 2, 4], v => { p.cuenta = v; callar(); guardar(); });
      ui.oir1 = b('Oír el principio', () => oir()); ui.oir2 = b('Oír el final', () => oir(true));
      const bajar = b('Descargar con el clic en un lado', async () => {
        bajar.disabled = true;
        try { M.descargar(await wav(await o.buffer(), p), ((o.nombre || 'base') + ' - ' + Math.round(p.bpm) + ' BPM').replace(/[\\/:*?"<>|]+/g, '_') + '.wav'); } catch (e) { errar(e); }
        bajar.disabled = false;
      });
      ui.cuerpo.append(
        fila(con('Tempo (BPM)', ui.bpm), b('Es la mitad', () => tempo(p.bpm / 2)), b('Es el doble', () => tempo(p.bpm * 2)), b('Volver a calcular', () => buscar(p.bpm))),
        fila(con('Pulsos por compás', ui.pulsos), con('Compases de cuenta', ui.cuenta)),
        fila(el('span', '', tr('Dónde cae el 1')), paso('◀ 1', () => mover(-60 / p.bpm)), paso('1 ▶', () => mover(60 / p.bpm)), paso('−10 ms', () => mover(-0.01)), paso('+10 ms', () => mover(0.01))),
        fila(ui.oir1, ui.oir2, bajar),
        el('p', 'ps-nota', tr('Escucha también el final: si el clic sigue en su sitio, el tempo está bien.')));
      raiz.append(ui.si, ui.estado, ui.cuerpo);
      pintar();
      if (p.clic && !vale(p)) buscar(o.bpm);
    });
    return { parar() { callar(); vivo = false; }, callar };
  }

  function oidos(caja, o) {
    estilo();
    const raiz = el('div', 'ps'); caja.textContent = ''; caja.append(raiz); aislar(raiz);
    listo.then(() => {
      const a = ajustes(), sel = el('select'), l = el('label', '', tr('Oído del clic')), f = el('div', 'ps-f');
      [['i', 'Izquierdo'], ['d', 'Derecho'], ['dos', 'Los dos, sin separar']].forEach(([v, t]) => { const x = el('option', '', tr(t)); x.value = v; sel.append(x); });
      sel.value = a.lado; sel.onchange = () => { ajustar('lado', sel.value); propia.hidden = todo.hidden = a.lado === 'dos'; };
      l.append(sel); f.append(l);
      const rango = (t, k) => { const x = el('label', 'ps-r'), i = el('input'); i.type = 'range'; i.min = 0; i.max = 1; i.step = 0.05; i.value = a[k]; i.oninput = () => ajustar(k, +i.value); x.append(el('span', '', tr(t)), i); return x; };
      const propia = rango('Música en el oído del clic', 'propia');
      const todo = casilla('Separar en todo el concierto: también las bases sin clic y el clic de las canciones sin base', a.todo, si => ajustar('todo', si));
      if (!o.concierto) todo.style.display = 'none';
      propia.hidden = todo.hidden = a.lado === 'dos';
      // prueba: cuatro clics y un acorde, cada uno por su lado
      const lr = el('span', 'ps-lr'), qi = el('b', '', tr('Izquierdo')), qd = el('b', '', tr('Derecho')), que = el('p', 'ps-est'); lr.append(qi, qd); lr.hidden = true; que.setAttribute('role', 'status');
      let ocupado = false;
      const prueba = boton(o.clase, 'Probar los oídos', () => {
        if (ocupado) return;
        ocupado = true; lr.hidden = false;
        if (o.antes) o.antes();
        const ctx = M.ctx(), m = mesa(ctx), t0 = ctx.currentTime + 0.15, c = clic(ctx, m.clic), t1 = t0 + 2.2;
        const luz = (t, i, d) => { que.textContent = tr(t); qi.classList.toggle('suena', i); qd.classList.toggle('suena', d); };
        m.usar(true, true);
        c.poner({ t0, pos: 0, hasta: 1.9, pista: { bpm: 120, uno: 0, pulsos: 4 } });
        luz('Clic', a.lado !== 'd', a.lado !== 'i');
        [57, 60, 64].forEach(n => { const os = ctx.createOscillator(), g = ctx.createGain(); os.type = 'triangle'; os.frequency.value = M.notas.frec(n); g.gain.setValueAtTime(0, t1); g.gain.linearRampToValueAtTime(0.22, t1 + 0.03); g.gain.setValueAtTime(0.22, t1 + 1.6); g.gain.linearRampToValueAtTime(0, t1 + 2); os.connect(g); g.connect(m.musica); os.start(t1); os.stop(t1 + 2.1); });
        setTimeout(() => luz('Música', a.lado !== 'i' || a.propia > 0, a.lado !== 'd' || a.propia > 0), (t1 - ctx.currentTime) * 1000);
        setTimeout(() => { c.parar(); m.usar(false); luz('', false, false); ocupado = false; }, (t1 - ctx.currentTime) * 1000 + 2300);
      });
      const fp = el('div', 'ps-f'); fp.append(prueba, lr);
      raiz.append(el('p', 'ps-nota', tr('La música sale por un lado, para la sala, y el clic por el otro, para ti. Sin un cable en Y que separe los dos lados, la sala oirá el clic.')),
        f, rango('Volumen de la música', 'musica'), rango('Volumen del clic', 'clic'), propia, todo, fp, que,
        el('p', 'ps-nota', tr('Si lo oyes todo en los dos oídos, quita «Audio mono» en los ajustes de accesibilidad de tu aparato.')));
    });
  }

  window.Pista = { listo, ajustes, mesa, destinoClic, clic, tocar, canciones, decodificar, editor, oidos, vale, wav };
})();
