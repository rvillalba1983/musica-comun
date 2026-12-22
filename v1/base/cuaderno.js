/*
 * cuaderno.js — «Cuaderno de alumnos», para profesores (nivel 1: todas las apps). Lo carga sello.js al abrir #cuaderno
 * (enlace del pie; también hay un botón en Rutinas). Usa panel.js y rutina.js. Textos en cuaderno-i18n/.
 *
 * Por alumno: sus obras (estado, tempo actual y objetivo), notas de clase y deberes. Los deberes son una rutina normal
 * de rutina.js: se mandan por enlace o QR y el alumno los abre sin registrarse.
 *
 * Datos, solo en este aparato (localStorage 'musica-comun:alumnos'; entran en la copia de seguridad):
 *   [{id, n: nombre, notas, cambiada: ms,
 *     o: [{id, t: título, e: 0 en proceso | 1 montada | 2 pulida, b: bpm actual, m: bpm objetivo}],
 *     d: {r: rutina, f: creada (ms), env: enviada (ms)} | null,  ant: [d anteriores, la última primero]}]
 * El enlace de los deberes lleva solo la rutina: ni el nombre del alumno, ni las notas, ni sus otras obras.
 *
 * window.Cuaderno = { abrir() }
 */
(function () {
  'use strict';
  if (window.Cuaderno) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/cuaderno.js')).replace(/[^/]*$/, '');
  const CLAVE = 'musica-comun:alumnos';
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const AQUI = location.pathname.split('/').filter(Boolean)[0] || '';
  const ESTADOS = ['En proceso', 'Montada', 'Pulida'];
  const MAX_ANT = 20, MAX_PASOS = 30, BUSCAR_DESDE = 8;
  const P = () => window.PanelKit;
  const uso = n => { try { window.Metricas && Metricas.uso && Metricas.uso(n); } catch (e) {} };
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const fecha = (t, o) => { const f = new Date(t); o = o || { day: 'numeric', month: 'short', year: 'numeric' }; try { return f.toLocaleDateString(LANG, o); } catch (e) { return f.toLocaleDateString('es', o); } };

  // ---------- datos ----------
  function todos() {
    let l = null;
    try { l = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
    return Array.isArray(l) ? l.filter(a => a && a.id) : [];
  }
  function escribir(l) {
    try { localStorage.setItem(CLAVE, JSON.stringify(l)); return true; } catch (e) { return false; }
  }
  // Se relee la lista en cada cambio: puede haber otra app abierta con el mismo cuaderno
  function guardar(a) {
    a.cambiada = Date.now();
    const l = todos(), i = l.findIndex(x => x.id === a.id);
    if (i >= 0) l[i] = a; else l.push(a);
    const ok = escribir(l);
    if (!ok) window.alert(tr('No queda sitio en este aparato para guardarlo todo.'));
    return ok;
  }
  const bpm = v => { const n = Math.round(+v); return n > 0 ? Math.min(400, n) : 0; };

  // ---------- diseño ----------
  const CSS = `
.pk .cua-campo{display:block;margin:12px 0 0}
.pk .cua-campo>span{display:block;font-weight:700;margin-bottom:4px}
.pk .cua-campo input,.pk .cua-campo textarea,.pk .cua-campo select{font:inherit;color:inherit;width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;
  border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);background:color-mix(in srgb,var(--pk-fondo) 88%,var(--pk-tinta) 12%)}
.pk .cua-campo textarea{min-height:96px;resize:vertical;display:block}
.pk .cua-campo :focus-visible,.cua-alumno:focus-visible,.cua-ant summary:focus-visible{outline:2px solid var(--pk-acento);outline-offset:2px}
.cua-nuevo{display:flex;align-items:flex-end;flex-wrap:wrap;gap:10px;margin:16px 0 0}
.cua-nuevo .cua-campo{flex:1 1 200px;margin:0}
.cua-lista{list-style:none;margin:16px 0 0;padding:0}
.cua-alumno{display:block;width:100%;text-align:start;font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:14px 26px 14px 4px;
  border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent);position:relative;overflow-wrap:anywhere}
[dir=rtl] .cua-alumno{padding:14px 4px 14px 26px}
.cua-alumno:hover{background:color-mix(in srgb,var(--pk-acento) 10%,transparent)}
.cua-alumno::after{content:'›';position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%);font-size:1.5rem;color:var(--pk-acento)}
.cua-alumno b{display:block;font-size:1.08rem}
.cua-alumno small{display:block;opacity:.8;font-size:.92rem}
.cua-obra{margin:12px 0;padding:4px 14px 14px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:14px}
.cua-fila{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:10px;align-items:end}
@media (max-width:560px){.cua-fila{grid-template-columns:1fr 1fr}.cua-fila>:first-child{order:-2}.cua-fila>.pk-b{order:-1;justify-self:end}}
.cua-barra{height:8px;border-radius:9px;margin-top:12px;background:color-mix(in srgb,currentColor 15%,transparent);overflow:hidden}
.cua-barra i{display:block;height:100%;background:var(--pk-acento);border-radius:9px}
.cua-deberes{margin:10px 0;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,var(--pk-acento) 12%,transparent)}
.cua-deberes ol{margin:8px 0 0;padding-inline-start:1.6em}
.cua-deberes li{margin:4px 0;overflow-wrap:anywhere}
.cua-ant summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700}
.cua-fin{margin-top:34px}`;

  function campo(texto, control, cambia) {
    const l = P().el('label', 'cua-campo');
    l.append(P().el('span', '', texto), control);
    if (cambia) control.addEventListener('input', cambia);
    return l;
  }
  function entrada(valor, max) {
    const i = P().el('input');
    i.type = 'text'; i.maxLength = max; i.value = valor || ''; i.dir = 'auto'; i.autocomplete = 'off';
    return i;
  }
  function numero(valor) {
    const i = P().el('input');
    i.type = 'number'; i.min = 20; i.max = 400; i.inputMode = 'numeric'; i.value = valor || ''; i.placeholder = '—';
    return i;
  }
  const arriba = caja => { const c = caja.closest('.pk'); if (c) c.scrollTop = 0; };
  const borrarSi = () => window.confirm(tr('¿Borrarlo? No se puede deshacer.'));
  const tempo = o => (o.b && o.m ? o.b + ' / ' + o.m + ' BPM' : o.b || o.m ? (o.b || o.m) + ' BPM' : '');

  // ---------- lista ----------
  function lista(caja) {
    const el = P().el;
    caja.textContent = '';
    const intro = el('p', 'pk-nota', tr('Para profesores: qué obras lleva cada alumno, a qué tempo va y sus deberes. Se guarda en este aparato y no se envía a nadie.'));
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) intro.append(' ' + tr('En iPhone, cada app instalada guarda sus datos aparte.'));
    caja.append(intro);

    const f = el('form', 'cua-nuevo'), nombre = entrada('', 80);
    const mas = P().boton('＋ ' + tr('Añadir alumno'), 'pk-fuerte');
    mas.type = 'submit';
    f.append(campo(tr('Nombre del alumno'), nombre), mas);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const n = nombre.value.trim();
      if (!n) { nombre.focus(); return; }
      const a = { id: nuevoId(), n, notas: '', o: [], d: null, ant: [] };
      if (!guardar(a)) return;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      uso('cuaderno:alumno');
      ficha(caja, a.id);
    });
    caja.append(f);

    const l = todos().sort((a, b) => String(a.n).localeCompare(String(b.n), LANG, { sensitivity: 'base', numeric: true }));
    if (!l.length) { caja.append(el('p', '', tr('Aún no has apuntado a nadie.'))); return; }
    const ul = el('ul', 'cua-lista');
    l.forEach(a => {
      const li = el('li'), b = el('button', 'cua-alumno');
      b.type = 'button';
      const n = el('b', '', a.n); n.dir = 'auto'; n.setAttribute('translate', 'no');
      b.append(n);
      const obras = (a.o || []).filter(o => o.t && o.e !== 2);
      if (obras.length) {
        const s = el('small', '', obras.slice(0, 3).map(o => o.t + (tempo(o) ? ' (' + tempo(o) + ')' : '')).join(' · ') + (obras.length > 3 ? ' …' : ''));
        s.dir = 'auto'; s.setAttribute('translate', 'no'); b.append(s);
      }
      if (a.d) b.append(el('small', '', tr('Deberes') + ': ' + (a.d.env ? '✓ ' + tr('Enviados') + ' · ' + fecha(a.d.env) : fecha(a.d.f))));
      b.addEventListener('click', () => ficha(caja, a.id));
      li.append(b); ul.append(li);
    });
    if (l.length > BUSCAR_DESDE) {
      const q = entrada('', 80), llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      q.type = 'search';
      caja.append(campo(tr('Buscar'), q, () => {
        [...ul.children].forEach((li, i) => { li.hidden = !llano(String(l[i].n)).includes(llano(q.value.trim())); });
      }));
    }
    caja.append(ul);
    const au = el('div', 'pk-acciones cua-fin');
    au.append(P().boton('🎭 ' + tr('Audición de alumnos'), '', () => { location.hash = '#audicion'; }));
    caja.append(au);
    // sin servidor, la copia es la única forma de no perderlo; el texto del pie ya está traducido
    const copia = document.querySelector('.sello-creditos a[href="#copia"]');
    if (copia) {
      au.append(P().boton('💾 ' + copia.textContent, '', () => { location.hash = '#copia'; }));
    }
  }

  // ---------- un alumno ----------
  function ficha(caja, id) {
    const el = P().el, a = todos().find(x => x.id === id);
    if (!a) { lista(caja); return; }
    a.o = a.o || []; a.ant = a.ant || [];
    caja.textContent = '';
    const volver = el('div', 'pk-acciones');
    volver.append(P().boton('‹ ' + tr('Todos los alumnos'), '', () => { lista(caja); arriba(caja); }));
    caja.append(volver);

    const nombre = entrada(a.n, 80);
    caja.append(campo(tr('Nombre del alumno'), nombre, () => { const n = nombre.value.trim(); if (n) { a.n = n; guardar(a); } }));
    nombre.addEventListener('change', () => { nombre.value = a.n; });   // vacío no vale: vuelve el que había

    // obras
    caja.append(el('h3', '', tr('Obras')));
    const obras = el('div');
    a.o.forEach(o => obras.append(obra(a, o)));
    const mas = el('div', 'pk-acciones');
    mas.append(P().boton('＋ ' + tr('Añadir obra'), '', () => {
      const o = { id: nuevoId(), t: '', e: 0, b: 0, m: 0 };
      a.o.push(o);
      if (!guardar(a)) { a.o.pop(); return; }
      const c = obra(a, o);
      obras.append(c); c.querySelector('input').focus();
    }));
    caja.append(obras, mas);

    // deberes
    const deb = el('div');
    caja.append(el('h3', '', tr('Deberes')), deb);
    deberes(deb, a);

    // notas
    caja.append(el('h3', '', tr('Notas de clase')));
    const t = el('textarea');
    t.value = a.notas || ''; t.maxLength = 10000; t.dir = 'auto'; t.setAttribute('aria-label', tr('Notas de clase'));
    t.addEventListener('input', () => { a.notas = t.value; guardar(a); });
    const ct = el('div', 'cua-campo'); ct.append(t);
    caja.append(ct);

    const fin = el('div', 'pk-acciones cua-fin');
    fin.append(P().boton('🗑 ' + tr('Borrar alumno'), '', () => {
      if (!borrarSi()) return;
      escribir(todos().filter(x => x.id !== a.id));
      lista(caja); arriba(caja);
    }));
    caja.append(fin);
    arriba(caja);
    try { volver.firstChild.focus({ preventScroll: true }); } catch (e) {}
  }

  function obra(a, o) {
    const el = P().el, c = el('div', 'cua-obra');
    const titulo = entrada(o.t, 120), estado = el('select'), b = numero(o.b), m = numero(o.m);
    ESTADOS.forEach((s, i) => { const x = el('option', '', tr(s)); x.value = i; estado.append(x); });
    estado.value = o.e || 0;
    const barra = el('div', 'cua-barra'), i = el('i');
    barra.append(i); barra.setAttribute('aria-hidden', 'true');   // las dos cifras ya están en los campos
    const pinta = () => { barra.hidden = !(o.b && o.m); i.style.width = o.m ? Math.min(100, o.b / o.m * 100) + '%' : '0'; };
    const cambia = () => {
      o.t = titulo.value.trim(); o.e = +estado.value; o.b = bpm(b.value); o.m = bpm(m.value);
      guardar(a); pinta();
    };
    const fila = el('div', 'cua-fila');
    fila.append(campo(tr('Estado'), estado, cambia), campo(tr('Tempo actual'), b, cambia), campo(tr('Tempo objetivo'), m, cambia),
      P().boton('🗑', '', () => {
        if (o.t && !borrarSi()) return;
        a.o = a.o.filter(x => x !== o); guardar(a); c.remove();
      }, tr('Borrar') + (o.t ? ': ' + o.t : '')));
    c.append(campo(tr('Título de la obra'), titulo, cambia), fila, barra);
    pinta();
    return c;
  }

  // ---------- deberes ----------
  // Punto de partida: afinar y un paso con metrónomo por cada obra sin pulir, a su tempo de ahora. Se cambia en el editor.
  function propuesta(a) {
    const web = /^metronomo/.test(AQUI) ? AQUI : 'metronomo-flamenco';
    const con = a.o.filter(o => o.t), sin = con.filter(o => o.e !== 2), p = [{ u: '/afina/#h-afinador', t: '', m: 3 }];
    (sin.length ? sin : con).slice(0, MAX_PASOS - 1).forEach(o => { const v = o.b || o.m; p.push({ u: '/' + web + '/' + (v >= 20 ? '?bpm=' + v : ''), t: o.t, m: 10 }); });
    return { id: nuevoId(), n: tr('Deberes') + ' · ' + fecha(Date.now(), { day: 'numeric', month: 'long' }), p };
  }
  function deberes(caja, a) {
    const el = P().el, R = window.Rutina;
    caja.textContent = '';
    caja.append(el('p', 'pk-nota', tr('Los deberes son una rutina: el alumno abre el enlace y practica paso a paso, sin registrarse. El enlace no lleva su nombre ni tus notas.')));
    const editar = (r, alGuardar) => R.editar(r, n => { if (alGuardar(n) !== false) deberes(caja, a); });
    const nuevos = () => editar(propuesta(a), r => {
      const antes = [a.d, a.ant];
      if (a.d) a.ant = [a.d].concat(a.ant).slice(0, MAX_ANT);
      a.d = { r, f: Date.now() };
      if (!guardar(a)) { [a.d, a.ant] = antes; return false; }
      uso('cuaderno:deberes');
    });
    const ac = el('div', 'pk-acciones');
    if (!a.d) ac.append(P().boton('＋ ' + tr('Preparar deberes'), 'pk-fuerte', nuevos));
    else {
      const d = a.d, c = bloque(d);
      const mandado = () => { d.env = Date.now(); guardar(a); deberes(caja, a); };
      caja.append(c);
      ac.append(
        P().boton('🔗 ' + tr('Compartir enlace'), 'pk-fuerte', async () => { if (await R.compartir(d.r) !== 'cancelado') mandado(); }),
        P().boton('▦ ' + tr('Código QR'), '', async () => { if (await R.qr(d.r) === 'mostrado') mandado(); }),
        P().boton('✎ ' + tr('Editar'), '', () => editar(d.r, r => { d.r = r; delete d.env; return guardar(a); })),   // cambiados: hay que volver a mandarlos
        P().boton('＋ ' + tr('Nuevos deberes'), '', nuevos)
      );
    }
    caja.append(ac);
    if (a.ant.length) {
      const x = el('details', 'cua-ant');
      x.append(el('summary', '', '▾ ' + tr('Deberes anteriores') + ' (' + a.ant.length + ')'));
      a.ant.forEach(d => x.append(bloque(d)));
      caja.append(x);
    }
  }
  function bloque(d) {
    const el = P().el, c = el('div', 'cua-deberes'), n = el('b', '', d.r.n);
    n.dir = 'auto'; n.setAttribute('translate', 'no');
    c.append(n);
    if (d.env) c.append(el('div', 'pk-nota', '✓ ' + tr('Enviados') + ' · ' + fecha(d.env)));
    c.append(window.Rutina.pasos(d.r));
    return c;
  }

  // ---------- abrir ----------
  function cargar(src) {
    return new Promise(ok => { const s = document.createElement('script'); s.charset = 'utf-8'; s.src = DIR + src; s.onload = s.onerror = ok; document.head.appendChild(s); });
  }
  async function abrir() {
    await Promise.all([window.PanelKit ? 0 : cargar('panel.js'), window.Rutina ? 0 : cargar('rutina.js')]);
    if (!window.PanelKit || !window.Rutina) return;
    await Promise.all([P().textos('cuaderno-i18n'), P().textos('audicion-i18n'), Rutina.textos()]);
    if (location.hash !== '#cuaderno') return;      // se ha ido a otra cosa mientras cargaba
    if (!document.getElementById('cuaderno-css')) { const s = P().el('style', '', CSS); s.id = 'cuaderno-css'; document.head.appendChild(s); }
    uso('cuaderno:abrir');
    P().abrir({ hash: '#cuaderno', titulo: tr('Cuaderno de alumnos'), pintar: lista });
  }
  window.Cuaderno = { abrir };
  addEventListener('hashchange', () => { if (location.hash === '#cuaderno') abrir(); });
  if (location.hash === '#cuaderno') abrir();
})();
