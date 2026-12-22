/*
 * diario.js — Diario de práctica automático (nivel 1: todas las apps). Lo carga sello.js; no hay que tocar las webs.
 *
 * Apunta solo cuánto se practica y qué. Todo se queda en este aparato (localStorage 'musica-comun:diario'),
 * común a todas las apps porque comparten origen. Es aparte de metricas.js: ni manda nada ni depende de ella.
 * La página «Mi práctica» (#mi-practica) está en diario-ver.js.
 *
 * Qué cuenta como practicar:
 *   metrónomos   mientras suena (también con la pantalla bloqueada), por palo o estilo
 *   Practica     mientras suena la canción, por canción
 *   Directo      con el modo escenario abierto, por canción
 *   Afina        con el micrófono o el bordón en marcha
 *   Aprende      con la página a la vista y tocada en los últimos 2 minutos, por lección
 * Datos: {v: 1, meta: minutos al día,
 *         d: {'2026-12-21': {'metronomo-flamenco': {s: segundos, q: {'Tangos': segundos}}}},
 *         t: {'metronomo-flamenco|tangos': {n: 'Tangos', bpm, f: '2026-12-21'}}}   tempo más rápido con una prueba limpia
 * window.Diario = { datos(), guardar(datos), dia(fecha) -> 'aaaa-mm-dd', META, abrir() }
 */
(function () {
  'use strict';
  if (window.Diario) return;
  const CLAVE = 'musica-comun:diario', META = 20;
  const DIR = ((document.currentScript && document.currentScript.src) || '').replace(/[^/]*$/, '');
  const APP = location.pathname.split('/').filter(Boolean)[0] || '';
  const TIC = 5, GUARDA = 15, INACTIVO = 120;      // segundos
  const DETALLE = 120, DIAS = 1100;                // días que se guarda el detalle y los totales

  const dia = f => f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
  function datos() {
    let x = null;
    try { x = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
    x = x && typeof x === 'object' ? x : {};
    return { v: 1, meta: x.meta || META, d: x.d || {}, t: x.t || {} };
  }
  function guardar(x) { try { localStorage.setItem(CLAVE, JSON.stringify(x)); } catch (e) {} }

  // ---------- qué se está practicando ahora: null (nada) o el nombre ('' si no hay detalle) ----------
  let toque = Date.now(), leccion = '', bordon = false;
  const M = window.Musica;
  // Los nombres se guardan ya en el idioma de la app: las demás no tienen sus traducciones
  function nombrePalo(p) {
    const i = window.FlamencoMarcajes && FlamencoMarcajes.info && FlamencoMarcajes.info[p], n = (i && i.nombre) || p || '';
    return window.I18N && n ? I18N.t(n) : n;
  }
  function ahora() {
    const Mo = window.FlamencoMotor;
    if (Mo && Mo.estado) {
      const e = Mo.estado();
      if (!e.sonando) return null;
      return nombrePalo(e.palo);
    }
    if (window.Practica && Practica.estado) return Practica.estado.sonando ? (Practica.cancion && Practica.cancion.nombre) || '' : null;
    if (APP === 'directo') {
      if (document.hidden || !document.documentElement.classList.contains('en-escena')) return null;
      if (document.querySelector('.escena.en-pausa')) return null;
      const t = document.querySelector('.escena .e-titulo');
      return (t && t.textContent) || '';
    }
    if (APP === 'afina') return bordon || (M && M.microfono && M.microfono.enUso()) ? '' : null;
    if (APP === 'aprende') return !document.hidden && Date.now() - toque < INACTIVO * 1000 ? leccion : null;
    return null;
  }
  if (M && M.on) M.on('bordon:nota', x => { bordon = !!(x && x.sonando); });
  if (APP === 'aprende') ['pointerdown', 'keydown', 'scroll'].forEach(t => addEventListener(t, e => {
    toque = Date.now();
    const s = e.target && e.target.closest && e.target.closest('[id^="h-"]'), h = s && s.querySelector('h2');
    if (h) leccion = h.textContent.trim();
  }, { passive: true, capture: true }));

  // ---------- reloj ----------
  let pend = {}, sin = 0, ultimo = Date.now();
  function tic() {
    const t = Date.now(), s = Math.min(60, Math.round((t - ultimo) / 1000));   // con la pantalla bloqueada va a saltos
    if (s <= 0) return;
    ultimo = t;
    const que = ahora();
    if (que != null) { const k = String(que).slice(0, 80); pend[k] = (pend[k] || 0) + s; sin += s; }
    if (sin >= GUARDA) volcar();
  }
  function volcar() {
    if (!sin) return;
    const x = datos(), hoy = dia(new Date());
    const nuevo = !x.d[hoy], d = x.d[hoy] = x.d[hoy] || {}, a = d[APP] = d[APP] || { s: 0, q: {} };
    a.q = a.q || {};
    for (const k in pend) { a.s += pend[k]; if (k) a.q[k] = (a.q[k] || 0) + pend[k]; }
    pend = {}; sin = 0;
    if (nuevo) {   // una vez al día, se aligera lo viejo
      const lim = n => dia(new Date(Date.now() - n * 864e5)), l1 = lim(DETALLE), l2 = lim(DIAS);
      for (const f in x.d) if (f < l2) delete x.d[f]; else if (f < l1) for (const p in x.d[f]) delete x.d[f][p].q;
    }
    guardar(x);
    dispatchEvent(new CustomEvent('musica:diario'));
  }
  setInterval(tic, TIC * 1000);
  document.addEventListener('visibilitychange', () => { tic(); if (document.hidden) volcar(); });
  addEventListener('pagehide', () => { tic(); volcar(); });

  // ---------- «Revisa tu compás» (revisar.js): el tempo más rápido con una prueba limpia ----------
  addEventListener('musica:revisado', e => {
    const r = e.detail || {};
    // limpia: al menos 8 golpes, 8 de cada 10 a tiempo (±20 ms)
    if (!(r.golpes >= 8 && r.aTiempo >= 0.8 && r.bpm > 0 && r.palo)) return;
    const x = datos(), k = APP + '|' + r.palo;
    if (x.t[k] && x.t[k].bpm >= r.bpm) return;
    x.t[k] = { n: nombrePalo(r.palo), bpm: Math.round(r.bpm), f: dia(new Date()) };
    guardar(x);
  });

  // ---------- página ----------
  function cargar(src) {
    return new Promise(ok => { const s = document.createElement('script'); s.charset = 'utf-8'; s.src = DIR + src; s.onload = s.onerror = ok; document.head.appendChild(s); });
  }
  let cargando = null;
  function abrir() {
    tic(); volcar();
    cargando = cargando || Promise.all([window.PanelKit ? 0 : cargar('panel.js'), cargar('diario-ver.js'), window.Avisos ? 0 : cargar('avisos.js')]);
    cargando.then(() => { if (window.DiarioVer && window.PanelKit) DiarioVer.abrir(); else cargando = null; });
  }
  window.Diario = { datos, guardar, dia, META, abrir };
  // recordatorio (avisos.js): si hay uno puesto, se le deja lo practicado hoy y se comprueba que sigue vivo
  try { if ((JSON.parse(localStorage.getItem('musica-comun:aviso')) || {}).punto) cargar('avisos.js'); } catch (e) {}
  addEventListener('hashchange', () => { if (location.hash === '#mi-practica') abrir(); });
  if (location.hash === '#mi-practica') abrir();
})();
