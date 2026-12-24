/*
 * copia.js — «Copia de seguridad» (nivel 1: todas las apps). Lo carga sello.js al abrir #copia o al llegar
 * un enlace #copia=… (el del código QR). Usa panel.js y, para el QR, enlaces.js. Textos en copia-i18n/.
 *
 * Guarda en un solo archivo lo que las apps tienen en este aparato y lo recupera aquí o en otro. Todo pasa en el
 * navegador: no se envía nada. En iPhone cada app instalada guarda aparte; el archivo sirve para juntarlas.
 *
 * Qué entra: las claves de localStorage de CLAVES (nada más: en este dominio hay otras webs, la sesión de
 * Google y el número anónimo de las métricas) y las bases de datos de BASES. Fuera: lo que depende del aparato
 * (retrasos del altavoz y del micrófono, app instalada, pedal MIDI).
 *
 * Archivo .copia: 'MUSICOPIA1' + largo del JSON (uint32, little endian) + JSON + trozos binarios seguidos.
 *   JSON = {v: 1, fecha, ls: {clave: texto}, db: {base: {almacen: [registros]}}}; dentro de los registros, un audio es
 *   {$b: [inicio, largo, 'Blob' | 'File' | 'ArrayBuffer' | 'Float32Array'…, tipo, nombre, fecha]}
 *
 * Al recuperar no se borra nada: lo que falta se añade; de lo repetido (mismo id) se queda lo más reciente; los
 * ajustes sueltos pasan a ser los de la copia. Recuperar dos veces la misma copia no duplica nada.
 * Las canciones de Practica sin su audio dejan bucles y tempo en 'musica-practica:sin-audio'; Practica los usa
 * al volver a abrir el mismo archivo.
 *
 * window.Copia = { abrir(), reunir(op) -> {datos, trozos}, archivo(op) -> Blob, leer(blob) -> copia, recuperar(copia) }
 */
(function () {
  'use strict';
  if (window.Copia) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/copia.js')).replace(/[^/]*$/, '');
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const MARCA = 'MUSICOPIA1', SIN_AUDIO = 'musica-practica:sin-audio', MAX_QR = 1200;

  const METRO = ['metronomo-flamenco', 'metronomo-latino', 'metronomo-autor', 'metronomo-estilos'];
  const CLAVES = /^(?:(?:metronomo-(?:flamenco|latino|autor|estilos)|musica-(?:afina|practica|directo|aprende))[:.].+|metronomo-voz:metronomo-[a-z-]+|musica-comun:(?:perfil|rutinas|diario|grabacion|alumnos|audiciones))$/;
  const FUERA = /:(?:instalada|midi|retraso[A-Za-z]*)$/;
  const BASES = Object.assign(
    { 'musica-practica': ['canciones', 'tomas'], 'musica-directo': ['canciones'], 'musica-partituras': ['hojas'], 'musica-grabaciones': ['meta', 'audio'] },
    ...METRO.map(b => ({ [b]: ['jaleos'] })));
  // cómo crear cada base si en este aparato aún no existe (igual que nucleo.js, partituras.js, grabacion.js y grabador.js)
  const crear = (base, d) => {
    if (METRO.includes(base)) d.createObjectStore('jaleos', { keyPath: 'id', autoIncrement: true });
    else if (base === 'musica-partituras') d.createObjectStore('hojas', { keyPath: 'id' });
    else (base === 'musica-grabaciones' ? ['meta', 'audio'] : ['tomas', 'canciones']).forEach(n => d.createObjectStore(n, { keyPath: 'id' }));
  };

  // ---------- almacenamiento ----------
  const json = (t, d) => { try { const x = JSON.parse(t); return x == null ? d : x; } catch (e) { return d; } };
  function abrirBase(base, creando) {
    return new Promise((ok, mal) => {
      const r = indexedDB.open(base, 1);
      let nueva = false;
      r.onupgradeneeded = () => { if (creando) crear(base, r.result); else { nueva = true; r.transaction.abort(); } };
      r.onsuccess = () => ok(r.result);
      r.onerror = ev => { ev.preventDefault(); if (nueva) ok(null); else mal(r.error); };
    });
  }
  function tx(db, alm, modo, fn) {
    return new Promise((ok, mal) => {
      const t = db.transaction(alm, modo), r = fn(t.objectStore(alm));
      t.oncomplete = () => ok(r && r.result);
      t.onerror = t.onabort = () => mal(t.error || new Error('indexedDB'));
    });
  }
  async function leerBase(base, fn) {   // null si no existe
    let db = null;
    try { db = await abrirBase(base); } catch (e) { return null; }
    if (!db) return null;
    try { return await fn(db); } finally { db.close(); }
  }
  const todos = (base, alm) => leerBase(base, db => (db.objectStoreNames.contains(alm) ? tx(db, alm, 'readonly', s => s.getAll()) : [])).then(l => l || []);

  // ---------- reunir ----------
  // op: {canciones: con el audio de las canciones de Practica, grabaciones: Mis grabaciones y tomas, sonidos: los grabados
  //      en los metrónomos, partituras: las hojas de las canciones}
  async function reunir(op) {
    const datos = { v: 1, fecha: Date.now(), ls: {}, db: {} }, trozos = [];
    let pos = 0;
    function empacar(x) {
      if (!x || typeof x !== 'object') return x;
      const vista = ArrayBuffer.isView(x);
      if (x instanceof Blob || x instanceof ArrayBuffer || vista) {
        const n = x instanceof Blob ? x.size : x.byteLength;
        const clase = x instanceof File ? 'File' : x instanceof Blob ? 'Blob' : vista ? x.constructor.name : 'ArrayBuffer';
        trozos.push(x instanceof Blob ? x : new Blob([x]));   // a Blob ya: no se queda en memoria
        const r = { $b: [pos, n, clase, x.type || '', x.name || '', x.lastModified || 0] };
        pos += n;
        return r;
      }
      if (Array.isArray(x)) return x.map(empacar);
      const r = {};
      for (const k in x) r[k] = empacar(x[k]);
      return r;
    }
    const pon = (base, alm, l) => { if (l.length) (datos.db[base] = datos.db[base] || {})[alm] = l.map(empacar); };

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (CLAVES.test(k) && !FUERA.test(k) && k !== SIN_AUDIO) datos.ls[k] = localStorage.getItem(k);
    }
    pon('musica-directo', 'canciones', await todos('musica-directo', 'canciones'));
    if (op.partituras) pon('musica-partituras', 'hojas', await todos('musica-partituras', 'hojas'));
    if (op.sonidos) for (const b of METRO) pon(b, 'jaleos', await todos(b, 'jaleos'));
    const canciones = await todos('musica-practica', 'canciones'), sin = json(localStorage.getItem(SIN_AUDIO), {});
    if (op.canciones) pon('musica-practica', 'canciones', canciones);
    else canciones.forEach(c => { sin[c.id] = Object.assign({}, c, { archivo: undefined }); });
    if (Object.keys(sin).length) datos.ls[SIN_AUDIO] = JSON.stringify(sin);
    if (op.grabaciones) {
      pon('musica-practica', 'tomas', await todos('musica-practica', 'tomas'));
      await leerBase('musica-grabaciones', async db => {
        const meta = await tx(db, 'meta', 'readonly', s => s.getAll()), audio = [];
        for (const m of meta) {   // de una en una: cada minuto ocupa unos 6 MB
          const a = await tx(db, 'audio', 'readonly', s => s.get(m.id));
          if (a) audio.push(empacar(a));
        }
        if (meta.length) datos.db['musica-grabaciones'] = { meta, audio };
      });
    }
    return { datos, trozos };
  }
  async function archivo(op) {
    const { datos, trozos } = await reunir(op);
    const j = new Blob([JSON.stringify(datos)]), n = new DataView(new ArrayBuffer(4));
    n.setUint32(0, j.size, true);
    return new Blob([MARCA, n.buffer, j, ...trozos], { type: 'application/octet-stream' });
  }

  // ---------- leer ----------
  const vale = d => !!(d && d.v === 1 && d.ls && typeof d.ls === 'object' && d.db && typeof d.db === 'object');
  async function leer(f) {
    const cab = MARCA.length + 4, ini = await f.slice(0, cab).arrayBuffer();
    if (ini.byteLength < cab || new TextDecoder().decode(ini.slice(0, MARCA.length)) !== MARCA) throw new Error('formato');
    const n = new DataView(ini).getUint32(MARCA.length, true);
    if (cab + n > f.size) throw new Error('formato');
    const datos = JSON.parse(await f.slice(cab, cab + n).text());
    if (!vale(datos)) throw new Error('formato');
    let fin = 0;
    JSON.stringify(datos.db, (k, v) => { if (k === '$b' && Array.isArray(v)) fin = Math.max(fin, v[0] + v[1]); return v; });
    if (cab + n + fin > f.size) throw new Error('incompleto');
    return { datos, f, base: cab + n };
  }
  const VISTAS = [Float32Array, Float64Array, Int16Array, Int32Array, Uint8Array, Int8Array, Uint16Array, Uint32Array, Uint8ClampedArray];
  async function desempacar(x, c) {
    if (!x || typeof x !== 'object') return x;
    if (Array.isArray(x.$b)) {
      const [pos, n, clase, tipo, nombre, fecha] = x.$b;
      const b = await c.f.slice(c.base + pos, c.base + pos + n).arrayBuffer();
      if (clase === 'File') return new File([b], nombre, { type: tipo, lastModified: fecha });
      if (clase === 'Blob') return new Blob([b], { type: tipo });
      const Vista = VISTAS.find(V => V.name === clase);   // solo las de la lista: el nombre viene del archivo
      return Vista ? new Vista(b) : b;
    }
    if (Array.isArray(x)) { const r = []; for (const v of x) r.push(await desempacar(v, c)); return r; }
    const r = {};
    for (const k of Object.keys(x)) r[k] = await desempacar(x[k], c);
    return r;
  }

  // ---------- juntar con lo que ya hay ----------
  const objeto = x => !!x && typeof x === 'object' && !Array.isArray(x);
  // miaCambiada: en Directo, cuándo se tocó lo que es solo de este músico (sus notas, su cejilla…)
  const cuando = x => (x && (x.miaCambiada > (x.cambiada || 0) ? x.miaCambiada : x.cambiada || x.usada || x.cuando || x.fecha)) || 0;
  const gana = (mio, suyo) => typeof cuando(suyo) !== 'number' || typeof cuando(mio) !== 'number' || cuando(suyo) >= cuando(mio);
  function porId(mio, suyo) {
    const r = mio.slice();
    suyo.forEach(x => {
      if (!x || x.id == null) return;
      const i = r.findIndex(y => y && y.id === x.id);
      if (i < 0) r.push(x); else if (gana(r[i], x)) r[i] = x;
    });
    return r;
  }
  function secuencias(mio, suyo) {   // por nombre: si hay otra distinta con el mismo, «nombre (2)»
    const r = Object.assign({}, mio);
    for (const k in suyo) {
      let n = k, i = 2;
      const t = JSON.stringify(suyo[k]);
      while (r[n] && JSON.stringify(r[n]) !== t) n = k + ' (' + i++ + ')';
      r[n] = suyo[k];
    }
    return r;
  }
  function diario(mio, suyo) {   // el mayor de los dos: así repetir la copia no suma dos veces
    const d = Object.assign({}, mio.d), t = Object.assign({}, mio.t);
    for (const f in suyo.d || {}) {
      const dia = d[f] = Object.assign({}, d[f]);
      for (const a in suyo.d[f]) {
        const x = dia[a] || { s: 0 }, y = suyo.d[f][a], q = Object.assign({}, x.q);
        for (const k in y.q || {}) q[k] = Math.max(q[k] || 0, y.q[k]);
        dia[a] = { s: Math.max(x.s || 0, y.s || 0), q };
      }
    }
    for (const k in suyo.t || {}) if (!t[k] || suyo.t[k].bpm > t[k].bpm) t[k] = suyo.t[k];
    return { v: 1, meta: suyo.meta || mio.meta, d, t };
  }
  // El texto que queda en localStorage
  function juntar(k, suyoT) {
    const mioT = localStorage.getItem(k), suyo = json(suyoT), mio = json(mioT);
    if (suyo === undefined) return suyoT;          // texto suelto (el idioma)
    if (k === 'musica-comun:grabacion' && objeto(suyo)) {   // el retraso del micrófono es de cada aparato
      const s = Object.assign({}, suyo); delete s.retraso; delete s.desfaseMs;
      return JSON.stringify(Object.assign({}, objeto(mio) ? mio : {}, s));
    }
    if (/:v1$/.test(k) && objeto(suyo)) {          // y el de la luz también
      const s = Object.assign({}, suyo), m = objeto(mio) ? mio : {};
      s.retrasoLuz = +m.retrasoLuz || 0; s.retrasoLuzA0 = true;
      // volúmenes: van dentro del HTML del visor, y la copia puede venir de un enlace ajeno
      [s].concat(objeto(s.porPalo) ? Object.values(s.porPalo) : []).filter(objeto).forEach(p => {
        if ('humano' in p) p.humano = +p.humano || 0;
        if (objeto(p.sonidos)) for (const i in p.sonidos) { const v = p.sonidos[i]; if (Array.isArray(v)) p.sonidos[i] = [!!v[0], +v[1] || 0]; else delete p.sonidos[i]; }
      });
      return JSON.stringify(s);
    }
    if (mio == null) return suyoT;
    if (Array.isArray(suyo) && Array.isArray(mio) && suyo.concat(mio).every(x => objeto(x) && x.id != null)) return JSON.stringify(porId(mio, suyo));
    if (!objeto(suyo) || !objeto(mio)) return suyoT;
    if (/\.secuencias$/.test(k)) return JSON.stringify(secuencias(mio, suyo));
    if (k === 'musica-comun:diario') return JSON.stringify(diario(mio, suyo));
    if (k === 'musica-aprende:progreso-lecciones') {
      const r = Object.assign({}, suyo);
      for (const id in mio) if (!r[id] || (mio[id].aciertos || 0) >= (r[id].aciertos || 0)) r[id] = mio[id];
      return JSON.stringify(r);
    }
    return JSON.stringify(Object.assign({}, mio, suyo));
  }

  async function recuperar(c) {
    const d = c.datos, ids = {};
    for (const base of Object.keys(d.db)) {
      if (!Object.prototype.hasOwnProperty.call(BASES, base)) continue;
      const db = await abrirBase(base, true);
      try {
        for (const alm of BASES[base]) {
          const l = d.db[base][alm];
          if (!Array.isArray(l) || !db.objectStoreNames.contains(alm)) continue;
          if (alm === 'jaleos') {
            // id numérico propio de cada aparato: se reconocen por fecha e instrumento, y se apunta el nuevo
            const hay = await tx(db, alm, 'readonly', s => s.getAll());
            for (const x of l) {
              const ya = hay.find(y => y.fecha === x.fecha && y.instrumento === x.instrumento && y.texto === x.texto);
              if (ya) { (ids[base] = ids[base] || {})[x.id] = ya.id; continue; }
              const n = await desempacar(x, c); delete n.id;
              (ids[base] = ids[base] || {})[x.id] = await tx(db, alm, 'readwrite', s => s.add(n));
            }
            continue;
          }
          for (const x of l) {
            if (!x || x.id == null || /[<>"'&]/.test(String(x.id))) continue;      // ningún id nuestro lleva esos signos
            const mio = await tx(db, alm, 'readonly', s => s.get(x.id));
            if (mio && (alm === 'audio' || !gana(mio, x))) continue;
            await tx(db, alm, 'readwrite', (n => s => s.put(n))(await desempacar(x, c)));
          }
        }
      } finally { db.close(); }
    }
    for (const k of Object.keys(d.ls)) {
      if (!CLAVES.test(k) || FUERA.test(k) || typeof d.ls[k] !== 'string') continue;
      let v = d.ls[k];
      const m = k.match(/^(.+):eleccion$/), e = m && json(v);
      if (objeto(e)) {      // sonido elegido por instrumento: 'l:<id>' con el id que tiene ahora aquí
        const nuevo = {};
        for (const i in e) {
          const id = /^l:/.test(e[i]) ? (ids[m[1]] || {})[e[i].slice(2)] : null;
          if (!/^l:/.test(e[i])) nuevo[i] = e[i]; else if (id != null) nuevo[i] = 'l:' + id;
        }
        v = JSON.stringify(nuevo);
      }
      localStorage.setItem(k, juntar(k, v));
    }
    try { new BroadcastChannel('musica-grabaciones').postMessage(1); } catch (e) {}
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  // ---------- qué hay (aquí o en una copia) ----------
  const cuentaLS = ls => Object.keys(ls).reduce((n, k) => {
    if (!/(:marcajes-propios|\.secuencias)$/.test(k)) return n;
    const x = json(ls[k], []);
    return n + (Array.isArray(x) ? x.length : Object.keys(x).length);
  }, 0);
  function resumen(d) {
    const n = (b, a) => ((d.db[b] || {})[a] || []).length;
    return {
      canciones: n('musica-practica', 'canciones') || Object.keys(json(d.ls[SIN_AUDIO], {})).length,
      directo: n('musica-directo', 'canciones'),
      partituras: n('musica-partituras', 'hojas'),
      grabaciones: n('musica-practica', 'tomas') + n('musica-grabaciones', 'meta'),
      sonidos: METRO.reduce((s, b) => s + n(b, 'jaleos'), 0) + cuentaLS(d.ls),
      ajustes: Object.keys(d.ls).length
    };
  }
  async function tamanos() {
    const c = await todos('musica-practica', 'canciones'), t = await todos('musica-practica', 'tomas'), g = await todos('musica-grabaciones', 'meta'), h = await todos('musica-partituras', 'hojas');
    const peso = b => (b && b.size) || 0;
    return {
      partituras: [h.length, h.reduce((s, x) => s + (x.paginas || []).reduce((n, p) => n + peso(p.b), 0), 0)],
      canciones: [c.length, c.reduce((s, x) => s + peso(x.archivo), 0)],
      grabaciones: [t.length + g.length, t.reduce((s, x) => s + peso(x.mic) + peso(x.cancion), 0) + g.reduce((s, x) => s + (x.seg || 0) * (x.sr || 0) * 2, 0)]
    };
  }

  // ---------- panel ----------
  const CSS = `
.co-op{display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer}
.co-op input{width:22px;height:22px;flex:none;accent-color:var(--pk-acento)}
.co-op small,.co-lista small{opacity:.75;white-space:nowrap}
.co-lista{list-style:none;margin:10px 0;padding:0}
.co-lista li{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.co-lista b{font-variant-numeric:tabular-nums}
.co-estado{min-height:1.5em;font-weight:600}
.pk .pk-acciones .pk-b{padding-block:9px}`;
  const P = () => window.PanelKit;
  const nf = o => { try { return new Intl.NumberFormat(LANG, o); } catch (e) { return new Intl.NumberFormat('es', o); } };
  const megas = b => nf({ style: 'unit', unit: 'megabyte', maximumFractionDigits: b < 1e7 ? 1 : 0 }).format(Math.max(b, 1e5) / 1e6);
  const fecha = t => { const f = new Date(t), o = { dateStyle: 'long', timeStyle: 'short' }; try { return f.toLocaleString(LANG, o); } catch (e) { return f.toLocaleString('es', o); } };
  const NOMBRES = {
    canciones: 'Canciones de Practica', directo: 'Repertorio de Directo', partituras: 'Partituras y fotos', grabaciones: 'Grabaciones y tomas',
    sonidos: 'Sonidos, marcajes y secuencias propios', ajustes: 'Ajustes, rutinas, lecciones y diario'
  };
  const iPhone = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function pintarCopia(caja, c) {   // una copia abierta: qué trae y «Recuperar»
    const el = P().el, r = resumen(c.datos), ul = el('ul', 'co-lista'), est = el('p', 'co-estado');
    est.setAttribute('role', 'status');
    caja.textContent = '';
    caja.append(el('h3', '', tr('Copia del {fecha}').replace('{fecha}', fecha(c.datos.fecha))));
    Object.keys(NOMBRES).forEach(k => {
      if (!r[k]) return;
      const li = el('li'); li.append(el('span', '', tr(NOMBRES[k])), el('b', '', k === 'ajustes' ? '✓' : String(r[k]))); ul.append(li);
    });
    const ac = el('div', 'pk-acciones'), b = P().boton(tr('Recuperar esta copia'), 'pk-fuerte', async () => {
      b.disabled = true; est.textContent = tr('Un momento…');
      try { await recuperar(c); est.textContent = '✓ ' + tr('Listo, ya está todo en este aparato.'); }
      catch (e) { console.warn(e); b.disabled = false; est.textContent = tr('No queda sitio en este aparato para guardarlo todo.'); return; }
      // las apps leen lo guardado al arrancar
      setTimeout(() => { P().cerrar(); location.reload(); }, 1600);
    });
    ac.append(b);
    caja.append(ul, el('p', 'pk-nota', tr('Se añade lo que falte y se ponen los ajustes de la copia. No se borra nada tuyo.')), ac, est);
  }

  function pintar(caja) {
    const el = P().el, est = el('p', 'co-estado'), est2 = el('p', 'co-estado');
    est.setAttribute('role', 'status'); est2.setAttribute('role', 'status');
    caja.textContent = '';
    const intro = el('p', '', tr('Guarda en un archivo lo tuyo de todas las apps, para no perderlo o pasarlo a otro aparato. No se envía a nadie.'));
    if (iPhone) intro.append(' ' + tr('En iPhone, cada app instalada guarda sus datos aparte.'));
    caja.append(intro);

    const op = {}, hueco = el('div');
    const marca = (k, n, peso) => {
      const l = el('label', 'co-op'), i = el('input'); i.type = 'checkbox'; i.checked = true; op[k] = i;
      l.append(i, el('span', '', tr(NOMBRES[k]) + ' (' + nf().format(n) + ')'), el('small', '', megas(peso)));
      hueco.append(l);
    };
    tamanos().then(t => {
      if (t.canciones[0]) {
        marca('canciones', ...t.canciones);
        const n = el('p', 'pk-nota', tr('Sin el audio, se guardan los bucles y el tempo de cada canción.')); n.hidden = true;
        op.canciones.onchange = () => { n.hidden = op.canciones.checked; };
        hueco.append(n);
      }
      if (t.grabaciones[0]) marca('grabaciones', ...t.grabaciones);
      if (t.partituras[0]) marca('partituras', ...t.partituras);
    });
    const guardar = P().boton('💾 ' + tr('Guardar todo en un archivo'), 'pk-fuerte', async () => {
      guardar.disabled = true; est.textContent = tr('Un momento…');
      try {
        const b = await archivo({ canciones: !op.canciones || op.canciones.checked, grabaciones: !op.grabaciones || op.grabaciones.checked, partituras: !op.partituras || op.partituras.checked, sonidos: true });
        const f = new Date(), nombre = 'copia-apps-' + [f.getFullYear(), f.getMonth() + 1, f.getDate()].map(x => String(x).padStart(2, '0')).join('-') + '.copia';
        if (await entregar(b, nombre)) est.textContent = '✓ ' + tr('Copia guardada. Déjala en un sitio seguro.'); else est.textContent = '';
      } catch (e) { console.warn(e); est.textContent = tr('No queda sitio en este aparato para guardarlo todo.'); }
      guardar.disabled = false;
    });
    const qr = P().boton('▦ ' + tr('Pasar a otro móvil con un código QR'), '', async () => {
      est.textContent = '';
      const u = await enlace();
      if (!u) { est.textContent = tr('No cabe en un código QR: usa el archivo.'); return; }
      Enlaces.mostrarQR(u, tr('Copia de seguridad'));
    });
    const a1 = el('div', 'pk-acciones'); a1.append(guardar, qr);
    caja.append(hueco, a1, est);

    const inp = el('input'); inp.type = 'file'; inp.hidden = true;   // sin accept: Android e iPhone no conocen .copia
    inp.onchange = async () => {
      const f = inp.files[0]; inp.value = '';
      if (!f) return;
      try { pintarCopia(caja, await leer(f)); }
      catch (e) { est2.textContent = tr('Este archivo no es una copia de estas apps o está incompleto.'); }
    };
    const a2 = el('div', 'pk-acciones');
    a2.style.marginTop = '26px';
    a2.append(P().boton('📂 ' + tr('Recuperar de un archivo'), '', () => inp.click()));
    caja.append(a2, el('p', 'pk-nota', tr('Se añade lo que falte y se ponen los ajustes de la copia. No se borra nada tuyo.')), est2, inp);
  }

  // En iPhone, la hoja de compartir (Guardar en Archivos, AirDrop); en lo demás, descarga
  async function entregar(b, nombre) {
    if (iPhone && navigator.canShare) {
      const f = new File([b], nombre, { type: b.type });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
    return true;
  }
  // Enlace para el QR: solo textos y ajustes, y solo si cabe entero en el código (nunca pasa por el servidor)
  async function enlace() {
    if (!window.Enlaces) { await P().textos('enlaces-i18n'); await P().cargar('enlaces.js'); }   // Afina no lo carga
    if (!window.Enlaces) return null;
    const { datos } = await reunir({});
    const u = location.origin + location.pathname + '#copia=' + await Enlaces.empaquetar(datos);
    return u.length <= MAX_QR ? u : null;
  }

  function cargar(src) {
    return new Promise(ok => { const s = document.createElement('script'); s.charset = 'utf-8'; s.src = DIR + src; s.onload = s.onerror = ok; document.head.appendChild(s); });
  }
  async function abrir() {
    const t = (location.hash.match(/^#copia=(.+)/) || [])[1];
    if (!window.PanelKit) await cargar('panel.js');
    if (!window.PanelKit) return;
    await P().textos('copia-i18n');
    if (!document.getElementById('copia-css')) { const s = P().el('style', '', CSS); s.id = 'copia-css'; document.head.appendChild(s); }
    let c = null, roto = false;
    if (t) {
      history.replaceState(history.state, '', location.pathname + location.search + '#copia');
      try {
        if (!window.Enlaces) await P().cargar('enlaces.js');
        const datos = await Enlaces.desempaquetar(decodeURIComponent(t));
        if (!vale(datos)) throw new Error('formato');
        c = { datos, f: new Blob([]), base: 0 };
      } catch (e) { roto = true; }
    }
    P().abrir({
      hash: '#copia', titulo: tr('Copia de seguridad'),
      pintar(caja) {
        if (c) return pintarCopia(caja, c);
        pintar(caja);
        if (roto) caja.append(P().el('p', 'co-estado', tr('Este archivo no es una copia de estas apps o está incompleto.')));
      }
    });
  }
  window.Copia = { abrir, reunir, archivo, leer, recuperar };
  addEventListener('hashchange', () => { if (/^#copia(=|$)/.test(location.hash)) abrir(); });
  if (/^#copia(=|$)/.test(location.hash)) abrir();
})();
