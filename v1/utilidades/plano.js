/*
 * plano.js — Plano de escenario: dibujarlo, editarlo y sacar de él la lista de canales (nivel 2: utilidades).
 * No guarda nada: recibe los datos y avisa al cambiar. Dibujos propios en SVG. Textos en rider-i18n/ (los carga rider.js).
 *
 * Datos: {ancho, fondo (metros), piezas: [{id, t: tipo, x, y (0-100 del escenario, y=100 junto al público), g (giro en grados),
 *          nom (quién), oir (qué quiere oír, en monitores), can: [{q: nombre, z: 'L'|'1'…, m: conexión, v: 1 si pide 48 V}]}]}
 *   Si a una pieza le falta «can», vale lo normal de su tipo. Los nombres que pone la app se guardan en español y se traducen al pintar.
 *
 * window.Plano:
 *   TIPOS, CONEXIONES, PLANTILLAS
 *   normal(d)            -> datos limpios (lo que llega por un enlace no es de fiar)
 *   svg(d, {sel, editar}) -> dibujo como texto (negro sobre blanco: vale para imprimir)
 *   canales(d)           -> [{n, nombre, m, v, quien, pieza}] en el orden habitual de una mesa: batería, bajo… y voces al final
 *   monitores(d)         -> [{n, t, nom, oir, pieza}]
 *   material(d)          -> [[nombre, cantidad]]   lo que hay que tener: micros, cajas DI, monitores, enchufes…
 *   dePlantilla(id)      -> datos nuevos
 *   imagen(d)            -> Promise<Blob PNG>
 *   editor(caja, {datos, alCambiar(d)})   el editor: arrastrar, tocar para cambiar, teclado (flechas y Supr)
 */
(function () {
  'use strict';
  if (window.Plano) return;
  // «Batería» a secas ya es la del móvil en Directo: en los diccionarios, la que se toca lleva apellido
  const CLAVES = { 'Batería': 'Batería (instrumento)' };
  const tr = s => (window.I18N && I18N.lang !== 'es' && s ? I18N.t(CLAVES[s] || s) : s);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const CONEXIONES = { micro: 'Micro', inal: 'Micro inalámbrico', di: 'Caja DI', linea: 'Línea' };
  const c = (q, m, v, z) => { const o = { q, m }; if (v) o.v = 1; if (z) o.z = z; return o; };

  // o: orden en la mesa (sin él, no es un músico) · x, y: dónde se suele poner · r y w: media altura y media anchura del dibujo (cm; sin w, unos 34) · gira: tiene sentido girarlo
  // d: dibujo en centímetros, con el centro en 0,0
  const TIPOS = {
    voz: { n: 'Voz', o: 90, x: 50, y: 74, r: 42, can: [c('Voz', 'micro')], d: '<path d="M0 14V40M-18 42Q0 32 18 42"/><path d="M-9-16L-5 16H5L9-16Z"/><circle cy="-26" r="14"/><path d="M-13-29H13M-12-21H12" stroke-width="2"/>' },
    palmas: { n: 'Palmas', o: 70, x: 74, y: 52, r: 36, can: [c('Palmas', 'micro', 1)], d: '<g transform="rotate(-16)"><path d="M-22 32V-10Q-22-16-17-16T-12-10V-24Q-12-30-7-30T-2-24V-26Q-2-32 3-32T8-26V-20Q8-26 13-26T18-20V12Q18 32 2 32Z"/><path d="M-12-10V4M-2-24V2M8-20V4" stroke-width="2.5"/></g><path d="M28-30L38-38M32-16L44-18M16-38L18-48"/>' },
    baile: { n: 'Baile', o: 80, x: 50, y: 80, r: 62, w: 80, can: [c('Tarima de baile', 'micro')], d: '<rect x="-80" y="-60" width="160" height="120" rx="3"/><path d="M-80-30H80M-80 0H80M-80 30H80" stroke-width="1.5"/><path d="M-4-22L-10 4L-26 42Q0 52 26 42L10 4L4-22Z"/><path d="M-6-14Q-30-20-22-48M6-14Q30-20 22-48" fill="none"/><circle cy="-34" r="10"/>' },
    guitarra: { n: 'Guitarra', o: 40, x: 32, y: 52, r: 46, can: [c('Guitarra', 'di')], d: '<g transform="rotate(28)"><path d="M0 46C-30 46-30 16-18 9C-26-4-16-16 0-16C16-16 26-4 18 9C30 16 30 46 0 46Z"/><rect x="-4" y="-46" width="8" height="42"/><rect x="-7" y="-56" width="14" height="13" rx="2"/><circle cy="7" r="7"/><path d="M-10 30H10"/></g>' },
    electrica: { n: 'Guitarra eléctrica', o: 45, x: 72, y: 36, r: 46, can: [c('Guitarra eléctrica', 'micro')], d: '<g transform="rotate(28)"><path d="M-6-4C-18-22-28-12-20 6C-32 22-24 46 0 46C24 46 32 22 20 6C28-14 18-20 6-4Z"/><rect x="-4" y="-46" width="8" height="54"/><path d="M-6-58L8-54L5-44H-6Z"/><path d="M-9 18H9M-9 28H9"/></g>' },
    bajo: { n: 'Bajo', o: 30, x: 36, y: 32, r: 50, can: [c('Bajo', 'di')], d: '<g transform="rotate(28)"><path d="M-6 4C-20-16-28-4-20 14C-30 28-22 48 0 48C22 48 30 28 20 14C26-2 18-12 6 4Z"/><rect x="-4" y="-52" width="8" height="66"/><rect x="-6" y="-66" width="12" height="15" rx="2"/><path d="M-10-62H-6M-10-55H-6M6-62H10M6-55H10"/><path d="M-9 28H9"/></g>' },
    contrabajo: { n: 'Contrabajo', o: 31, x: 30, y: 34, r: 60, can: [c('Contrabajo', 'di')], d: '<path d="M0 50C-34 50-32 22-18 14C-22 8-22 4-18 0C-28-14-14-24 0-26C14-24 28-14 18 0C22 4 22 8 18 14C32 22 34 50 0 50Z"/><rect x="-4" y="-56" width="8" height="58"/><circle cy="-60" r="6"/><path d="M-12 10Q-8 16-12 24M12 10Q8 16 12 24" fill="none"/><path d="M0 50V60M-8 20H8"/>' },
    cajon: { n: 'Cajón', o: 20, x: 62, y: 46, r: 36, can: [c('Cajón', 'micro')], d: '<rect x="-24" y="-34" width="48" height="68" rx="3"/><path d="M-24-24H24" stroke-width="2.5"/><circle cy="8" r="11"/><g fill="#000" stroke="none"><circle cx="-18" cy="-29" r="2"/><circle cx="18" cy="-29" r="2"/></g>' },
    percu: { n: 'Percusión', o: 21, x: 76, y: 38, r: 38, w: 46, can: [c('Percusión', 'micro', 0, '1'), c('Percusión', 'micro', 0, '2')], d: '<path d="M-44-24Q-50 12-34 36H-14Q2 12-4-24Z"/><ellipse cx="-24" cy="-24" rx="20" ry="8"/><path d="M8-14Q2 14 14 36H32Q48 14 44-14Z"/><ellipse cx="26" cy="-14" rx="18" ry="7"/>' },
    bateria: { n: 'Batería', o: 10, x: 50, y: 20, r: 66, w: 90, gira: 1, can: [c('Bombo', 'micro'), c('Caja', 'micro'), c('Charles', 'micro', 1), c('Tom', 'micro', 0, '1'), c('Tom', 'micro', 0, '2'), c('Aéreos', 'micro', 1, 'L'), c('Aéreos', 'micro', 1, 'R')],
      d: '<rect x="-28" y="4" width="56" height="50" rx="6"/><path d="M-28 14H28M-28 44H28" stroke-width="2.5"/><circle cx="-22" cy="-8" r="19"/><circle cx="20" cy="-8" r="19"/><circle cx="-50" cy="-32" r="19"/><circle cx="50" cy="-30" r="25"/><circle cx="-74" cy="-14" r="17"/><circle cx="-58" cy="30" r="25"/><circle cx="66" cy="20" r="27"/><g fill="#000" stroke="none"><circle cx="-74" cy="-14" r="3"/><circle cx="-58" cy="30" r="3"/><circle cx="66" cy="20" r="3"/></g><circle cy="-46" r="15"/>' },
    teclado: { n: 'Teclado', o: 50, x: 20, y: 34, r: 20, w: 60, gira: 1, can: [c('Teclado', 'di', 0, 'L'), c('Teclado', 'di', 0, 'R')], d: '<rect x="-60" y="-18" width="120" height="36" rx="4"/><path d="M-54-4H54V18M-54-4V18M-42-4V18M-30-4V18M-18-4V18M-6-4V18M6-4V18M18-4V18M30-4V18M42-4V18" fill="none" stroke-width="2.5"/>' },
    piano: { n: 'Piano', o: 51, x: 18, y: 40, r: 66, w: 60, gira: 1, can: [c('Piano', 'micro', 1, 'L'), c('Piano', 'micro', 1, 'R')], d: '<path d="M-60 62V-30Q-60-64-34-64T-6-30Q0 2 32 6T60 36V62Z"/><path d="M-60 36H60M-46 36V62M-32 36V62M-18 36V62M-4 36V62M10 36V62M24 36V62M38 36V62" stroke-width="2.5"/>' },
    violin: { n: 'Violín', o: 60, x: 26, y: 62, r: 42, can: [c('Violín', 'di')], d: '<g transform="rotate(32)"><path d="M0 40C-24 40-22 20-13 14C-16 10-16 7-13 4C-19-8-10-14 0-15C10-14 19-8 13 4C16 7 16 10 13 14C22 20 24 40 0 40Z"/><rect x="-3" y="-42" width="6" height="42"/><circle cy="-45" r="5"/><path d="M-6 18H6"/></g><path d="M34-40L40 40" stroke-width="3"/>' },
    flauta: { n: 'Flauta', o: 61, x: 24, y: 60, r: 26, w: 54, can: [c('Flauta', 'micro')], d: '<g transform="rotate(-22)"><rect x="-54" y="-5" width="108" height="10" rx="3"/><path d="M-34-9V9M20-9V9" stroke-width="3"/><g fill="#000" stroke="none"><circle cx="-43" r="3"/><circle cx="-12" r="3"/><circle cx="-2" r="3"/><circle cx="8" r="3"/><circle cx="32" r="3"/><circle cx="42" r="3"/></g></g>' },
    saxo: { n: 'Saxo', o: 62, x: 26, y: 58, r: 46, can: [c('Saxo', 'micro')], d: '<path d="M-28-42L-12-46L-2 22Q2 34 10 24L16-6L40-14L30 30Q20 50 0 46Q-14 42-16 26L-22-34L-28-34Z"/><g fill="#000" stroke="none"><circle cx="-13" cy="-24" r="3"/><circle cx="-11" cy="-10" r="3"/><circle cx="-9" cy="4" r="3"/></g>' },
    trompeta: { n: 'Trompeta', o: 63, x: 28, y: 56, r: 26, w: 54, can: [c('Trompeta', 'micro')], d: '<path d="M-54-10H18Q38-10 52-26V18Q38 2 18 2H-54Z"/><rect x="-26" y="2" width="38" height="16" rx="8" fill="none"/><path d="M-18-10V-22M-7-10V-22M4-10V-22M-54-16V8"/>' },
    acordeon: { n: 'Acordeón', o: 64, x: 74, y: 58, r: 34, w: 46, can: [c('Acordeón', 'micro', 0, 'L'), c('Acordeón', 'micro', 0, 'R')], d: '<path d="M-22-30L-14-24L-6-30L2-24L10-30L18-24V24L10 30L2 24L-6 30L-14 24L-22 30Z"/><path d="M-14-24V24M-6-30V30M2-24V24M10-30V30" stroke-width="2.5"/><rect x="-46" y="-32" width="24" height="64" rx="4"/><rect x="18" y="-32" width="28" height="64" rx="4"/><path d="M34-32V32M34-18H46M34-4H46M34 10H46" stroke-width="2.5"/>' },
    ordenador: { n: 'Ordenador', o: 85, x: 84, y: 22, r: 28, w: 42, can: [c('Ordenador', 'di', 0, 'L'), c('Ordenador', 'di', 0, 'R')], d: '<rect x="-32" y="-28" width="64" height="42" rx="4"/><path d="M-42 26L-34 14H34L42 26Z"/><path d="M-20-2V-12M-10 4V-18M0 0V-10M10 4V-20M20-2V-12"/>' },
    otro: { n: 'Otro instrumento', o: 65, x: 62, y: 62, r: 34, can: [c('Otro instrumento', 'micro')], d: '<path d="M-10 22V-32L26-38V14" fill="none"/><path d="M-10-20L26-26"/><ellipse cx="-19" cy="23" rx="11" ry="8" fill="#000"/><ellipse cx="17" cy="15" rx="11" ry="8" fill="#000"/>' },
    monitor: { n: 'Monitor', x: 50, y: 92, r: 20, w: 36, gira: 1, d: '<path d="M-36 18L-24-18H24L36 18Z"/><circle cx="-8" cy="1" r="11"/><path d="M12-6H22M11 6H25" stroke-width="3"/>' },
    oido: { n: 'Monitor de oído', x: 60, y: 90, r: 28, d: '<path d="M-26 6Q-28-28 0-28T26 6" fill="none"/><rect x="-34" y="2" width="15" height="26" rx="6"/><rect x="19" y="2" width="15" height="26" rx="6"/>' },
    ampli: { n: 'Amplificador', x: 78, y: 18, r: 30, gira: 1, d: '<rect x="-34" y="-30" width="68" height="60" rx="4"/><path d="M-34-14H34"/><circle cy="8" r="15"/><g fill="#000" stroke="none"><circle cx="-20" cy="-22" r="3"/><circle cx="-8" cy="-22" r="3"/><circle cx="4" cy="-22" r="3"/></g>' },
    enchufe: { n: 'Enchufe', x: 14, y: 14, r: 20, d: '<rect x="-20" y="-20" width="40" height="40" rx="7"/><path d="M4-14L-9 3H0L-4 14L9-3H0Z" fill="#000" stroke-width="1"/>' },
    silla: { n: 'Silla', x: 42, y: 46, r: 24, gira: 1, d: '<rect x="-19" y="-12" width="38" height="34" rx="5"/><path d="M-22-20Q0-28 22-20" stroke-width="7" fill="none"/>' },
    atril: { n: 'Atril', x: 42, y: 66, r: 32, d: '<path d="M0 4V24M0 20L-16 32M0 20L16 32" fill="none"/><path d="M-28-30H28L32 4H-32Z"/><path d="M-16-20H16M-17-10H17" stroke-width="2.5"/>' },
    tarima: { n: 'Tarima elevada', x: 50, y: 24, r: 104, w: 150, gira: 1, bajo: 1, d: '<rect x="-150" y="-100" width="300" height="200" stroke-dasharray="14 8" fill="#ececec"/>' }
  };
  // [tipo, x, y, giro, quién oye…]
  const PLANTILLAS = [
    { id: 'duo', n: ['Guitarra', 'Voz'], ancho: 6, fondo: 4, p: [['guitarra', 34, 52], ['voz', 64, 52], ['monitor', 34, 88], ['monitor', 64, 88], ['enchufe', 12, 40]] },
    { id: 'flamenco', n: 'Cuadro flamenco', ancho: 8, fondo: 6, p: [['guitarra', 24, 30], ['voz', 42, 28], ['cajon', 60, 30], ['palmas', 78, 30], ['baile', 50, 68], ['monitor', 24, 54], ['monitor', 78, 54], ['monitor', 26, 92], ['monitor', 74, 92], ['enchufe', 8, 24]] },
    { id: 'grupo', n: 'Grupo', ancho: 8, fondo: 6, p: [['bateria', 50, 18], ['bajo', 24, 34], ['teclado', 12, 58], ['electrica', 76, 36], ['voz', 50, 64], ['monitor', 50, 92], ['monitor', 24, 60], ['monitor', 78, 64], ['monitor', 74, 14, 270], ['enchufe', 32, 12], ['enchufe', 90, 20]] },
    { id: 'vacio', n: 'Vacío', ancho: 8, fondo: 5, p: [] }
  ];
  const MAX = 80, MAXCAN = 16;
  const id = () => Math.random().toString(36).slice(2, 8);
  const num = (v, a, b, def) => { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(b, v)) : def; };
  const txt = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');

  function normal(d) {
    d = d && typeof d === 'object' ? d : {};
    const vistos = {};
    return {
      ancho: num(d.ancho || 8, 2, 40, 8), fondo: num(d.fondo || 5, 2, 30, 5),
      piezas: (Array.isArray(d.piezas) ? d.piezas : []).filter(p => p && Object.prototype.hasOwnProperty.call(TIPOS, p.t)).slice(0, MAX).map(p => {
        const o = { id: typeof p.id === 'string' && /^\w{1,16}$/.test(p.id) && !vistos[p.id] ? p.id : id(), t: p.t, x: num(p.x, 0, 100, 50), y: num(p.y, 0, 100, 50) };
        vistos[o.id] = 1;
        if (p.g) o.g = Math.round(num(p.g, 0, 359, 0));
        if (p.nom) o.nom = txt(p.nom, 60);
        if (p.oir) o.oir = txt(p.oir, 120);
        if (Array.isArray(p.can)) o.can = p.can.filter(x => x && typeof x === 'object').slice(0, MAXCAN).map(x => c(txt(x.q, 60), Object.prototype.hasOwnProperty.call(CONEXIONES, x.m) ? x.m : 'micro', x.v, txt(x.z, 3)));
        return o;
      })
    };
  }
  const deLaPieza = p => p.can || TIPOS[p.t].can || [];
  const nombreCanal = x => tr(x.q) + (x.z ? ' ' + x.z : '');
  const esMonitor = p => p.t === 'monitor' || p.t === 'oido';
  const porSitio = (a, b) => a.x - b.x || a.y - b.y;

  function canales(d) {
    const out = [];
    d.piezas.slice().sort((a, b) => (TIPOS[a.t].o || 99) - (TIPOS[b.t].o || 99) || porSitio(a, b))
      .forEach(p => deLaPieza(p).forEach(x => out.push({ n: out.length + 1, nombre: nombreCanal(x), m: x.m, v: !!x.v, quien: p.nom || '', pieza: p.id })));
    return out;
  }
  const monitores = d => d.piezas.filter(esMonitor).sort(porSitio).map((p, i) => ({ n: i + 1, t: p.t, nom: p.nom || '', oir: p.oir || '', pieza: p.id }));
  function material(d) {
    const l = canales(d), out = [];
    const pon = (n, cuantos) => { if (cuantos) out.push([tr(n), cuantos]); };
    Object.keys(CONEXIONES).forEach(m => pon(CONEXIONES[m], l.filter(x => x.m === m).length));
    pon('Canales con 48 V', l.filter(x => x.v).length);
    ['monitor', 'oido', 'ampli', 'enchufe', 'silla', 'atril', 'tarima'].forEach(t => pon(TIPOS[t].n, d.piezas.filter(p => p.t === t).length));
    return out;
  }
  function dePlantilla(cual) {
    const t = PLANTILLAS.find(x => x.id === cual) || PLANTILLAS[PLANTILLAS.length - 1];
    return normal({ ancho: t.ancho, fondo: t.fondo, piezas: t.p.map(p => ({ t: p[0], x: p[1], y: p[2], g: p[3] })) });
  }

  // ---------- dibujo ----------
  const MARGEN = 45, PIE = 70;                                       // cm alrededor; abajo va «Público»
  const escala = d => Math.max(1, Math.min(2.2, d.ancho / 8));       // en un escenario grande, dibujos y letra más grandes: que se lean
  const sitio = (d, p) => [p.x / 100 * d.ancho * 100, p.y / 100 * d.fondo * 100];
  const rangos = ns => (ns.length < 2 ? String(ns[0]) : ns[0] + '–' + ns[ns.length - 1]);
  const corta = (s, n) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s);

  function svg(d, op) {
    op = op || {};
    const W = d.ancho * 100, H = d.fondo * 100, e = escala(d), nums = {};
    canales(d).forEach(x => (nums[x.pieza] = nums[x.pieza] || []).push(x.n));
    monitores(d).forEach(x => { nums[x.pieza] = ['M' + x.n]; });
    let malla = '';
    for (let x = 100; x < W; x += 100) malla += `M${x} 0V${H}`;
    for (let y = 100; y < H; y += 100) malla += `M0 ${y}H${W}`;
    const letra = 25 * e;
    const encima = [];
    const pieza = p => {
      const t = TIPOS[p.t], [x, y] = sitio(d, p), ns = nums[p.id], r = t.r * e;
      const lineas = t.n && !['silla', 'atril', 'enchufe', 'tarima'].includes(p.t) ? [esMonitor(p) ? '' : tr(t.n), p.nom] : [p.nom];
      const rot = lineas.filter(Boolean).map((s, i) => `<text y="${(i + 1) * letra * 1.02}" ${s === p.nom ? 'font-weight="700"' : ''}>${esc(corta(s, 18))}</text>`).join('');
      const num = ns ? rangos(ns) : '', an = (num.length * 13 + 16) * e;
      const lado = p.t === 'tarima' ? 0 : r;
      const dibujo = `<g class="pl-p${op.sel === p.id ? ' pl-sel' : ''}" data-id="${p.id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"${op.editar ? ` tabindex="0" role="button" aria-pressed="${op.sel === p.id}" aria-label="${esc([tr(t.n), p.nom].filter(Boolean).join(', '))}"` : ''}>`
        + (op.editar && p.t !== 'tarima' ? `<circle r="${Math.max(r, 46 * e)}" fill="transparent" stroke="none"/>` : '')
        + (op.sel === p.id ? `<circle class="pl-aro" r="${(p.t === 'tarima' ? 60 : t.r + 14) * e}"/>` : '')
        + `<g transform="scale(${e})${p.g ? ` rotate(${p.g})` : ''}" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${t.d}</g></g>`;
      encima.push(`<g data-de="${p.id}" pointer-events="none" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">`
        + (rot ? `<g transform="translate(0 ${lado + 3 * e})" font-size="${letra}" text-anchor="middle" fill="#000" stroke="#fff" stroke-width="${6 * e}" stroke-linejoin="round" paint-order="stroke">${rot}</g>` : '')
        + (num ? `<g transform="translate(${Math.min(62, t.w || 34) * e} ${-r})"><rect x="${-an / 2}" y="${-15 * e}" width="${an}" height="${30 * e}" rx="${15 * e}" fill="${esMonitor(p) ? '#fff' : '#000'}" stroke="#000" stroke-width="${2.5 * e}"/><text y="${8 * e}" font-size="${22 * e}" font-weight="700" text-anchor="middle" fill="${esMonitor(p) ? '#000' : '#fff'}">${num}</text></g>` : '')
        + '</g>');
      return dibujo;
    };
    const orden = d.piezas.filter(p => TIPOS[p.t].bajo).concat(d.piezas.filter(p => p.t === 'baile'), d.piezas.filter(p => !TIPOS[p.t].bajo && p.t !== 'baile'));
    const vw = W + MARGEN * 2, vh = H + MARGEN + PIE * e;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="pl-svg" translate="no" direction="ltr" viewBox="${-MARGEN} ${-MARGEN} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Figtree, system-ui, -apple-system, 'Noto Sans', sans-serif"${op.editar ? '' : ` role="img" aria-label="${esc(tr('Plano de escenario'))}"`}>`
      + `<rect x="${-MARGEN}" y="${-MARGEN}" width="${vw}" height="${vh}" fill="#fff"/><path d="${malla}" stroke="#ddd" stroke-width="2" fill="none"/>`
      + `<rect width="${W}" height="${H}" fill="none" stroke="#000" stroke-width="5"/>`
      + `<text x="0" y="-12" font-size="22" fill="#555">${d.ancho} × ${d.fondo} m</text>`
      + `<text x="${W / 2}" y="${H + 46 * e}" font-size="${28 * e}" font-weight="700" text-anchor="middle" letter-spacing="2">▼ ${esc(tr('Público'))} ▼</text>`
      + orden.map(pieza).join('') + encima.join('') + '</svg>';
  }

  // El icono de la app y el sello (marca.js), en la franja blanca de arriba para no tapar el plano. Sin ellos la imagen vale igual
  async function marca(g, ancho, franja) {
    try {
      if (!window.Marca) await new Promise((ok, mal) => {
        const s = document.createElement('script'); s.charset = 'utf-8'; s.src = '/musica-comun/v1/base/marca.js';
        s.onload = ok; s.onerror = () => mal(new Error('marca.js')); document.head.appendChild(s);
      });
      const m = await window.Marca.crear(), alto = Math.round(franja * 0.84);
      m.pintar(g, ancho - franja - m.ancho * alto, franja * 0.06, alto);
    } catch (e) { console.warn('marca', e); }
  }

  async function imagen(d) {
    const s = svg(d), m = s.match(/width="([\d.]+)" height="([\d.]+)"/), k = 1800 / Number(m[1]);
    const im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    await new Promise((ok, mal) => { im.onload = ok; im.onerror = mal; });
    const cv = document.createElement('canvas');
    const franja = Math.max(MARGEN * k, 84), baja = Math.round(franja - MARGEN * k);   // en un escenario ancho, sitio de más arriba para la marca
    cv.width = 1800; cv.height = Math.round(Number(m[2]) * k);
    const alto = cv.height; cv.height += baja;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, baja, cv.width, alto);
    await marca(g, cv.width, franja);
    return new Promise((ok, mal) => cv.toBlob(b => (b ? ok(b) : mal(new Error('imagen'))), 'image/png'));
  }

  // ---------- editor ----------
  const CSS = `
.pl-marco{direction:ltr;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 6px 24px rgba(0,0,0,.35);margin:12px 0}
.pl-marco .pl-svg{display:block;width:100%;height:auto;user-select:none;-webkit-user-select:none}
@media(min-height:700px){.pl-marco{position:sticky;top:var(--pl-arriba,0);z-index:1}.pl-marco .pl-svg{max-height:42vh}}
.pl-marco .pl-p{cursor:grab;touch-action:none;outline:none}
.pl-marco .pl-p.pl-mueve{cursor:grabbing;opacity:.75}
.pl-aro{fill:rgba(255,176,32,.28);stroke:#d97a00;stroke-width:5;stroke-dasharray:12 7}
.pl-marco .pl-p:focus-visible .pl-aro{stroke-dasharray:none;stroke-width:8}
.pl-paleta{display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:6px;margin:8px 0 14px}
.pl-paleta button{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;min-height:78px;padding:6px 3px;border:1px solid color-mix(in srgb,currentColor 30%,transparent);
  border-radius:12px;background:transparent;color:inherit;font-size:.72rem;line-height:1.15;font-weight:600;cursor:pointer;overflow-wrap:anywhere}
.pl-paleta button:hover,.pl-paleta button:focus-visible{border-color:var(--pk-acento)}
.pl-paleta svg{width:42px;height:42px;flex:none;background:#fff;border-radius:8px}
.pl-ficha{margin:12px 0;padding:12px 14px;border:2px solid var(--pk-acento);border-radius:14px}
.pl-ficha h3{margin:0 0 8px}
.pl label{display:flex;flex-direction:column;gap:3px;font-size:.88rem;flex:1 1 150px;min-width:0}
.pl input:not([type=checkbox]),.pl select{width:100%;min-height:44px;font-size:1rem}
.pl-fila{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}
.pl-can{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto auto;gap:6px;align-items:center;margin:6px 0}
.pl-can label{flex-direction:row;align-items:center;white-space:nowrap;min-height:44px}
.pl-can input[type=checkbox]{width:22px;height:22px}
.pl-can .pk-b{padding:0}
.pl-sub{margin:12px 0 4px;font-weight:700}
@media(max-width:480px){.pl-can{grid-template-columns:minmax(0,1fr) auto auto;border-top:1px solid color-mix(in srgb,currentColor 20%,transparent);padding-top:6px}.pl-can input:not([type=checkbox]){grid-column:1/-1}}`;

  function editor(caja, o) {
    const P = window.PanelKit, B = (t, cl, f, ti) => P.boton(tr(t), cl, f, ti && tr(ti));
    if (!document.getElementById('plano-css')) { const s = P.el('style'); s.id = 'plano-css'; s.textContent = CSS; document.head.appendChild(s); }
    let d = o.datos, sel = null, grupo = '';
    const pila = [];
    const raiz = P.el('div', 'pl'), marco = P.el('div', 'pl-marco'), barra = P.el('div', 'pk-acciones'), ficha = P.el('div', 'pl-ficha');
    const bDes = B('Deshacer', '', () => { if (!pila.length) return; d = normal(JSON.parse(pila.pop())); grupo = ''; if (!pieza()) sel = null; cambia(); medidas(); pintarFicha(); });
    const pieza = () => d.piezas.find(p => p.id === sel);
    // «marca» junta en un solo paso de Deshacer lo que se escribe seguido en la misma casilla
    const antes = marca => { if (marca && marca === grupo) return; grupo = marca || ''; pila.push(JSON.stringify(d)); if (pila.length > 60) pila.shift(); };
    function dibujar() {
      const foco = marco.contains(document.activeElement);
      marco.innerHTML = svg(d, { sel, editar: true });
      if (foco && sel) { const g = marco.querySelector(`[data-id="${sel}"]`); if (g) g.focus({ preventScroll: true }); }
      bDes.disabled = !pila.length;
    }
    function cambia() { dibujar(); o.alCambiar(d); }
    function elegir(x) { if (sel === x) return; sel = x; grupo = ''; dibujar(); pintarFicha(); }
    const bulto = t => [Math.max(TIPOS[t].w || 0, 46), Math.max(TIPOS[t].r, 30) + 14];      // el 14, para el nombre de debajo
    const libre = (t, x, y) => d.piezas.every(p => {
      const a = bulto(t), b = bulto(p.t), e = escala(d);
      return TIPOS[p.t].bajo || Math.abs(p.x - x) * d.ancho >= (a[0] + b[0]) * e || Math.abs(p.y - y) * d.fondo >= (a[1] + b[1]) * e;
    });
    // el hueco libre más cercano a donde se suele poner
    function hueco(t, x0, y0) {
      let mejor = null, dm = Infinity;
      for (let y = 8; y <= 92; y += 4) for (let x = 6; x <= 94; x += 4) {
        const dd = Math.hypot((x - x0) * d.ancho, (y - y0) * d.fondo);
        if (dd < dm && libre(t, x, y)) { dm = dd; mejor = [x, y]; }
      }
      return libre(t, x0, y0) ? [x0, y0] : mejor || [x0, y0];
    }
    function meter(p) {
      if (d.piezas.length >= MAX) return;
      antes(); d.piezas.push(p); sel = p.id; cambia(); pintarFicha();
    }
    function poner(t) {
      const T = TIPOS[t], q = pieza();
      let x0 = T.x, y0 = T.y;
      // un monitor, delante del músico elegido
      if (q && TIPOS[q.t].o && (t === 'monitor' || t === 'atril')) { x0 = q.x; y0 = Math.min(92, q.y + (t === 'monitor' ? 130 : 110) * escala(d) / d.fondo); }
      const [x, y] = T.bajo ? [x0, y0] : hueco(t, x0, y0);
      meter({ id: id(), t, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
    const quitar = () => { if (!pieza()) return; antes(); d.piezas = d.piezas.filter(p => p.id !== sel); sel = null; cambia(); pintarFicha(); };
    const girar = () => { const p = pieza(); if (!p) return; antes(); p.g = ((p.g || 0) + 45) % 360; if (!p.g) delete p.g; cambia(); };

    // que lo que se elige o se escribe no quede tapado por el escenario, que va fijo arriba
    let rollo = null;
    function acomodar() {
      const cab = rollo && rollo.querySelector('.pk-cab'); if (!cab) return;
      const y = cab.offsetHeight + 6;
      raiz.style.setProperty('--pl-arriba', y + 'px');
      rollo.style.scrollPaddingTop = (getComputedStyle(marco).position === 'sticky' ? y + marco.offsetHeight : y) + 10 + 'px';
    }
    function verFicha() { acomodar(); if (!ficha.hidden) ficha.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

    function campo(nombre, valor, alEscribir, max) {
      const l = P.el('label', '', nombre), i = P.el('input');
      i.value = valor || ''; i.maxLength = max || 60; i.autocomplete = 'off'; i.setAttribute('translate', 'no');
      i.oninput = () => alEscribir(i.value);
      l.append(i); return l;
    }
    function pintarFicha() {
      const p = pieza();
      ficha.hidden = !p; ficha.textContent = '';
      if (!p) return;
      const T = TIPOS[p.t], fila = P.el('div', 'pl-fila'), ac = P.el('div', 'pk-acciones');
      const pon = k => v => { antes(p.id + k); if (v) p[k] = v; else delete p[k]; cambia(); };
      ficha.append(P.el('h3', '', tr(T.n)));
      fila.append(campo(tr(esMonitor(p) ? 'Para quién' : 'Nombre'), p.nom, pon('nom')));
      if (esMonitor(p)) fila.append(campo(tr('Qué quiere oír'), p.oir, pon('oir'), 120));
      ficha.append(fila);
      if (T.can || p.can) {
        ficha.append(P.el('p', 'pl-sub', tr('Canales')));
        // al tocar un canal, la pieza deja de usar los de su tipo y guarda los suyos
        const tocar = marca => { antes(marca); if (!p.can) p.can = JSON.parse(JSON.stringify(deLaPieza(p))); return p.can; };
        deLaPieza(p).forEach((x, i) => {
          const f = P.el('div', 'pl-can'), q = P.el('input'), m = P.el('select'), v = P.el('label'), vi = P.el('input');
          q.value = nombreCanal(x); q.maxLength = 60; q.setAttribute('translate', 'no'); q.setAttribute('aria-label', tr('Canal'));
          q.oninput = () => { const y = tocar(p.id + 'q' + i)[i]; y.q = q.value; delete y.z; cambia(); };
          Object.keys(CONEXIONES).forEach(k => { const op = P.el('option', '', tr(CONEXIONES[k])); op.value = k; m.append(op); });
          m.value = x.m; m.setAttribute('aria-label', tr('Conexión'));
          m.onchange = () => { tocar()[i].m = m.value; cambia(); };
          vi.type = 'checkbox'; vi.checked = !!x.v; vi.onchange = () => { const y = tocar()[i]; if (vi.checked) y.v = 1; else delete y.v; cambia(); };
          v.append(vi, P.el('span', '', '48 V'));
          f.append(q, m, v, B('×', '', () => { tocar().splice(i, 1); cambia(); pintarFicha(); }, 'Quitar'));
          ficha.append(f);
        });
        if (deLaPieza(p).length < MAXCAN) ficha.append(B('＋ ' + tr('Añadir canal'), '', () => { tocar().push(c('Voz', 'micro')); cambia(); pintarFicha(); }));
      }
      if (T.gira) ac.append(B('Girar', '', girar));
      ac.append(B('Duplicar', '', () => {
        const [x, y] = hueco(p.t, Math.min(94, p.x + 8), p.y);
        const n = Object.assign(JSON.parse(JSON.stringify(p)), { id: id(), x, y });
        delete n.nom; meter(n);
      }), B('Quitar', '', quitar));
      ficha.append(ac);
    }

    // arrastrar con ratón o dedo; un toque sin mover solo elige
    let arr = null;
    marco.addEventListener('pointerdown', e => {
      const g = e.target.closest('.pl-p');
      if (!g) { elegir(null); return; }
      if (e.button || arr) return;
      const p = d.piezas.find(x => x.id === g.dataset.id), porCm = 1 / marco.firstElementChild.getScreenCTM().a;
      elegir(p.id);
      arr = { p, x: e.clientX, y: e.clientY, x0: p.x, y0: p.y, kx: porCm / d.ancho, ky: porCm / d.fondo, mueve: false, puntero: e.pointerId };
      marco.setPointerCapture(e.pointerId);
    });
    marco.addEventListener('pointermove', e => {
      if (!arr || e.pointerId !== arr.puntero) return;
      const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
      if (!arr.mueve) { if (Math.hypot(dx, dy) < 5) return; arr.mueve = true; antes(); }
      arr.p.x = num(Math.round((arr.x0 + dx * arr.kx) * 10) / 10, 0, 100, 50);
      arr.p.y = num(Math.round((arr.y0 + dy * arr.ky) * 10) / 10, 0, 100, 50);
      const [x, y] = sitio(d, arr.p);
      marco.querySelectorAll(`[data-id="${arr.p.id}"],[data-de="${arr.p.id}"]`).forEach(g => { g.classList.add('pl-mueve'); g.setAttribute('transform', `translate(${x} ${y})`); });
    });
    const soltar = e => { if (!arr || e.pointerId !== arr.puntero) return; const m = arr.mueve; arr = null; if (m) cambia(); else if (e.type === 'pointerup') verFicha(); };
    marco.addEventListener('pointerup', soltar);
    marco.addEventListener('pointercancel', soltar);
    // en iPhone, que arrastrar una pieza no mueva la página
    marco.addEventListener('touchstart', e => { if (e.target.closest && e.target.closest('.pl-p')) e.preventDefault(); }, { passive: false });
    marco.addEventListener('focusin', e => { const g = e.target.closest('.pl-p'); if (g && !arr) elegir(g.dataset.id); });
    marco.addEventListener('keydown', e => {
      const p = pieza(), paso = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!p) return;
      if (paso) { e.preventDefault(); antes(p.id + 'xy'); p.x = num(p.x + paso[0] * 2, 0, 100, 50); p.y = num(p.y + paso[1] * 2, 0, 100, 50); cambia(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); quitar(); }
    });

    const tam = P.el('div', 'pl-fila');
    function medidas() {
      tam.textContent = '';
      [['ancho', 'Ancho del escenario (m)', 40], ['fondo', 'Fondo del escenario (m)', 30]].forEach(([k, n, max]) => {
        const l = campo(tr(n), String(d[k]), v => { const x = parseFloat(String(v).replace(',', '.')); if (!(x >= 2 && x <= max)) return; antes(k); d[k] = Math.round(x * 10) / 10; cambia(); });
        l.querySelector('input').inputMode = 'decimal'; tam.append(l);
      });
    }
    const paleta = (titulo, filtro) => {
      const z = P.el('div', 'pl-paleta');
      Object.keys(TIPOS).filter(filtro).forEach(t => {
        const T = TIPOS[t], b = P.el('button'), r = Math.max(T.r, T.w || 0, 46) + 6;
        b.type = 'button';
        b.innerHTML = `<svg viewBox="${-r} ${-r} ${2 * r} ${2 * r}" aria-hidden="true" fill="#fff" stroke="#000" stroke-width="${r / 13}" stroke-linejoin="round" stroke-linecap="round">${T.d}</svg>`;
        b.append(P.el('span', '', tr(T.n)));
        b.onclick = () => {                                         // la ficha sale más arriba: que la lista no salte bajo el dedo
          const y = b.getBoundingClientRect().top;
          poner(t);
          if (rollo) rollo.scrollTop += b.getBoundingClientRect().top - y;
        };
        z.append(b);
      });
      return [P.el('p', 'pl-sub', tr(titulo)), z];
    };
    barra.append(bDes);
    raiz.append(P.el('p', 'pk-nota', tr('Toca un dibujo de abajo para ponerlo en el escenario. Arrástralo a su sitio y tócalo para cambiarlo.')), marco, ficha, barra,
      ...paleta('Músicos e instrumentos', t => TIPOS[t].o), ...paleta('Material', t => !TIPOS[t].o), tam);
    caja.append(raiz);
    medidas(); dibujar(); pintarFicha();
    // el escenario se queda a la vista, debajo de la cabecera del panel, mientras se busca abajo qué poner
    rollo = raiz.closest('.pk');
    if (rollo) { rollo.style.overflowAnchor = 'none'; requestAnimationFrame(acomodar); }
  }

  window.Plano = { TIPOS, CONEXIONES, PLANTILLAS, normal, svg, canales, monitores, material, dePlantilla, imagen, editor };
})();
