/*
 * audicion.js — «Audición de alumnos», para profesores (nivel 1: cualquier app). Lo carga sello.js al abrir #audicion
 * (botón en Conciertos de Directo y en el cuaderno de alumnos). Usa panel.js y hoja.js. Textos en audicion-i18n/.
 *
 * De la lista de turnos salen el programa de mano y el guion del profesor (papel, PDF o texto) y la pantalla para la sala:
 * ahora, siguiente y que se prepare. #audicion-pantalla abre solo la pantalla: sirve para una segunda ventana en un
 * proyector, porque todas las ventanas de este navegador van a la vez.
 *
 * Datos, solo en este aparato:
 *   localStorage 'musica-comun:audiciones' (entra en la copia de seguridad)
 *     [{id, n: nombre, f: '2026-12-22', h: '18:00', l: lugar, c: minutos entre turnos, v: 0 nombre entero | 1 de pila | 2 iniciales,
 *       cambiada: ms, t: [{id, a: alumno, i: instrumento, o: obra, au: autor, s: segundos, m: preparar} | {id, d: 1, x: texto, s}]}]
 *   localStorage 'musica-comun:audicion-pantalla'  {id, i: turno (-1 antes de empezar; el número de turnos = fin), t: desde cuándo}
 * Suelen ser menores: lo que ven los demás (programa y pantalla) sale por defecto con el nombre de pila, y nada se envía.
 *
 * window.Audicion = { abrir(id), pantalla(id) }
 */
(function () {
  'use strict';
  if (window.Audicion) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/audicion.js')).replace(/[^/]*$/, '');
  const CLAVE = 'musica-comun:audiciones', EN_PANTALLA = 'musica-comun:audicion-pantalla', ALUMNOS = 'musica-comun:alumnos';
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const P = () => window.PanelKit;
  const uso = n => { try { window.Metricas && Metricas.uso && Metricas.uso(n); } catch (e) {} };
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- datos ----------
  function leer(clave) { try { return JSON.parse(localStorage.getItem(clave)); } catch (e) { return null; } }
  function todas() { const l = leer(CLAVE); return Array.isArray(l) ? l.filter(a => a && a.id && Array.isArray(a.t)) : []; }
  const una = id => todas().find(a => a.id === id);
  function escribir(l) {
    try { localStorage.setItem(CLAVE, JSON.stringify(l)); return true; } catch (e) { window.alert(tr('No queda sitio en este aparato para guardarlo todo.')); return false; }
  }
  function guardar(a) {
    a.cambiada = Date.now();
    const l = todas(), i = l.findIndex(x => x.id === a.id);
    if (i >= 0) l[i] = a; else l.push(a);
    return escribir(l);
  }
  const mmss = s => (s ? Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0') : '');
  // «3» son minutos; «3:45», minutos y segundos
  function leerMmss(t) {
    const p = String(t || '').trim().split(/[:'.,]/).map(Number);
    return p.some(isNaN) ? 0 : Math.max(0, Math.min(4 * 3600, Math.round(p[0] * 60 + (p[1] || 0))));
  }
  function fecha(f) {
    if (!/^\d{4}-\d\d-\d\d$/.test(f || '')) return '';
    try { return new Date(f + 'T12:00').toLocaleDateString(LANG, { dateStyle: 'long' }); } catch (e) { return f; }
  }
  const reloj = d => { const o = { hour: '2-digit', minute: '2-digit' }; try { return d.toLocaleTimeString(LANG, o); } catch (e) { return d.toLocaleTimeString([], o); } };
  const hora = min => { const d = new Date(2026, 0, 1); d.setMinutes(Math.floor(min + 1e-6)); return reloj(d); };

  // A qué hora sale cada turno y cuándo se acaba. Tras un turno sin duración ya no se sabe: null
  function horas(a) {
    const m = /^(\d\d):(\d\d)/.exec(a.h || ''), out = [];
    let t = m ? +m[1] * 60 + +m[2] : null;
    a.t.forEach((x, i) => {
      out.push(t);
      if (t != null) t = x.s ? t + x.s / 60 + (x.d || i === a.t.length - 1 ? 0 : a.c || 0) : null;
    });
    return { turnos: out, fin: a.t.length ? t : null };
  }

  // Nombre que ven los demás. Un dúo se escribe con + o &. «Pérez, Ana» también vale. Si dos comparten nombre de pila,
  // se añade la inicial del apellido.
  const partes = n => { const c = n.indexOf(','); return (c < 0 ? n : n.slice(c + 1) + ' ' + n.slice(0, c)).trim().split(/\s+/).filter(Boolean); };
  const sueltos = n => String(n || '').split(/\s*[+&/]\s*/).filter(Boolean);
  const inicial = p => [...p][0].toLocaleUpperCase(LANG) + '.';
  function nombres(a) {
    const deQuien = {};
    a.t.forEach(x => sueltos(x.a).forEach(n => { const p = partes(n); if (p.length) (deQuien[p[0].toLocaleLowerCase(LANG)] = deQuien[p[0].toLocaleLowerCase(LANG)] || new Set()).add(p.join(' ').toLocaleLowerCase(LANG)); }));
    return n => (!a.v ? String(n || '') : sueltos(n).map(partes).filter(p => p.length).map(p =>
      (a.v === 2 ? p.map(inicial).join(' ') : p[0] + (p[1] && deQuien[p[0].toLocaleLowerCase(LANG)].size > 1 ? ' ' + inicial(p[1]) : ''))).join(' + '));
  }

  // ---------- diseño del panel ----------
  const CSS = `
.pk .aud-campo{display:block;min-width:0}
.pk .aud-campo>span{display:block;font-weight:700;margin-bottom:4px}
.pk .aud-campo input,.pk .aud-campo select{font:inherit;color:inherit;width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;border-radius:10px;
  border:1px solid color-mix(in srgb,currentColor 35%,transparent);background:color-mix(in srgb,var(--pk-fondo) 88%,var(--pk-tinta) 12%)}
.pk .aud-campo :focus-visible,.aud summary:focus-visible,.aud-una:focus-visible{outline:2px solid var(--pk-acento);outline-offset:2px}
.aud-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:14px 0;align-items:end}
.aud-campos .ancho{grid-column:1/-1}
.aud-una{display:block;width:100%;text-align:start;font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:14px 4px;
  border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent);overflow-wrap:anywhere}
.aud-una:hover{background:color-mix(in srgb,var(--pk-acento) 10%,transparent)}
.aud-una b{display:block;font-size:1.08rem}
.aud-una small{opacity:.8;font-size:.92rem}
.aud-turnos{list-style:none;margin:12px 0;padding:0}
.aud-turno{display:flex;align-items:flex-start;border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent);background:var(--pk-fondo)}
.aud-turno.arrastra{outline:2px dashed var(--pk-acento)}
.aud-turno.pausa{background:color-mix(in srgb,var(--pk-acento) 12%,var(--pk-fondo))}
.aud-asa{flex:none;width:36px;height:56px;display:grid;place-items:center;cursor:grab;touch-action:none;user-select:none;opacity:.6;font-weight:700;letter-spacing:-2px}
.aud-turno details{flex:1;min-width:0}
.aud-turno summary{cursor:pointer;min-height:56px;padding:8px 4px;box-sizing:border-box;list-style:none;overflow-wrap:anywhere}
.aud-turno summary::-webkit-details-marker{display:none}
.aud-turno summary b{display:block}
.aud-turno summary small{opacity:.8;font-size:.9rem}
.aud-hora{float:inline-end;margin-inline-start:10px;font-variant-numeric:tabular-nums;opacity:.85}
.aud-mover{flex:none;display:flex}
.aud-mover button{width:44px;height:56px;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
.aud-mover button:disabled{opacity:.25}
.aud-cuaderno summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700}
.aud-turno [dir=auto],.aud-una [dir=auto]{text-align:left}
[dir=rtl] .aud-turno [dir=auto],[dir=rtl] .aud-una [dir=auto]{text-align:right}
.aud-fin{margin-top:34px}`;

  function campo(texto, control, clase, cambia) {
    const l = P().el('label', 'aud-campo' + (clase ? ' ' + clase : ''));
    l.append(P().el('span', '', texto), control);
    if (cambia) control.addEventListener('input', cambia);
    return l;
  }
  function entrada(valor, o) {
    const i = P().el('input');
    i.type = 'text'; i.maxLength = 160; i.autocomplete = 'off';
    if (!o || !o.type) i.dir = 'auto';
    Object.assign(i, o || {});
    i.value = valor == null ? '' : valor;
    return i;
  }
  const mio = e => { e.dir = 'auto'; e.setAttribute('translate', 'no'); return e; };
  const borrarSi = () => window.confirm(tr('¿Borrarlo? No se puede deshacer.'));
  const arriba = caja => { const c = caja.closest('.pk'); if (c) c.scrollTop = 0; };

  // ---------- lista de audiciones ----------
  function lista(caja) {
    const el = P().el;
    caja.className = 'aud'; caja.textContent = '';
    caja.append(el('p', '', tr('Apunta quién sale, con qué obra y cuánto dura. De ahí salen el programa de mano y la pantalla para la sala.')),
      el('p', 'pk-nota', tr('Se guarda en este aparato y no se envía a nadie. En el programa y en la pantalla, los nombres salen como tú elijas.')));
    const ac = el('div', 'pk-acciones');
    ac.append(P().boton('＋ ' + tr('Nueva audición'), 'pk-fuerte', () => {
      const d = new Date(), a = { id: nuevoId(), n: '', f: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), h: '18:00', l: '', c: 1, v: 1, t: [] };
      if (!guardar(a)) return;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      uso('audicion:nueva');
      ficha(caja, a.id);
    }));
    caja.append(ac);
    const ul = el('div');
    todas().sort((a, b) => String(b.f).localeCompare(String(a.f))).forEach(a => {
      const b = el('button', 'aud-una'); b.type = 'button';
      b.append(mio(el('b', '', a.n || tr('Audición de alumnos'))), mio(el('small', '', [fecha(a.f), a.l].filter(Boolean).join(' · '))));
      b.addEventListener('click', () => ficha(caja, a.id));
      ul.append(b);
    });
    caja.append(ul);
  }

  // ---------- una audición ----------
  function ficha(caja, id) {
    const el = P().el, a = una(id);
    if (!a) { lista(caja); return; }
    caja.className = 'aud'; caja.textContent = '';
    const volver = el('div', 'pk-acciones');
    volver.append(P().boton('‹ ' + tr('Audición de alumnos'), '', () => { lista(caja); arriba(caja); }));
    caja.append(volver);

    const datos = el('div', 'aud-campos');
    const pon = (k, f) => e => { a[k] = f ? f(e.target.value) : e.target.value.trim(); guardar(a); resumen(); };
    const nombre = entrada(a.n, { placeholder: tr('Audición de alumnos') });
    const v = el('select');
    ['Nombre y apellidos', 'Solo el nombre de pila', 'Iniciales'].forEach((s, i) => { const x = el('option', '', tr(s)); x.value = i; v.append(x); });
    v.value = a.v || 0;
    datos.append(campo(tr('Nombre'), nombre, 'ancho', pon('n')), campo(tr('Fecha'), entrada(a.f, { type: 'date' }), '', pon('f')),
      campo(tr('Hora de inicio'), entrada(a.h, { type: 'time' }), '', pon('h')),
      campo(tr('Minutos entre turnos'), entrada(a.c, { type: 'number', min: 0, max: 30, step: 'any', inputMode: 'decimal' }), '', pon('c', x => Math.max(0, Math.min(30, parseFloat(x) || 0)))),
      campo(tr('Lugar'), entrada(a.l), 'ancho', pon('l')),
      campo(tr('Nombres que ven los demás'), v, 'ancho', pon('v', Number)));
    caja.append(datos);

    const ol = el('ol', 'aud-turnos'), total = el('p');
    total.setAttribute('role', 'status');
    caja.append(el('h3', '', tr('Turnos')), ol);
    const pinturas = new Map();          // id del turno -> repasa su cabecera (nombre, obra y hora)
    const acciones = el('div', 'pk-acciones aud-hacer');
    function resumen() {
      const h = horas(a);
      a.t.forEach((x, i) => { const f = pinturas.get(x.id); if (f) f(i, h.turnos[i]); });
      total.textContent = !a.t.length || !a.h ? '' : h.fin != null ? tr('Final aproximado') + ': ' + hora(Math.ceil(h.fin - 1e-6)) : tr('Pon la duración de todos los turnos y verás a qué hora sale cada uno.');
      acciones.hidden = !a.t.some(x => !x.d);
    }
    function pintar(abierto) {
      const abiertos = new Set([...ol.querySelectorAll('details[open]')].map(d => d.parentNode.dataset.id));
      if (abierto) abiertos.add(abierto);
      ol.textContent = ''; pinturas.clear();
      a.t.forEach(x => ol.append(turno(x, abiertos.has(x.id))));
      resumen();
    }
    function mover(x, hasta) {
      const l = a.t.filter(y => y !== x);
      l.splice(Math.max(0, hasta), 0, x);
      a.t = l; guardar(a); pintar();
    }
    function turno(x, abierto) {
      const li = el('li', 'aud-turno' + (x.d ? ' pausa' : '')), det = el('details'), sum = el('summary');
      li.dataset.id = x.id; det.open = abierto;
      const asa = el('span', 'aud-asa', '⋮⋮'); asa.setAttribute('aria-hidden', 'true');
      const mov = el('span', 'aud-mover');
      const flecha = (t, nom, d) => {
        const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-label', tr(nom)); b.title = tr(nom);
        b.addEventListener('click', () => {
          mover(x, a.t.indexOf(x) + d);
          const n = ol.querySelector(`[data-id="${x.id}"] .aud-mover`); if (n) (n.children[d < 0 ? 0 : 1].disabled ? n.children[d < 0 ? 1 : 0] : n.children[d < 0 ? 0 : 1]).focus();
        });
        return b;
      };
      mov.append(flecha('▲', 'Subir', -1), flecha('▼', 'Bajar', 1));
      pinturas.set(x.id, (i, min) => {
        sum.textContent = '';
        const n = a.t.slice(0, i + 1).filter(y => !y.d).length;
        if (min != null) sum.append(mio(el('span', 'aud-hora', hora(min))));
        sum.append(mio(el('b', '', x.d ? x.x || tr('Descanso') : n + '. ' + (x.a || '—'))), mio(el('small', '', (x.d ? [mmss(x.s)] : [x.o, x.i, mmss(x.s)]).filter(Boolean).join(' · '))));
        mov.children[0].disabled = i === 0; mov.children[1].disabled = i === a.t.length - 1;
      });
      const c = el('div', 'aud-campos');
      const p = (k, f) => e => { x[k] = f ? f(e.target.value) : e.target.value.trim(); guardar(a); resumen(); };
      const dur = campo(tr('Duración'), entrada(mmss(x.s), { placeholder: '3:30', dir: 'ltr' }), '', p('s', leerMmss));
      if (x.d) c.append(campo(tr('Descanso'), entrada(x.x, { placeholder: tr('Descanso') }), '', p('x')), dur);
      else c.append(campo(tr('Nombre del alumno'), entrada(x.a, { placeholder: 'Ana Gil + Leo Ruiz' }), 'ancho', p('a')), campo(tr('Título de la obra'), entrada(x.o), 'ancho', p('o')),
        campo(tr('Autor'), entrada(x.au), '', p('au')), campo(tr('Instrumento'), entrada(x.i), '', p('i')), dur,
        campo(tr('Preparar en el escenario (solo lo ves tú)'), entrada(x.m), 'ancho', p('m')));
      const q = el('div', 'pk-acciones');
      q.append(P().boton('🗑 ' + tr('Borrar'), '', () => { if ((x.a || x.o || x.x) && !borrarSi()) return; a.t = a.t.filter(y => y !== x); guardar(a); pintar(); }));
      c.append(q); q.classList.add('ancho');
      det.append(sum, c); li.append(asa, det, mov);
      return li;
    }
    // arrastrar por el asa, con ratón o con el dedo
    // (se escucha en el documento: al cambiar de sitio la fila, el navegador suelta la captura del puntero)
    let arr = null;
    ol.addEventListener('pointerdown', e => {
      const asa = e.target.closest('.aud-asa'); if (!asa || arr) return;
      e.preventDefault(); arr = asa.parentNode; arr.classList.add('arrastra');
      document.addEventListener('pointermove', arrastrar); document.addEventListener('pointerup', soltar); document.addEventListener('pointercancel', soltar);
    });
    function arrastrar(e) {
      const pk = ol.closest('.pk');
      if (pk && e.clientY < 90) pk.scrollBy(0, -14); else if (pk && e.clientY > innerHeight - 60) pk.scrollBy(0, 14);
      const sobre = [...ol.children].filter(y => y !== arr).find(y => { const r = y.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (sobre) { if (arr.nextSibling !== sobre) ol.insertBefore(arr, sobre); } else if (ol.lastChild !== arr) ol.append(arr);
    }
    function soltar() {
      document.removeEventListener('pointermove', arrastrar); document.removeEventListener('pointerup', soltar); document.removeEventListener('pointercancel', soltar);
      const x = a.t.find(y => y.id === arr.dataset.id), i = [...ol.children].indexOf(arr);
      arr = null; mover(x, i);
    }

    const nuevo = (x, abrir) => { x.id = nuevoId(); a.t.push(x); if (!guardar(a)) { a.t.pop(); return; } pintar(abrir ? x.id : ''); if (abrir) ol.lastChild.querySelector('input').focus(); };
    const mas = el('div', 'pk-acciones');
    mas.append(P().boton('＋ ' + tr('Añadir turno'), 'pk-fuerte', () => nuevo({ a: '', i: '', o: '', au: '', s: 0, m: '' }, true)),
      P().boton('＋ ' + tr('Descanso'), '', () => nuevo({ d: 1, x: '', s: 900 }, false)));
    caja.append(mas, delCuaderno(nuevo), total);

    acciones.append(P().boton('▭ ' + tr('Pantalla para la sala'), 'pk-fuerte', () => pantalla(a.id, true)),
      P().boton('⧉ ' + tr('Abrir en otra ventana'), '', () => { ponerPos(a.id, posicion(a)); window.open(location.pathname + '#audicion-pantalla', '_blank', 'popup,width=960,height=600'); }),
      P().boton('🖨 ' + tr('Programa de mano'), '', () => papel(a.id)));
    caja.append(acciones);
    caja.append(el('p', 'pk-nota', tr('Con un proyector: abre la pantalla en otra ventana y llévala allí. Las dos cambian a la vez, así que puedes pasar turnos desde aquí.')));

    const fin = el('div', 'pk-acciones aud-fin');
    fin.append(P().boton('🗑 ' + tr('Borrar'), '', () => { if (!borrarSi()) return; escribir(todas().filter(y => y.id !== a.id)); lista(caja); arriba(caja); }));
    caja.append(fin);
    pintar(); arriba(caja);
    try { volver.firstChild.focus({ preventScroll: true }); } catch (e) {}
  }

  // alumnos y obras que ya están en el cuaderno
  function delCuaderno(nuevo) {
    const el = P().el, l = leer(ALUMNOS), d = el('details', 'aud-cuaderno');
    if (!Array.isArray(l) || !l.length) { d.hidden = true; return d; }
    d.append(el('summary', '', '▾ ' + tr('Añadir del cuaderno')));
    const ac = el('div', 'pk-acciones');
    l.slice().sort((x, y) => String(x.n).localeCompare(String(y.n), LANG, { sensitivity: 'base' })).forEach(al => {
      const obras = (al.o || []).filter(o => o.t);
      (obras.length ? obras : [{ t: '' }]).forEach(o => {
        const b = mio(P().boton('＋ ' + [al.n, o.t].filter(Boolean).join(' · '), '', () => { nuevo({ a: al.n, i: '', o: o.t, au: '', s: 0, m: '' }, false); b.textContent = '✓' + b.textContent.slice(1); }));
        ac.append(b);
      });
    });
    d.append(ac);
    return d;
  }

  // ---------- papel ----------
  const CSS_HOJA = `<style>
.aud-pr{font-size:13pt}.aud-pr h1{text-align:center;font-size:26pt}.aud-pr .aud-cab{text-align:center;margin-bottom:9mm}
.aud-pr .f{display:flex;gap:5mm;padding:2.4mm 0;border-bottom:.2mm solid #aaa;break-inside:avoid}
.aud-pr .h{flex:none;width:17mm;font-variant-numeric:tabular-nums}.aud-pr .q{flex:1;min-width:0;overflow-wrap:anywhere}
.aud-pr .q b,.aud-pr .q div{display:block}.aud-pr .i{flex:none;max-width:45mm;text-align:end}
.aud-pr .d{text-align:center;font-weight:700;padding:3.5mm 0;break-inside:avoid}
</style>`;
  const nombreDe = a => a.n || tr('Audición de alumnos');
  const cabecera = a => [fecha(a.f), a.h ? hora(+a.h.slice(0, 2) * 60 + +a.h.slice(3, 5)) : '', a.l].filter(Boolean).join(' · ');
  const obraDe = x => [x.o, x.au].filter(Boolean).join(' — ');
  // turnos seguidos del mismo alumno e instrumento: un solo nombre con sus obras
  function grupos(a) {
    const h = horas(a).turnos, nom = nombres(a), out = [];
    a.t.forEach((x, i) => {
      const u = out[out.length - 1];
      if (!x.d && u && !u.d && x.a && u.de === x.a && u.i === x.i) u.o.push(obraDe(x));
      else out.push(x.d ? { d: x.x || tr('Descanso'), h: h[i] } : { de: x.a, a: nom(x.a), i: x.i, o: [obraDe(x)], h: h[i] });
    });
    return out;
  }
  function programa(a, op) {
    const h = g => (op.hora && g.h != null ? hora(g.h) : '');
    return CSS_HOJA + `<div class="aud-pr"><h1>${esc(nombreDe(a))}</h1><div class="aud-cab">${esc(cabecera(a))}</div>` + grupos(a).map(g => (g.d
      ? `<div class="d">${esc([g.d, h(g)].filter(Boolean).join(' · '))}</div>`
      : `<div class="f">${op.hora ? `<span class="h">${esc(h(g))}</span>` : ''}<span class="q"><b dir="auto">${esc(g.a)}</b>${g.o.map(o => `<div dir="auto">${esc(o)}</div>`).join('')}</span><span class="i" dir="auto">${esc(g.i)}</span></div>`)).join('') + '</div>';
  }
  function guion(a) {
    const h = horas(a), col = ['', '', 'Nombre del alumno', 'Título de la obra', 'Duración', 'Notas'];
    let n = 0;
    return `<div><h1>${esc(nombreDe(a))}</h1><p>${esc(cabecera(a))}${h.fin != null ? `<br>${esc(tr('Final aproximado'))}: ${esc(hora(Math.ceil(h.fin - 1e-6)))}` : ''}</p><table><thead><tr>${col.map(c => `<th>${esc(tr(c))}</th>`).join('')}</tr></thead><tbody>`
      + a.t.map((x, i) => { const t = h.turnos[i] != null ? esc(hora(h.turnos[i])) : ''; return x.d
        ? `<tr><td>${t}</td><td></td><td colspan="2"><b>${esc(x.x || tr('Descanso'))}</b></td><td>${mmss(x.s)}</td><td></td></tr>`
        : `<tr><td>${t}</td><td>${++n}</td><td><b>${esc(x.a)}</b><br>${esc(x.i)}</td><td>${esc(obraDe(x))}</td><td>${mmss(x.s)}</td><td>${esc(x.m)}</td></tr>`; }).join('') + '</tbody></table></div>';
  }
  const texto = (a, op) => [nombreDe(a), cabecera(a), ''].concat(grupos(a).map(g => (op.hora && g.h != null ? hora(g.h) + '  ' : '') + (g.d ? '— ' + g.d + ' —' : [g.a, g.i, g.o.filter(Boolean).join(' / ')].filter(Boolean).join(' · ')))).join('\n');
  function papel(id) {
    const a = una(id); if (!a || !window.Hoja) return;
    uso('audicion:papel');
    Hoja.abrir({
      titulo: tr('Programa de mano'),
      nota: tr('El guion es para ti: lleva los nombres completos y lo que hay que preparar.'),
      formatos: [{ id: 'programa', nombre: tr('Programa de mano'), html: op => programa(a, op) }, { id: 'guion', nombre: tr('Guion para ti'), html: () => guion(a) }],
      opciones: [{ id: 'hora', nombre: tr('Con la hora aproximada'), valor: true }],
      texto: op => texto(a, op),
      alCerrar: () => { history.replaceState(history.state, '', location.pathname + location.search + '#audicion'); abrir(id); }
    });
  }

  // ---------- pantalla para la sala ----------
  const CSS_PANTALLA = `
.audp{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;background:var(--pk-fondo);color:var(--pk-tinta);font-family:var(--pk-letra);outline:none;
  padding:max(3vh,env(safe-area-inset-top)) max(4vw,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(4vw,env(safe-area-inset-left));overflow:auto}
.audp [hidden]{display:none!important}
.audp-t{margin:0;font-size:clamp(1rem,2.4vmin,2rem);opacity:.75;overflow-wrap:anywhere}
.audp-a{flex:1 0 auto;display:flex;flex-direction:column;justify-content:center;padding:2vh 0;min-width:0}
.audp-e{font-weight:700;color:var(--pk-acento);font-size:clamp(1.1rem,3.6vmin,3rem)}
.audp-n{font:400 clamp(2.6rem,min(12vw,17vh),12rem)/1.08 var(--pk-titulo);overflow-wrap:anywhere}
.audp-o{font-size:clamp(1.3rem,min(4.6vw,6vh),4.4rem);line-height:1.2;overflow-wrap:anywhere}
.audp-i{font-size:clamp(1.05rem,min(3vw,4vh),2.8rem);opacity:.75;overflow-wrap:anywhere}
.audp-l{display:grid;grid-template-columns:1fr 1fr;gap:4vw;border-top:3px solid var(--pk-acento);padding:2.4vh 0}
.audp-l>div{min-width:0}
.audp-l .audp-e{font-size:clamp(1rem,2.8vmin,2.2rem)}
.audp-l .audp-n{font-size:clamp(1.5rem,min(5vw,7vh),5rem)}
.audp-l .audp-i{font-size:clamp(1rem,min(2.2vw,3vh),2rem)}
@media (max-width:560px){.audp-l{grid-template-columns:1fr;gap:12px}}
.audp-m{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;transition:opacity .4s}
.audp [dir=auto]{text-align:left}
[dir=rtl] .audp [dir=auto]{text-align:right}
.audp .pk-b{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 16px;border-radius:999px;cursor:pointer;border:2px solid currentColor;
  background:transparent;color:inherit;font:600 .95rem/1.15 var(--pk-letra)}
.audp .pk-b.pk-fuerte,.audp .pk-b:focus-visible{background:var(--pk-acento);border-color:var(--pk-acento);color:var(--pk-fondo)}
.audp .pk-b:disabled{opacity:.5;cursor:default}
.audp.quieta .audp-m:not(:focus-within){opacity:0}
.audp.quieta{cursor:none}`;
  const posDe = id => { const p = leer(EN_PANTALLA); return p && p.id === id ? p : null; };
  function ponerPos(id, i, t) { try { localStorage.setItem(EN_PANTALLA, JSON.stringify({ id, i, t: t || Date.now() })); } catch (e) {} }
  // al volver a abrirla sigue donde estaba; si ya se había acabado o es de hace horas (un ensayo), desde el principio
  const posicion = a => { const p = posDe(a.id); return p && p.i < a.t.length && Date.now() - p.t < 3 * 3600000 ? p.i : -1; };

  let cerrarPantalla = null;
  function pantalla(id, desdePanel) {
    const p0 = leer(EN_PANTALLA);
    let a = una(id || (p0 && p0.id)) || null;
    if (!a) return;
    if (cerrarPantalla) cerrarPantalla();
    id = a.id;
    const el = P().el, z = el('div', 'audp');
    if (!document.getElementById('audp-css')) { const s = el('style', '', CSS_PANTALLA); s.id = 'audp-css'; document.head.append(s); }
    P().variables(z);
    z.tabIndex = -1; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', tr('Pantalla para la sala'));
    const p1 = posDe(id);
    if (!p1 || (desdePanel && posicion(a) !== p1.i)) ponerPos(id, -1);
    const cab = mio(el('p', 'audp-t')), ahora = el('div', 'audp-a'), luego = el('div', 'audp-l'), mandos = el('div', 'audp-m');
    ahora.setAttribute('aria-live', 'polite');
    const ant = P().boton('‹ ' + tr('Anterior'), '', () => ir(-1)), sig = P().boton(tr('Siguiente') + ' ›', 'pk-fuerte', () => ir(1));
    const completa = P().boton('⛶', '', () => { document.fullscreenElement ? document.exitFullscreen() : z.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }, tr('Pantalla completa'));
    completa.hidden = !z.requestFullscreen;
    mandos.append(ant, sig, completa, P().boton('✕ ' + tr('Cerrar'), '', () => cerrar()));
    z.append(cab, ahora, luego, mandos);

    function pieza(etiqueta, n, o, i) {
      const c = document.createDocumentFragment();
      c.append(el('div', 'audp-e', etiqueta), mio(el('div', 'audp-n', n)));
      if (o) c.append(mio(el('div', 'audp-o', o)));
      if (i) c.append(mio(el('div', 'audp-i', i)));
      return c;
    }
    function pintar() {
      a = una(id);
      if (!a) { cerrar(); return; }
      const p = posDe(id) || { i: -1 }, i = Math.min(p.i, a.t.length), x = a.t[i], nom = nombres(a), quien = y => (y.d ? y.x || tr('Descanso') : nom(y.a) || '—');
      cab.textContent = i < 0 ? '' : nombreDe(a);
      ahora.textContent = ''; luego.textContent = '';
      if (i < 0) { ahora.append(mio(el('div', 'audp-n', nombreDe(a)))); ahora.append(mio(el('div', 'audp-o', cabecera(a)))); }
      else if (!x) ahora.append(el('div', 'audp-n', tr('Gracias por venir')));
      else if (x.d) ahora.append(pieza(tr('Ahora'), quien(x), x.s ? tr('Seguimos a las') + ' ' + reloj(new Date(p.t + x.s * 1000)) : ''));
      else ahora.append(pieza(tr('Ahora'), quien(x), obraDe(x), x.i));
      const s = a.t[i + 1], q = s && a.t.slice(i + 2).find(y => !y.d && y.a !== s.a && !(x && y.a === x.a));
      [[s, 'Siguiente'], [q, 'Que se prepare']].forEach(([y, t]) => { if (y) { const c = el('div'); c.append(pieza(tr(t), quien(y), '', y.d ? '' : [y.o, y.i].filter(Boolean).join(' · '))); luego.append(c); } });
      luego.hidden = !s;
      ant.disabled = i < 0; sig.disabled = !x && i >= 0;
    }
    function ir(d) {
      const p = posDe(id) || { i: -1 }, n = Math.max(-1, Math.min(a.t.length, Math.min(p.i, a.t.length) + d));
      if (n === p.i) return;
      ponerPos(id, n); pintar(); z.scrollTop = 0;
      if (document.activeElement !== z && document.activeElement.disabled) z.focus();
    }
    // los mandos se esconden solos para que en el proyector solo quede la información
    let tQuieta = 0;
    const mueve = () => { z.classList.remove('quieta'); clearTimeout(tQuieta); tQuieta = setTimeout(() => z.classList.add('quieta'), 4000); };
    // teclado o pedal de pasar páginas; en captura para que la app no reaccione a la vez
    function tecla(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const enBoton = e.target.closest && e.target.closest('.audp-m button');
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (!enBoton && (e.key === ' ' || e.key === 'Enter'))) { if (!e.repeat) ir(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { if (!e.repeat) ir(-1); }
      else if (e.key === 'Escape') cerrar();
      else { if (e.key === 'Tab') mueve(); else e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation();
    }
    const foco = e => { if (!z.contains(e.target)) z.focus(); };
    const cambio = e => { if (e.key === EN_PANTALLA || e.key === CLAVE) pintar(); };
    let candado = null;
    const despierta = async () => { try { if (navigator.wakeLock && document.visibilityState === 'visible') { const c = await navigator.wakeLock.request('screen'); if (z.isConnected) candado = c; else c.release(); } } catch (e) {} };
    function cerrar() {
      if (!z.isConnected) return;
      z.remove(); cerrarPantalla = null; clearTimeout(tQuieta);
      removeEventListener('keydown', tecla, true); removeEventListener('storage', cambio); document.removeEventListener('focusin', foco); document.removeEventListener('visibilitychange', despierta);
      if (candado) candado.release().catch(() => {});
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (location.hash === '#audicion-pantalla') history.replaceState(history.state, '', location.pathname + location.search);
    }
    cerrarPantalla = cerrar;
    addEventListener('keydown', tecla, true); addEventListener('storage', cambio); document.addEventListener('focusin', foco); document.addEventListener('visibilitychange', despierta);
    z.addEventListener('pointermove', mueve); z.addEventListener('pointerdown', mueve);
    document.body.append(z);
    pintar(); mueve(); despierta(); z.focus();
    uso('audicion:pantalla');
    if (desdePanel && z.requestFullscreen) z.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }

  // ---------- abrir ----------
  function cargar(src) {
    return new Promise(ok => { const s = document.createElement('script'); s.charset = 'utf-8'; s.src = DIR + src; s.onload = s.onerror = ok; document.head.appendChild(s); });
  }
  async function preparar() {
    await Promise.all([window.PanelKit ? 0 : cargar('panel.js'), window.Hoja ? 0 : cargar('hoja.js')]);
    if (!window.PanelKit) return false;
    await P().textos('audicion-i18n');
    return true;
  }
  async function abrir(id) {
    if (!await preparar() || location.hash !== '#audicion') return;      // se ha ido a otra cosa mientras cargaba
    if (!document.getElementById('audicion-css')) { const s = P().el('style', '', CSS); s.id = 'audicion-css'; document.head.appendChild(s); }
    if (!id) uso('audicion:abrir');
    P().abrir({ hash: '#audicion', titulo: tr('Audición de alumnos'), pintar: c => (id ? ficha(c, id) : lista(c)) });
  }
  window.Audicion = { abrir, pantalla: async id => { if (await preparar()) pantalla(id); } };
  const ruta = () => { if (location.hash === '#audicion') abrir(); else if (location.hash === '#audicion-pantalla') Audicion.pantalla(); else if (cerrarPantalla && location.hash) cerrarPantalla(); };
  addEventListener('hashchange', ruta);
  ruta();
})();
