/*
 * diario-ver.js — «Mi práctica»: la página del diario de práctica (nivel 1). La carga diario.js al abrir
 * #mi-practica; usa panel.js y los datos de Diario. Textos en diario-i18n/.
 */
(function () {
  'use strict';
  if (window.DiarioVer) return;
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const METAS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
  const APPS = {
    'metronomo-flamenco': ['🪘', 'Metrónomo flamenco'], 'metronomo-latino': ['🪇', 'Metrónomo latino'],
    'metronomo-cancion-autor': ['🎸', 'Metrónomo de canción de autor'], 'metronomo-estilos': ['🥁', 'Metrónomo de estilos'],
    afina: ['🎚️', 'Afina'], practica: ['🎧', 'Practica'], directo: ['🎤', 'Directo'], aprende: ['📖', 'Aprende']
  };
  const nombreApp = a => { const x = APPS[a]; return x ? (/^metronomo/.test(a) ? tr(x[1]) : x[1]) : a; };

  // fechas y unidades en el idioma de la app, sin traducirlas a mano
  const intl = (C, o) => { try { return new C(LANG, o); } catch (e) { return new C('es', o); } };
  const fMin = intl(Intl.NumberFormat, { style: 'unit', unit: 'minute', unitDisplay: 'short' });
  const fHora = intl(Intl.NumberFormat, { style: 'unit', unit: 'hour', unitDisplay: 'short' });
  const fDias = intl(Intl.NumberFormat, { style: 'unit', unit: 'day', unitDisplay: 'long' });
  const fRel = intl(Intl.RelativeTimeFormat, { numeric: 'auto' });
  const fSem = intl(Intl.DateTimeFormat, { weekday: 'narrow' }), fMes = intl(Intl.DateTimeFormat, { month: 'long', year: 'numeric' });
  const fLargo = intl(Intl.DateTimeFormat, { weekday: 'long', day: 'numeric', month: 'long' });
  const fCorto = intl(Intl.DateTimeFormat, { day: 'numeric', month: 'short', year: 'numeric' });
  const mayus = s => s.charAt(0).toLocaleUpperCase(LANG) + s.slice(1);
  function tiempo(seg) {
    const m = seg > 0 ? Math.max(1, Math.round(seg / 60)) : 0;
    return m < 60 ? fMin.format(m) : fHora.format(Math.floor(m / 60)) + (m % 60 ? ' ' + fMin.format(m % 60) : '');
  }

  const CSS = `
.di-cifras{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:16px 0 0}
.di-cifras>div{padding:14px;border-radius:16px;background:color-mix(in srgb,var(--pk-acento) 13%,transparent)}
.di-cifras small{display:block;opacity:.8}
.di-cifras b{display:block;font:400 1.7rem/1.2 var(--pk-titulo);font-variant-numeric:tabular-nums}
.di-barra{height:8px;border-radius:9px;margin-top:8px;background:color-mix(in srgb,currentColor 15%,transparent);overflow:hidden}
.di-barra i{display:block;height:100%;background:var(--pk-acento);border-radius:9px}
@media (max-width:520px){.di-cifras{grid-template-columns:1fr 1fr}.di-cifras>:first-child{grid-column:1/-1}}
.di-meta{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0 0}
.di-semana{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center;font-size:.82rem;font-variant-numeric:tabular-nums}
.di-semana .di-hueco{height:96px;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid color-mix(in srgb,currentColor 30%,transparent)}
.di-semana .di-hueco i{display:block;width:min(30px,70%);border-radius:5px 5px 0 0;background:color-mix(in srgb,var(--pk-acento) 50%,var(--pk-fondo))}
.di-semana .di-ok i{background:var(--pk-acento)}
.di-semana .di-hoy{font-weight:700}
.di-mes-cab{display:flex;align-items:center;gap:8px;margin-top:26px}
.di-mes-cab h3{flex:1;margin:0;text-align:center}
.di-mes{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;margin-top:8px;font-size:.88rem;font-variant-numeric:tabular-nums}
.di-mes span{opacity:.7;font-size:.8rem}
.di-mes div{aspect-ratio:1.25;display:grid;place-items:center;border-radius:9px}
.di-mes .di-algo{background:color-mix(in srgb,var(--pk-acento) 28%,transparent)}
.di-mes .di-ok{background:var(--pk-acento);color:var(--pk-fondo);font-weight:700}
.di-mes .di-hoy{outline:2px solid currentColor;outline-offset:-2px}
.di-lista{list-style:none;margin:0;padding:0}
.di-lista li{display:flex;align-items:baseline;gap:10px;padding:8px 0;border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.di-lista li>:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.di-lista li>:last-child{font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:700}
.di-lista .di-de{padding-inline-start:26px;font-size:.93rem}
.di-lista .di-de>:last-child{font-weight:400}
.di-lista small{opacity:.75}`;

  const P = () => window.PanelKit, dia = f => Diario.dia(f);
  const totalDe = d => Object.values(d || {}).reduce((s, a) => s + (a.s || 0), 0);
  const mas = (f, n) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);   // por días de calendario (cambios de hora)

  function racha(x) {
    let f = new Date(), n = 0;
    if (totalDe(x.d[dia(f)]) < 60) f = mas(f, -1);     // hoy aún no: la racha sigue viva
    while (totalDe(x.d[dia(f)]) >= 60) { n++; f = mas(f, -1); }
    return n;
  }
  function primerDia() {   // 1 = lunes … 7 = domingo
    try { const l = new Intl.Locale(LANG === 'es' ? 'es-ES' : LANG); return ((l.getWeekInfo ? l.getWeekInfo() : l.weekInfo) || {}).firstDay || 1; } catch (e) { return 1; }
  }
  const INICIO = primerDia() % 7;

  let mes = 0;
  function pintar(caja) {
    const el = P().el, x = Diario.datos(), hoy = new Date(), meta = x.meta * 60;
    caja.textContent = '';
    if (!document.getElementById('diario-css')) { const st = el('style', '', CSS); st.id = 'diario-css'; document.head.appendChild(st); }
    const intro = el('p', 'pk-nota', tr('Se apunta solo mientras practicas con cualquiera de las apps. Se guarda en este aparato y no se envía a nadie.'));
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) intro.append(' ' + tr('En iPhone, cada app instalada guarda sus datos aparte.'));
    caja.append(intro);

    // cifras
    const sHoy = totalDe(x.d[dia(hoy)]), cifras = el('div', 'di-cifras');
    const cifra = (t, v) => { const d = el('div'); d.append(el('small', '', t), el('b', '', v)); cifras.append(d); return d; };
    const c1 = cifra(mayus(fRel.format(0, 'day')), tiempo(sHoy));
    const b = el('div', 'di-barra'), bi = el('i'); bi.style.width = Math.min(100, sHoy / meta * 100) + '%'; b.append(bi); c1.append(b);
    const ini = mas(hoy, -((hoy.getDay() - INICIO + 7) % 7));
    const semana = Array.from({ length: 7 }, (_, i) => { const f = mas(ini, i); return { f, s: totalDe(x.d[dia(f)]) }; });
    cifra(tr('Esta semana'), tiempo(semana.reduce((s, d) => s + d.s, 0)));
    cifra(tr('Días seguidos'), fDias.format(racha(x)));
    caja.append(cifras);
    if (sHoy >= meta) caja.append(el('p', '', '🎉 ' + tr('¡Objetivo de hoy cumplido!')));

    const lm = el('label', 'di-meta'), sel = el('select');
    METAS.forEach(m => { const o = el('option', '', fMin.format(m)); o.value = m; o.selected = m === x.meta; sel.append(o); });
    sel.onchange = () => { const y = Diario.datos(); y.meta = +sel.value; Diario.guardar(y); pintar(caja); };
    lm.append(el('span', '', tr('Objetivo al día')), sel);
    caja.append(lm);

    // recordatorio (avisos.js)
    if (window.Avisos) { const r = el('div'); caja.append(r); Avisos.seccion(r); }

    // «Copia de seguridad» (copia.js), con el texto del enlace del pie, que ya está traducido
    const pie = el('div', 'pk-acciones'), copia = document.querySelector('.sello-creditos a[href="#copia"]');
    if (copia) pie.append(P().boton('💾 ' + copia.textContent, '', () => { location.hash = '#copia'; }));

    if (!Object.keys(x.d).length) { caja.append(el('p', '', tr('Aún no hay nada apuntado. Practica un rato y vuelve.')), pie); return; }

    // semana
    caja.append(el('h3', '', tr('Esta semana')));
    const g = el('div', 'di-semana'), max = Math.max(meta, ...semana.map(d => d.s));
    semana.forEach(d => {
      const c = el('div', dia(d.f) === dia(hoy) ? 'di-hoy' : ''), h = el('div', 'di-hueco' + (d.s >= meta ? ' di-ok' : '')), i = el('i');
      i.style.height = d.s ? Math.max(3, d.s / max * 92) + 'px' : '0';
      h.append(i);
      c.append(el('div', '', d.s ? String(Math.max(1, Math.round(d.s / 60))) : '\u00a0'), h, el('div', '', fSem.format(d.f)));
      c.title = fLargo.format(d.f) + ': ' + tiempo(d.s);
      g.append(c);
    });
    caja.append(g);

    // mes
    const m0 = new Date(hoy.getFullYear(), hoy.getMonth() + mes, 1), cab = el('div', 'di-mes-cab');
    const ir = n => () => { mes += n; pintar(caja); };
    const sig = P().boton('›', '', ir(1), fMes.format(new Date(m0.getFullYear(), m0.getMonth() + 1, 1)));
    sig.disabled = mes >= 0;
    cab.append(P().boton('‹', '', ir(-1), fMes.format(new Date(m0.getFullYear(), m0.getMonth() - 1, 1))), el('h3', '', mayus(fMes.format(m0))), sig);
    const cal = el('div', 'di-mes');
    for (let i = 0; i < 7; i++) cal.append(el('span', '', fSem.format(mas(ini, i))));
    for (let i = (m0.getDay() - INICIO + 7) % 7; i > 0; i--) cal.append(el('div'));
    for (let f = m0; f.getMonth() === m0.getMonth(); f = mas(f, 1)) {
      const s = totalDe(x.d[dia(f)]);
      const c = el('div', (s >= meta ? 'di-ok' : s > 0 ? 'di-algo' : '') + (dia(f) === dia(hoy) ? ' di-hoy' : ''), String(f.getDate()));
      if (s) { c.title = fLargo.format(f) + ': ' + tiempo(s); c.setAttribute('aria-label', c.title); }
      cal.append(c);
    }
    caja.append(cab, cal);

    // en qué se ha ido el tiempo
    const desde = dia(mas(hoy, -29)), apps = {};
    Object.keys(x.d).filter(f => f >= desde).forEach(f => Object.entries(x.d[f]).forEach(([a, v]) => {
      const r = apps[a] = apps[a] || { s: 0, q: {} };
      r.s += v.s || 0;
      Object.entries(v.q || {}).forEach(([k, s]) => { r.q[k] = (r.q[k] || 0) + s; });
    }));
    const orden = o => Object.entries(o).sort((p, q) => (q[1].s || q[1]) - (p[1].s || p[1]));
    if (Object.keys(apps).length) {
      caja.append(el('h3', '', tr('Últimos 30 días')));
      const ul = el('ul', 'di-lista');
      orden(apps).forEach(([a, r]) => {
        const li = el('li'); li.append(el('b', '', ((APPS[a] || ['🎵'])[0]) + ' ' + nombreApp(a)), el('span', '', tiempo(r.s))); ul.append(li);
        orden(r.q).slice(0, 6).forEach(([k, s]) => {
          const l2 = el('li', 'di-de'), n = el('span', '', k);
          n.dir = 'auto'; n.setAttribute('translate', 'no');
          l2.append(n, el('span', '', tiempo(s))); ul.append(l2);
        });
      });
      caja.append(ul);
    }

    // tempo más rápido con una prueba limpia
    caja.append(el('h3', '', tr('Tu tempo más rápido y limpio')));
    const ts = Object.entries(x.t);
    if (ts.length) {
      const ul = el('ul', 'di-lista');
      ts.sort((p, q) => q[1].bpm - p[1].bpm).forEach(([k, v]) => {
        const a = k.split('|')[0], li = el('li'), q = el('span'), [y, m, d] = v.f.split('-');
        q.append(el('b', '', v.n), ' ', el('small', '', nombreApp(a) + ' · ' + fCorto.format(new Date(y, m - 1, d))));
        li.append(q, el('span', '', v.bpm + ' bpm')); ul.append(li);
      });
      caja.append(ul);
    }
    caja.append(el('p', 'pk-nota', tr('Se apunta cuando una prueba de Revisa tu compás te sale limpia.')));

    pie.append(P().boton('🗑 ' + tr('Borrar el diario'), '', () => {
      if (!window.confirm(tr('¿Borrar todo lo apuntado? No se puede deshacer.'))) return;
      const y = Diario.datos(); y.d = {}; y.t = {}; Diario.guardar(y); pintar(caja);
    }));
    caja.append(pie);
  }

  window.DiarioVer = {
    abrir() {
      mes = 0;
      PanelKit.textos('diario-i18n').then(() => PanelKit.abrir({ hash: '#mi-practica', titulo: tr('Mi práctica'), pintar }));
    }
  };
})();
