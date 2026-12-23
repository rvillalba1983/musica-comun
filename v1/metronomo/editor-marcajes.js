/*
 * editor-marcajes.js — Crea y edita marcajes propios sobre la rejilla del compás.
 * Toca cada casilla para poner un golpe (suave → normal → fuerte → nada) y los números para marcar acentos.
 * Guarda en la web (Supabase, cualquiera con sesión; cada uno cambia lo suyo) o en este navegador. Usa MarcajesPropios, MarcajesNube,
 * FlamencoMotor (borrador '__editor' para escucharlo mientras se edita) y FlamencoApp.
 */
(function () {
  'use strict';
  const M = window.FlamencoMarcajes, P = window.MarcajesPropios, Motor = window.FlamencoMotor;
  const N = window.MarcajesNube && window.MarcajesNube.disponible ? window.MarcajesNube : null;
  const raiz = document.getElementById('editorMarcajes');
  if (!M || !P || !Motor || !raiz) return;

  const App = window.MusicaApp || {};
  const T = Object.assign({ Palo: 'Palo', palo: 'palo', cante: 'cante', voces: 'jaleos' }, App.palabras);
  // Instrumentos del catálogo de sonidos.js (sin las voces)
  const INST = window.FlamencoSonidos.CATALOGO.filter(c => c.id !== 'jaleo').map(c => [c.id, c.nombre]);
  // Filas de la rejilla (MusicaApp.editorFilas):
  //   'todas'   todos los instrumentos (pocos, como en el flamenco)
  //   'usadas'  los que usa el palo o estilo, y los que tengan golpes
  //   [ids]     solo las filas con golpes (o estas si no hay ninguna) y «+ Instrumento» para añadir
  const FILAS = App.editorFilas || 'todas';
  const usadosEn = palo => {
    const u = new Set();
    (M[palo] || []).forEach(m => Object.keys(m.pistas || {}).forEach(k => { if (m.pistas[k].some(v => v > 0)) u.add(k); }));
    return u;
  };
  const CICLO = [0, 0.4, 0.7, 1];
  const nivelDe = v => v >= 0.95 ? 'X' : v >= 0.55 ? 'x' : v > 0 ? 'o' : '';
  const info = p => (M.info && M.info[p]) || { nombre: p };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let yo = null;      // {id, nombre, admin} si hay sesión
  let st = null;          // estado del marcaje en edición
  let escuchando = false;

  function vacio(palo, base) {
    const ref = base || M[palo].find(m => !m.propio) || M[palo][0];
    const n = ref.pulsosPorCompas, s = ref.subdivision, largo = n * s;
    const pistas = {};
    INST.forEach(([k]) => { pistas[k] = base && base.pistas[k] ? base.pistas[k].slice() : new Array(largo).fill(0); });
    return {
      id: null, palo, nombre: '', uso: base ? base.uso : 'estudio', descripcion: '',
      pulsosPorCompas: n, subdivision: s, etiquetas: ref.etiquetas ? ref.etiquetas.slice() : null,
      acentos: (ref.acentos || []).slice(), pistas, jaleos: !!(base && base.jaleos),
    };
  }
  function desde(m, palo) {
    const e = vacio(m.palo || palo, m);
    return Object.assign(e, { id: m.propio ? m.id : null, nombre: m.propio ? m.nombre : '', descripcion: m.propio ? m.descripcion : '' });
  }
  function construir() {
    const pistas = {};
    INST.forEach(([k]) => { if (st.pistas[k].some(v => v > 0)) pistas[k] = st.pistas[k].slice(); });
    const d = {
      id: st.id || '__editor', palo: st.palo, nombre: st.nombre.trim() || 'Mi marcaje', uso: st.uso, nivel: 1,
      descripcion: st.descripcion.trim(), pulsosPorCompas: st.pulsosPorCompas, subdivision: st.subdivision,
      acentos: st.acentos.slice(), pistas,
    };
    if (st.etiquetas) d.etiquetas = st.etiquetas.slice();
    if (st.jaleos) d.jaleos = { pasos: [0], probabilidad: 0.12 };
    return d;
  }
  function actualizarBorrador() {
    if (!escuchando) return;
    Motor.borrador = Object.assign(construir(), { id: '__editor' });
    if (window.FlamencoApp) window.FlamencoApp.repintarCompas();
  }

  /* ---------- Pintado ---------- */
  raiz.innerHTML = `
    <summary>✚ Crea tu propio marcaje</summary>
    <div class="ed-cuerpo">
      <p class="ed-ayuda">Elige el ${T.palo} y, si quieres, un marcaje de partida. Toca las casillas para poner golpes
        (cada toque: <b>suave</b> → <b>normal</b> → <b>fuerte</b> → nada) y los números de arriba para marcar los acentos.
        Dale a <b>Escuchar</b> y lo oirás mientras lo cambias.</p>
      <div class="ed-campos">
        <label>${T.Palo} <select class="ed-palo"></select></label>
        <label>Partir de <select class="ed-base"></select></label>
        <label>Nombre <input class="ed-nombre" maxlength="80" placeholder="Mi marcaje"></label>
        <label>Para <select class="ed-uso"><option value="estudio">estudio</option><option value="cante">${T.cante}</option><option value="baile">baile</option></select></label>
        <label class="ed-check"><input type="checkbox" class="ed-jaleos"> ${T.voces} esporádicos</label>
      </div>
      <div class="ed-rejilla" role="grid" aria-label="Rejilla del marcaje"></div>
      <label class="ed-desc">Descripción (opcional) <input class="ed-descripcion" maxlength="300" placeholder="Para qué sirve, cómo se toca…"></label>
      <div class="ed-botones">
        <button type="button" class="ed-escuchar">▶ Escuchar</button>
        <button type="button" class="ed-limpiar">Vaciar</button>
        <button type="button" class="ed-guardar">Guardar</button>
        <button type="button" class="ed-borrar" hidden>Borrar</button>
        <button type="button" class="ed-nuevo">Nuevo</button>
      </div>
      <p class="ed-estado" aria-live="polite"></p>
    </div>`;
  const $ = s => raiz.querySelector(s);

  function pintarPalos() {
    $('.ed-palo').innerHTML = Object.keys(M).filter(p => (info(p).estado || 'listo') === 'listo')
      .map(p => `<option value="${p}">${esc(info(p).nombre)}</option>`).join('');
    $('.ed-palo').value = st.palo;
  }
  function pintarBases() {
    $('.ed-base').innerHTML = '<option value="">— vacío —</option>' +
      M[st.palo].map(m => `<option value="${esc(m.id)}">${esc(m.nombre)}${m.propio ? ' (tuyo)' : ''}</option>`).join('');
  }
  function pintarCampos() {
    $('.ed-palo').value = st.palo; $('.ed-nombre').value = st.nombre; $('.ed-uso').value = st.uso;
    $('.ed-descripcion').value = st.descripcion; $('.ed-jaleos').checked = st.jaleos;
    $('.ed-borrar').hidden = !(st.id || st.borrarId);
    $('.ed-guardar').textContent = st.id ? 'Guardar cambios' : 'Guardar';
  }
  function pintarRejilla() {
    const n = st.pulsosPorCompas, s = st.subdivision, total = n * s;
    const rej = $('.ed-rejilla');
    rej.style.setProperty('--cols', total);
    let h = '<div class="ed-fila ed-cabecera"><span></span><div class="ed-celdas">';
    for (let i = 0; i < n; i++) {
      const lab = st.etiquetas ? st.etiquetas[i] : i + 1;
      const ac = st.acentos.includes(lab);
      h += `<button type="button" class="ed-num${ac ? ' acento' : ''}" data-lab="${lab}" style="grid-column:span ${s}" aria-pressed="${ac}" title="Marcar o quitar acento en el ${lab}">${lab}</button>`;
    }
    h += '</div></div>';
    let filas = INST;
    if (FILAS === 'usadas') {
      const usados = usadosEn(st.palo);
      filas = INST.filter(([k]) => usados.has(k) || st.pistas[k].some(v => v > 0));
    } else if (Array.isArray(FILAS)) {
      // Solo las filas en uso (con golpes o añadidas): hay muchos instrumentos
      if (!st.visibles) st.visibles = INST.map(([k]) => k).filter(k => st.pistas[k].some(v => v > 0));
      if (!st.visibles.length) st.visibles = FILAS.filter(k => st.pistas[k]);
      filas = INST.filter(([k]) => st.visibles.includes(k));
    }
    filas.forEach(([k, nombre]) => {
      h += `<div class="ed-fila"><span>${nombre}</span><div class="ed-celdas">`;
      st.pistas[k].forEach((v, i) => {
        h += `<button type="button" class="ed-celda${i % s === 0 ? ' t' : ''}" data-k="${k}" data-i="${i}" data-n="${nivelDe(v)}" aria-label="${nombre}, paso ${i + 1}: ${v ? nivelDe(v) : 'vacío'}"></button>`;
      });
      h += '</div></div>';
    });
    const resto = Array.isArray(FILAS) ? INST.filter(([k]) => !st.visibles.includes(k)) : [];
    if (resto.length) h += `<div class="ed-fila ed-anadir"><label>+ Instrumento <select class="ed-mas"><option value="">Añadir fila…</option>${resto.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>`;
    rej.innerHTML = h;
    const mas = rej.querySelector('.ed-mas');
    if (mas) mas.onchange = () => { if (mas.value) { st.visibles.push(mas.value); pintarRejilla(); } };
  }
  function pintarTodo() { pintarPalos(); pintarBases(); pintarCampos(); pintarRejilla(); }
  function estado(t, error) { const e = $('.ed-estado'); e.textContent = t; e.classList.toggle('error', !!error); }

  /* ---------- Interacción ---------- */
  $('.ed-rejilla').addEventListener('click', e => {
    const c = e.target.closest('.ed-celda'), num = e.target.closest('.ed-num');
    if (c) {
      const arr = st.pistas[c.dataset.k], i = +c.dataset.i;
      const pos = CICLO.findIndex(x => Math.abs(x - arr[i]) < 0.05);
      arr[i] = CICLO[(pos + 1) % CICLO.length];
      c.dataset.n = nivelDe(arr[i]);
      if (arr[i] > 0 && escuchando === false) tocar(c.dataset.k, arr[i]);
      actualizarBorrador();
    } else if (num) {
      const lab = +num.dataset.lab, k = st.acentos.indexOf(lab);
      if (k >= 0) st.acentos.splice(k, 1); else st.acentos.push(lab);
      num.classList.toggle('acento', k < 0); num.setAttribute('aria-pressed', k < 0);
      actualizarBorrador();
    }
  });
  // Al poner un golpe con el metrónomo parado, se oye ese sonido para saber cómo es
  function tocar(inst, vel) {
    const ctx = Motor.ctx, S = window.FlamencoSonidos;
    if (ctx && ctx.state === 'running' && S) try { S.play(inst, ctx.currentTime + 0.01, { vel }); } catch (e) { /* sin sonido */ }
  }

  $('.ed-palo').addEventListener('change', e => {
    const id = st.id;
    st = vacio(e.target.value); st.id = null;
    if (id) estado(`Has cambiado de ${T.palo}: se guardará como un marcaje nuevo.`);
    pintarBases(); pintarCampos(); pintarRejilla(); actualizarBorrador();
  });
  $('.ed-base').addEventListener('change', e => {
    const m = M[st.palo].find(x => x.id === e.target.value);
    const keep = { id: st.id, nombre: st.nombre, descripcion: st.descripcion };
    st = m ? desde(m, st.palo) : vacio(st.palo);
    if (keep.id) Object.assign(st, keep);
    pintarCampos(); pintarRejilla(); actualizarBorrador();
  });
  $('.ed-nombre').addEventListener('input', e => { st.nombre = e.target.value; });
  $('.ed-descripcion').addEventListener('input', e => { st.descripcion = e.target.value; });
  $('.ed-uso').addEventListener('change', e => { st.uso = e.target.value; });
  $('.ed-jaleos').addEventListener('change', e => { st.jaleos = e.target.checked; actualizarBorrador(); });
  $('.ed-limpiar').addEventListener('click', () => {
    INST.forEach(([k]) => st.pistas[k].fill(0)); pintarRejilla(); actualizarBorrador();
  });
  $('.ed-nuevo').addEventListener('click', () => {
    st = vacio(st.palo); pintarTodo(); actualizarBorrador(); estado('');
  });

  async function escuchar() {
    if (escuchando) { pararEscucha(); return; }
    escuchando = true;
    Motor.borrador = Object.assign(construir(), { id: '__editor' });
    Motor.configurar({ palo: st.palo, marcaje: '__editor' });
    if (!Motor.estado().sonando) await Motor.start({ sinEntrada: true });
    $('.ed-escuchar').textContent = '■ Dejar de escuchar';
    raiz.classList.add('escuchando');
    if (window.FlamencoApp) window.FlamencoApp.repintarCompas();
  }
  function pararEscucha() {
    escuchando = false;
    $('.ed-escuchar').textContent = '▶ Escuchar';
    raiz.classList.remove('escuchando');
    if (window.FlamencoApp) window.FlamencoApp.volverAlMarcaje();
  }
  $('.ed-escuchar').addEventListener('click', escuchar);
  Motor.on('stop', () => { if (escuchando) pararEscucha(); });

  $('.ed-guardar').addEventListener('click', async () => {
    if (!st.nombre.trim()) { estado('Ponle un nombre al marcaje.', true); $('.ed-nombre').focus(); return; }
    if (!INST.some(([k]) => st.pistas[k].some(v => v > 0))) { estado('El marcaje no tiene ningún golpe.', true); return; }
    const d = construir();
    if (d.id === '__editor') d.id = 'propio-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const btn = $('.ed-guardar'); btn.disabled = true;
    try {
      const actual = P.buscar(d.id);
      const aLaWeb = !!yo && N && (!actual || actual.origen === 'web');
      if (aLaWeb) {
        const x = P.limpio(d); await N.guardar(x); await cargarWeb();
        estado(`Guardado en la web: «${x.nombre}» ya lo ve todo el mundo y lo puedes usar en las secuencias.`);
      } else {
        const x = P.guardarLocal(d);
        estado(`Guardado en este navegador: «${x.nombre}» ya está en Marcajes y en las secuencias.` +
          (N && !yo ? ' (Entra con Google, arriba a la derecha, para guardarlo en la web).' : ''));
      }
      st.id = d.id; pintarCampos();
      if (escuchando) pararEscucha();
      if (window.FlamencoApp) window.FlamencoApp.elegirMarcaje(d.palo, d.id);
    } catch (e) {
      console.error(e);
      const msg = e.message || '';
      estado((/^Límite/.test(msg) ? msg : 'No se pudo guardar en la web' + (/metronomo_marcajes/.test(msg) ? ': falta crear la tabla (supabase/marcajes.sql).' : '.')) + ' Lo guardo en este navegador.', true);
      try { P.guardarLocal(d); st.id = d.id; pintarCampos(); } catch (e2) { /* nada */ }
    } finally { btn.disabled = false; }
  });

  $('.ed-borrar').addEventListener('click', async () => {
    const m = P.buscar(st.id || st.borrarId);
    if (!m || !P.puedoBorrar(m)) return;
    if (!window.confirm(`¿Borrar el marcaje «${m.nombre}»? No se puede deshacer.`)) return;
    try {
      if (m.origen === 'web') { await N.borrar(m.id); await cargarWeb(); }
      else P.borrarLocal(m.id);
      if (escuchando) pararEscucha();
      estado(`Borrado «${m.nombre}».`);
      st = vacio(st.palo); pintarTodo();
      if (window.FlamencoApp) window.FlamencoApp.volverAlMarcaje();
    } catch (e) { console.error(e); estado('No se pudo borrar' + (m.origen === 'web' ? ' de la web (¿has entrado como autor?).' : '.'), true); }
  });

  /* ---------- Web ---------- */
  async function cargarWeb() {
    if (!N) return;
    try { P.ponerWeb(await N.listar()); } catch (e) { /* tabla aún sin crear o sin red: solo marcajes del navegador */ }
  }
  async function comprobarAutor() {
    yo = N ? await N.yo().catch(() => null) : null;
    P.yo = yo;
    raiz.classList.toggle('autor', !!yo);
    const t = $('.ed-guardar');
    t.title = yo ? 'Se guarda en la web y lo ve todo el mundo' : 'Se guarda en este navegador';
    window.dispatchEvent(new CustomEvent('flamenco:marcajes'));
  }
  if (N) { N.alCambiarSesion(comprobarAutor); cargarWeb(); }
  comprobarAutor();

  /* ---------- API ---------- */
  window.EditorMarcajes = {
    abrir(id) {
      const m = P.buscar(id) || null;
      if (m) st = desde(m);
      let aviso = '';
      if (m && !P.esMio(m)) {
        // De otra persona: se puede usar de base, pero al guardar se crea una copia tuya
        st.id = null; st.nombre = m.nombre + ' (copia)';
        if (P.puedoBorrar(m)) st.borrarId = m.id;
        aviso = `Es de ${m.autorNombre || 'otra persona'}: al guardar se crea una copia tuya.`;
      }
      pintarTodo(); estado(aviso);
      raiz.open = true;
      if (window.MandosMenu) MandosMenu.abrir(raiz);
      raiz.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  };

  st = vacio((window.FlamencoApp && window.FlamencoApp.palo()) || (App.inicio && App.inicio.palo) || 'tangos');
  pintarTodo();
  // Al abrir el editor, empieza con el palo que está sonando
  raiz.addEventListener('toggle', () => {
    const p = window.FlamencoApp && window.FlamencoApp.palo();
    if (raiz.open && !st.id && p && p !== st.palo && !INST.some(([k]) => st.pistas[k].some(v => v > 0))) { st = vacio(p); pintarTodo(); }
  });
})();
