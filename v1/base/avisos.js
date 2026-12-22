/*
 * avisos.js — Recordatorio para practicar (nivel 1: todas las apps). Sale en «Mi práctica» (diario-ver.js) y lo carga
 * diario.js; al arrancar la app, solo si ya hay un aviso puesto.
 *
 * Dos maneras, con los mismos días y hora:
 * 1. Aviso en este aparato: notificación aunque la app esté cerrada (Web Push). La manda Supabase
 *    (supabase/avisos.sql y supabase/functions/avisos-practica) y la pinta sw-base.js. El mensaje viaja vacío: el texto,
 *    en el idioma de la app, y lo practicado hoy se dejan en la caché 'musica-avisos' y no salen del aparato.
 *    Solo se ofrece si el servidor está montado y el navegador puede (en iPhone, con la app instalada).
 *    Hay uno por aparato: ponerlo en otra app lo quita de la anterior.
 * 2. Calendario: Google Calendar o un archivo .ics que se repite cada semana. Vale en cualquier aparato, sin servidor.
 *
 * localStorage 'musica-comun:aviso' = {app, dias: [1 = lunes … 7], hora: '19:00', punto: dirección de envío o '', visto}
 * (no va en la copia de seguridad: es de este aparato).
 * window.Avisos = { seccion(caja) }
 */
(function () {
  'use strict';
  if (window.Avisos) return;
  const CLAVE = 'musica-comun:aviso', CACHE = 'musica-avisos', FICHA = '/musica-comun/__aviso';
  const SB_URL = 'https://dfxnudfolvtlbkoypxav.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmeG51ZGZvbHZ0bGJrb3lweGF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NTk0NDAsImV4cCI6MjEwODUzNTQ0MH0.hdorCO3yrXRBRZ-B-P_caZwDVW1gW1-5QJ0a7C_rvig';
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/avisos.js')).replace(/[^/]*$/, '');
  const APP = location.pathname.split('/').filter(Boolean)[0] || '';
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const PUEDE = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  function leer() {
    let x = null;
    try { x = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
    x = x && typeof x === 'object' ? x : {};
    const dias = Array.isArray(x.dias) ? x.dias.filter(d => d >= 1 && d <= 7) : [];
    return { app: x.app || '', dias: dias.length ? dias : [1, 2, 3, 4, 5, 6, 7], hora: /^\d\d:\d\d$/.test(x.hora) ? x.hora : '19:00', punto: x.punto || '', visto: x.visto || 0 };
  }
  function guardar(x) { try { localStorage.setItem(CLAVE, JSON.stringify(x)); } catch (e) {} }

  let dic = null;
  function textos() {
    // 'diario-i18n' por «Objetivo al día»
    return dic = dic || (LANG === 'es' ? Promise.resolve() : Promise.all(['avisos-i18n/', 'diario-i18n/'].map(d => new Promise(ok => {
      const s = document.createElement('script');
      s.charset = 'utf-8'; s.src = DIR + d + LANG + '.js';
      s.onload = s.onerror = () => ok();
      document.head.appendChild(s);
    }))));
  }

  async function rpc(nombre, args) {
    const r = await fetch(SB_URL + '/rest/v1/rpc/' + nombre, {
      method: 'POST', body: JSON.stringify(args || {}),
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' }
    });
    const t = await r.text();
    if (!r.ok) throw new Error(nombre + ' ' + r.status + ' ' + t);
    return t ? JSON.parse(t) : null;
  }
  // clave pública del servidor; null si no está montado o no hay conexión
  let publica = null;
  const servidor = () => publica = publica || rpc('avisos_publica').catch(() => { publica = null; return null; });

  // ---------- lo que lee el service worker al llegar el aviso ----------
  async function ficha() {
    if (!window.caches || !window.Diario) return;
    const x = Diario.datos(), hoy = Diario.dia(new Date());
    const s = Object.values(x.d[hoy] || {}).reduce((t, a) => t + (a.s || 0), 0);
    await textos();
    // el aviso dice de qué app es y cuánto te has propuesto (Lito, 22-dic: llegaba sin texto descriptivo)
    const app = window.NombreApp ? NombreApp(leer().app) : '', meta = tr('Objetivo al día');
    let minutos = x.meta + ' min';
    try { minutos = new Intl.NumberFormat(LANG, { style: 'unit', unit: 'minute', unitDisplay: 'short' }).format(x.meta); } catch (e) {}
    const c = await caches.open(CACHE);
    await c.put(FICHA, new Response(JSON.stringify({ dia: hoy, hecho: s >= x.meta * 60, lang: LANG,
      titulo: tr('Hora de practicar') + (app ? ' · ' + app : ''),
      texto: tr('Unos minutos ya cuentan. Toca para empezar.') + (LANG === 'es' || meta !== 'Objetivo al día' ? '\n🎯 ' + meta + ': ' + minutos : ''), listo: tr('¡Objetivo de hoy cumplido!') }),
      { headers: { 'Content-Type': 'application/json' } }));
  }

  // ---------- poner y quitar ----------
  const mandar = x => rpc('avisos_poner', { p_punto: x.punto, p_app: APP, p_dias: x.dias, p_hora: x.hora, p_zona: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const olvidar = punto => (punto ? rpc('avisos_quitar', { p_punto: punto }).catch(e => console.warn(e)) : Promise.resolve());
  const octetos = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const mia = async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; };

  // Un service worker anterior a los avisos los recibiría sin enseñar el texto: antes de suscribirse, el último (8 s como mucho)
  async function alDia(reg) {
    const espera = ms => new Promise(ok => setTimeout(ok, ms));
    await Promise.race([espera(8000), (async () => {
      try { await reg.update(); } catch (e) { return; }
      const w = reg.installing || reg.waiting;
      if (w) await new Promise(ok => { const ver = () => { if (/activated|redundant/.test(w.state)) ok(); }; w.addEventListener('statechange', ver); ver(); });
    })()]);
  }

  async function activar(clave) {
    if (await Notification.requestPermission() !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    await alDia(reg);
    let s = await reg.pushManager.getSubscription();
    // una suscripción hecha con otra clave no recibiría nada
    const k = s && s.options && s.options.applicationServerKey;
    if (k && btoa(String.fromCharCode(...new Uint8Array(k))) !== btoa(String.fromCharCode(...octetos(clave)))) { await s.unsubscribe(); s = null; }
    s = s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octetos(clave) });
    const antes = leer(), x = Object.assign({}, antes, { app: APP, punto: s.endpoint, visto: Date.now() });
    await mandar(x);
    if (antes.punto && antes.punto !== x.punto) olvidar(antes.punto);
    guardar(x);
    await ficha();
    try { if (window.Metricas) Metricas.uso('aviso'); } catch (e) {}
    return true;
  }
  async function quitar() {
    const x = leer(), punto = x.punto;
    x.punto = ''; x.app = ''; guardar(x);
    await olvidar(punto);
    try { const s = await mia(); if (s && s.endpoint === punto) await s.unsubscribe(); } catch (e) {}
  }

  // Al abrir la app que tiene el aviso, una vez al día: sigue vivo (el servidor borra a los 60 días sin abrirla), y si el
  // navegador ha cambiado la dirección o han quitado el permiso, se corrige
  async function repasar() {
    const x = leer();
    if (!x.punto) return;
    await ficha();
    if (x.app !== APP || !PUEDE || Date.now() - x.visto < 20 * 3600e3 || !navigator.onLine) return;
    const s = Notification.permission === 'granted' ? await mia() : null;
    if (!s) { await quitar(); return; }
    const viejo = x.punto;
    x.punto = s.endpoint; x.visto = Date.now();
    await mandar(x);
    guardar(x);
    if (viejo !== x.punto) olvidar(viejo);
  }

  // ---------- calendario ----------
  const DIA = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const dos = n => String(n).padStart(2, '0');
  function cita() {
    const x = leer(), [h, m] = x.hora.split(':').map(Number), a = new Date();
    let f = new Date(a.getFullYear(), a.getMonth(), a.getDate(), h, m);
    while (f <= a || !x.dias.includes(f.getDay() || 7)) f = new Date(f.getFullYear(), f.getMonth(), f.getDate() + 1, h, m);
    const minutos = window.Diario ? Diario.datos().meta : 20;
    const t = d => d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + 'T' + dos(d.getHours()) + dos(d.getMinutes()) + '00';
    return { ini: t(f), fin: t(new Date(f.getFullYear(), f.getMonth(), f.getDate(), h, m + minutos)), regla: 'RRULE:FREQ=WEEKLY;BYDAY=' + x.dias.map(d => DIA[d]).join(','),
      titulo: '🎵 ' + tr('Hora de practicar'), url: location.origin + '/' + APP + '/' };
  }
  function google() {
    const c = cita(), q = new URLSearchParams({ action: 'TEMPLATE', text: c.titulo, details: c.url, dates: c.ini + '/' + c.fin, recur: c.regla,
      ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  function ics() {
    const c = cita(), sello = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    // hora local «flotante»: la misma hora aunque viajes o cambie la hora
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lito//Apps de musica//ES', 'BEGIN:VEVENT', 'UID:practica-' + Date.now() + '@musica-comun',
      'DTSTAMP:' + sello, 'DTSTART:' + c.ini, 'DTEND:' + c.fin, c.regla, 'SUMMARY:' + c.titulo, 'URL:' + c.url, 'DESCRIPTION:' + c.url,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + c.titulo, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }

  // ---------- en «Mi práctica» ----------
  const CSS = `
.av-dias{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0}
.av-dias button{min-width:44px;height:44px;border-radius:999px;border:2px solid currentColor;background:transparent;color:inherit;font:700 .9rem/1 var(--pk-letra);cursor:pointer;padding:0 5px;opacity:.75}
.av-dias button[aria-pressed=true]{background:var(--pk-acento);border-color:var(--pk-acento);color:var(--pk-fondo);opacity:1}
.av-dias input{font:inherit;font-weight:700;color:inherit;min-height:44px;padding:4px 10px;border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);background:color-mix(in srgb,var(--pk-fondo) 88%,var(--pk-tinta) 12%);margin-inline-start:6px}
a.pk-b{text-decoration:none;box-sizing:border-box}`;
  async function seccion(caja) {
    await textos();
    const { el, boton } = PanelKit;
    if (!document.getElementById('avisos-css')) { const st = el('style', '', CSS); st.id = 'avisos-css'; document.head.appendChild(st); }
    const fila = el('div', 'av-dias'), nota = el('p', 'pk-nota'), aviso = el('div', 'pk-acciones'), cal = el('div', 'pk-acciones');
    nota.setAttribute('role', 'status');
    let clave = null, ocupado = false, fallo = '';

    const enlace = el('a', 'pk-b', '📅 Google Calendar');
    enlace.target = '_blank'; enlace.rel = 'noopener'; enlace.setAttribute('translate', 'no');
    cal.append(enlace, boton('📅 ' + tr('Otro calendario'), '', () => {
      const a = el('a'); a.href = URL.createObjectURL(new Blob([ics()], { type: 'text/calendar;charset=utf-8' }));
      a.download = 'practicar.ics'; caja.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }));

    let tCambio = 0;
    function cambiar(o) {
      const x = Object.assign(leer(), o); guardar(x); pintar();
      if (!x.punto) return;
      clearTimeout(tCambio);         // el servidor, cuando se deja de tocar
      tCambio = setTimeout(async () => {
        const y = leer(); if (!y.punto) return;
        // el aviso puede ser de otra app: se cambia la hora sin moverlo de sitio
        try { await rpc('avisos_poner', { p_punto: y.punto, p_app: y.app, p_dias: y.dias, p_hora: y.hora, p_zona: Intl.DateTimeFormat().resolvedOptions().timeZone }); fallo = ''; }
        catch (e) { console.warn(e); fallo = 'No se ha podido guardar. Inténtalo más tarde.'; }
        pintar();
      }, 700);
    }
    const nombres = [1, 2, 3, 4, 5, 6, 7].map(d => {
      const f = new Date(2024, 0, d), t = e => { try { return new Intl.DateTimeFormat(LANG, { weekday: e }).format(f); } catch (_) { return new Intl.DateTimeFormat('es', { weekday: e }).format(f); } };
      const corto = t('short').replace(/\.$/, '');
      return [[...corto].length > 4 ? t('narrow') : corto, t('long')];      // 1-1-2024 fue lunes
    });
    const bs = nombres.map(([corto, largo], i) => {
      const b = el('button', '', corto); b.type = 'button'; b.setAttribute('aria-label', largo); b.title = largo; b.setAttribute('translate', 'no');
      b.onclick = () => {
        const x = leer(), d = i + 1, l = x.dias.includes(d) ? x.dias.filter(q => q !== d) : x.dias.concat(d).sort();
        if (l.length) cambiar({ dias: l });      // al menos un día
      };
      fila.append(b);
      return b;
    });
    const hora = el('input'); hora.type = 'time'; hora.setAttribute('aria-label', tr('Hora de practicar'));
    hora.onchange = () => { if (hora.value) cambiar({ hora: hora.value.slice(0, 5) }); };
    fila.append(hora);

    async function hacer(f) {
      if (ocupado) return;
      ocupado = true; fallo = ''; pintar();
      try { await f(); } catch (e) { console.warn(e); fallo = 'No se ha podido guardar. Inténtalo más tarde.'; }
      ocupado = false; pintar();
    }
    function pintar() {
      const x = leer();
      bs.forEach((b, i) => b.setAttribute('aria-pressed', x.dias.includes(i + 1)));
      if (document.activeElement !== hora) hora.value = x.hora;
      enlace.href = google();
      aviso.textContent = '';
      const aqui = x.punto && x.app === APP, negado = PUEDE && Notification.permission === 'denied';
      let n = '';
      if (clave && PUEDE) {
        if (!aqui && !negado) aviso.append(boton('🔔 ' + tr('Avisarme en este aparato'), 'pk-fuerte', () => hacer(() => activar(clave))));
        if (x.punto) aviso.append(boton('🔕 ' + tr('Quitar el aviso'), '', () => hacer(quitar)));
        n = x.punto ? tr('Aviso activado.') + (aqui ? '' : ' (' + ((document.querySelector('.sello-apps a[href*="/' + x.app + '/"]') || {}).textContent || x.app).trim() + ')')
          : negado ? tr('Los avisos de esta web están bloqueados. Permítelos en los ajustes del navegador.')
          : tr('Te avisa aunque la app esté cerrada. En internet solo se guardan los días, la hora y un código de este navegador.');
      } else if (clave && IOS) n = tr('Para recibir avisos en iPhone, instala antes la app en la pantalla de inicio y ábrela desde ahí.');
      nota.textContent = fallo ? tr(fallo) : n;
      nota.hidden = !nota.textContent; aviso.hidden = !aviso.children.length;
      aviso.querySelectorAll('button').forEach(b => { b.disabled = ocupado; });
    }
    caja.append(el('h3', '', tr('Recordatorio para practicar')), fila, aviso, nota, cal);
    pintar();
    clave = await servidor();
    if (clave) pintar();
  }

  window.Avisos = { seccion };
  addEventListener('musica:diario', () => { if (leer().punto) ficha().catch(() => {}); });
  repasar().catch(e => console.warn('avisos:', e));
})();
