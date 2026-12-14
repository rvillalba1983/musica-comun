/*
 * metricas.js — Cuánto se usa cada app y cada herramienta, sin saber quién (nivel 1: todas las apps).
 *
 * Lo carga sello.js (no hace falta tocar las webs). Lo pidió Lito el 14-dic: usuarios, visitas, qué se usa
 * y cuánto tiempo, por app y por herramienta. Lo ve en /musica-comun/metricas/ (solo él).
 *
 * Qué se manda (a Supabase, RPC metricas_sumar; ver supabase/metricas.sql):
 *   - un número al azar de este navegador (localStorage musica-comun:visitante; cambia a los 13 meses),
 *     que no se cruza con la cuenta de Google ni con nada más;
 *   - la app (MusicaApp.web) y, por cada «herramienta», segundos de uso activo, usos y visitas.
 *   La fecha la pone la base de datos. No se manda la IP en los datos (Supabase la ve, como cualquier servidor).
 * Herramientas:
 *   ''             la app entera (visitas y tiempo total)
 *   z:<zona>       la parte de la página que se está usando (bloque con id, utilidad h-<id> o [data-metrica])
 *   b:<id>         veces que se pulsa un botón o control con id (solo usos)
 *   palo:<palo>    metrónomos: tiempo sonando por palo o estilo; marcaje:<palo>/<marcaje>; vista:<vista>;
 *   opcion:voz, opcion:visual   tiempo sonando con «Contar en voz alta» o «Modo visual»
 * Tiempo activo: pestaña a la vista y tocada en los últimos 2 minutos, o algo sonando (aunque la pantalla
 * esté bloqueada).
 * No cuenta si: el usuario lo pidió (legal.html, «No contar mi uso»: localStorage musica-comun:no-contar),
 * el navegador pide no rastrear (Global Privacy Control / Do Not Track) o no es la web publicada
 * (?metricas=prueba lo fuerza en pruebas, con la app «prueba»).
 * API: window.Metricas = { zona(nombre), uso(nombre), ocupado(bool), noContar(bool), contando() }
 */
(function () {
  'use strict';
  if (window.Metricas) return;
  const SB_URL = 'https://dfxnudfolvtlbkoypxav.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmeG51ZGZvbHZ0bGJrb3lweGF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NTk0NDAsImV4cCI6MjEwODUzNTQ0MH0.hdorCO3yrXRBRZ-B-P_caZwDVW1gW1-5QJ0a7C_rvig';
  const NO = 'musica-comun:no-contar', ID = 'musica-comun:visitante';
  const TICK = 5, INACTIVO = 120, ENVIO = 60;   // segundos
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  };
  const prueba = /[?&]metricas=prueba\b/.test(location.search);
  const pideNo = () => ls.get(NO) === '1' || navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === '1' || window.doNotTrack === '1';
  const publicada = location.hostname === 'rvillalba1983.github.io';

  const API = window.Metricas = {
    contando: () => !pideNo() && (publicada || prueba),
    noContar(si) {
      ls.set(NO, si ? '1' : null);
      if (si) { ls.set(ID, null); pend = {}; }
    },
    zona(nombre) { if (nombre) ponerZona(String(nombre)); },
    uso(nombre) { if (nombre) sumar('b:' + nombre, 0, 1); },
    ocupado(si) { ocupadoFuera = !!si; if (si) toque(); }
  };
  if (!API.contando()) return;

  const app = prueba ? 'prueba' : String((window.MusicaApp && window.MusicaApp.web) ||
    location.pathname.split('/').filter(Boolean)[0] || 'inicio').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);

  function visitante() {
    try {
      const v = JSON.parse(ls.get(ID) || 'null');
      if (v && v.id && Date.now() - v.desde < 395 * 864e5) return v.id;
    } catch (e) { /* se crea otro */ }
    const id = crypto.randomUUID ? crypto.randomUUID()
      : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
    ls.set(ID, JSON.stringify({ id, desde: Date.now() }));
    return id;
  }

  let pend = {};   // herramienta -> [segundos, usos, visitas]
  function sumar(h, s, u, v) {
    h = String(h).slice(0, 80);
    const f = pend[h] || (pend[h] = [0, 0, 0]);
    f[0] += s || 0; f[1] += u || 0; f[2] += v || 0;
  }

  // ---------- zona de la página en uso ----------
  let zona = '', ultimoToque = Date.now(), ocupadoFuera = false;
  function ponerZona(z) {
    z = z.replace(/\s+/g, '-').slice(0, 60);
    if (z && z !== zona) { zona = z; sumar('z:' + z, 0, 1); }
  }
  function zonaDe(el) {
    let fuera = '';
    for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.dataset && n.dataset.metrica) return n.dataset.metrica;
      if (/^h-./.test(n.id)) return n.id.slice(2);
      if (n.matches('dialog,[role="dialog"]')) return n.id || (n.className && String(n.className).split(' ')[0]) || 'dialogo';
      if (n.id) fuera = n.id;   // el bloque con id más externo
    }
    return fuera || 'otros';
  }
  function toque(e) {
    ultimoToque = Date.now();
    if (!e || !e.target || e.target.nodeType !== 1) return;
    ponerZona(zonaDe(e.target));
    // Botones: al pulsar (algunos cancelan el click) o con el teclado (click sin pulsación)
    if (e.type === 'pointerdown' || (e.type === 'click' && e.detail === 0)) {
      const c = e.target.closest('button[id],a[id],input[id],select[id],[role="button"][id]');
      if (c) API.uso(c.id);
    }
  }
  ['pointerdown', 'keydown', 'wheel', 'input'].forEach(t => addEventListener(t, toque, { passive: true, capture: true }));
  addEventListener('click', toque, { passive: true, capture: true });
  addEventListener('scroll', () => { ultimoToque = Date.now(); }, { passive: true, capture: true });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (/^h-./.test(h)) ponerZona(h.slice(2)); });

  // ---------- algo sonando ----------
  function motor() {
    const M = window.FlamencoMotor;
    try { return M && M.estado ? M.estado() : null; } catch (e) { return null; }
  }
  function medioSonando() {
    for (const m of document.querySelectorAll('audio,video')) if (!m.paused && !m.ended && !m.muted) return true;
    return false;
  }
  const pulsado = sel => { const b = document.querySelector(sel); return !!b && b.getAttribute('aria-pressed') === 'true'; };

  // ---------- reloj ----------
  let ultimo = Date.now();
  function tic() {
    const ahora = Date.now();
    const s = Math.min(Math.round((ahora - ultimo) / 1000), 60);   // con la pantalla bloqueada el reloj va a saltos
    ultimo = ahora;
    if (s <= 0) return;
    const est = motor(), sonando = !!(est && est.sonando) || medioSonando() || ocupadoFuera;
    const aLaVista = !document.hidden && (ahora - ultimoToque) / 1000 < INACTIVO;
    if (!aLaVista && !sonando) return;
    sumar('', s);
    if (aLaVista && zona) sumar('z:' + zona, s);
    if (est && est.sonando) {
      if (est.palo) sumar('palo:' + est.palo, s);
      if (est.palo && est.marcaje && est.marcaje !== '__editor') sumar('marcaje:' + est.palo + '/' + est.marcaje, s);
      const v = document.querySelector('#vistaSel [aria-pressed="true"]');
      if (v && v.dataset.vista) sumar('vista:' + v.dataset.vista, s);
      if (pulsado('#contarVoz')) sumar('opcion:voz', s);
      if (pulsado('#destello')) sumar('opcion:visual', s);
    }
  }

  // ---------- envío ----------
  let ultEnvio = Date.now();
  function enviar(alSalir) {
    tic();
    ultEnvio = Date.now();
    if (!API.contando()) { pend = {}; return; }
    const filas = Object.keys(pend).filter(h => pend[h].some(Boolean)).slice(0, 60)
      .map(h => [h, Math.round(pend[h][0]), pend[h][1], pend[h][2]]);
    pend = {};
    if (!filas.length || !navigator.onLine) return;
    try {
      fetch(SB_URL + '/rest/v1/rpc/metricas_sumar', {
        method: 'POST', keepalive: !!alSalir, credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_v: visitante(), p_app: app, p_filas: filas })
      }).catch(() => { /* sin conexión o sin el SQL todavía: se pierde, no pasa nada */ });
    } catch (e) { /* idem */ }
  }

  sumar('', 0, 0, 1);   // una visita
  if (/^#h-./.test(location.hash)) ponerZona(location.hash.slice(3));
  setInterval(() => { tic(); if (Date.now() - ultEnvio >= ENVIO * 1000) enviar(false); }, TICK * 1000);
  addEventListener('visibilitychange', () => { if (document.hidden) enviar(true); else { const e = motor(); if (e && e.sonando) tic(); else ultimo = Date.now(); ultimoToque = Date.now(); } });
  addEventListener('pagehide', () => enviar(true));
  setTimeout(() => enviar(false), 15000);   // la visita llega aunque se cierre enseguida
})();
