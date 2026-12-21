/*
 * comprobar.js — Nivel 1 «base». Mira si el aparato está preparado para tocar sin sustos. Sin pantalla propia: cada app
 * enseña el resultado a su manera (lo usa Directo en «¿Todo listo?»).
 *
 * Comprobar.sinConexion(extra)  -> Promise<bool>   lo que usa la página está guardado (pide lo que falte; extra: más direcciones)
 * Comprobar.pantalla()          -> Promise<bool>   el aparato deja mantener la pantalla encendida
 * Comprobar.bateria()           -> Promise<{nivel: 0-100, cargando} | null>   null si el navegador no lo dice (iPhone, Firefox)
 */
window.Comprobar = (function () {
  'use strict';
  const espera = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(() => ok(null), ms))]);

  // lo que la página ha cargado de este dominio: guiones, estilos, letras, diccionarios…
  function usados() {
    const out = new Set([new URL('./', location.href).href]);
    document.querySelectorAll('script[src], link[rel="stylesheet"]').forEach(e => out.add(e.src || e.href));
    performance.getEntriesByType('resource').forEach(r => { if (/\.(js|css|woff2?|mp3|json|png|svg)(\?|$)/.test(r.name)) out.add(r.name); });
    return [...out].filter(u => u.startsWith(location.origin + '/') && !/\/sw(-base)?\.js/.test(u));
  }
  async function sinConexion(extra) {
    if (!('serviceWorker' in navigator) || !window.caches) return false;
    const reg = await espera(navigator.serviceWorker.ready, 6000);
    if (!reg || !navigator.serviceWorker.controller) return false;
    const urls = [...new Set(usados().concat((extra || []).map(u => new URL(u, location.href).href)))];
    const faltan = async l => (await Promise.all(l.map(async u => ((await caches.match(u)) ? null : u)))).filter(Boolean);
    let f = await faltan(urls);
    if (!f.length) return true;
    // al pedirlo, el service worker lo guarda
    await espera(Promise.all(f.map(u => fetch(u).then(r => r.arrayBuffer()).catch(() => {}))), 20000);
    for (let i = 0; i < 10 && f.length; i++) { await new Promise(ok => setTimeout(ok, 150)); f = await faltan(f); }
    return !f.length;
  }
  async function pantalla() {
    try { const c = await navigator.wakeLock.request('screen'); c.release().catch(() => {}); return true; } catch (e) { return false; }
  }
  async function bateria() {
    try { const b = await navigator.getBattery(); return { nivel: Math.round(b.level * 100), cargando: b.charging }; } catch (e) { return null; }
  }
  return { sinConexion, pantalla, bateria };
})();
