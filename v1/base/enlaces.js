/*
 * enlaces.js — Pasar datos de una app a otra con un enlace (nivel 1: cualquier app).
 *
 * Lito, 14-dic: el tempo que saca Practica se lleva al metrónomo, y el tono de la canción al bordón
 * de Afina. Todas las apps están en rvillalba1983.github.io, así que basta un enlace con datos
 * (/metronomo-flamenco/?bpm=92). Se abre en otra pestaña para no perder lo que suena en esta.
 *
 * window.Enlaces:
 *   METRONOMOS                     [{app, nombre}]  los cuatro metrónomos (nombre en español; se traduce)
 *   url(app, datos, ancla)         '/app/?clave=valor#ancla'
 *   abrir(app, datos, ancla)       la abre en otra pestaña
 *   recibir(nombre)                lee ?nombre= de la dirección y lo quita (al recargar no vuelve a aplicarse)
 *   encajarBpm(bpm, min, max)      mitad o doble hasta caer en [min, max] (el error típico al contar)
 *   menuMetronomos(boton, bpm)     menú junto al botón para elegir metrónomo; bpm: número o función
 *   aviso(texto)                   aviso corto abajo de la pantalla
 *
 * Al cargar en un metrónomo (página con #bpm y FlamencoMotor): si llega ?bpm=, pone ese tempo, llevado
 * a la mitad o al doble si hace falta para que encaje en el palo o estilo, y lo avisa.
 * No depende de ningún otro archivo común: si falta I18N o el motor, no hace nada.
 */
(function () {
  'use strict';
  if (window.Enlaces) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);

  // textos en el idioma de la página (inglés a mano; el resto, traducción automática desde el inglés)
  const yo = document.currentScript;
  const BASE = (yo && yo.src) || (location.origin + '/musica-comun/v1/base/enlaces.js');
  if (window.I18N && window.I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('enlaces-i18n/' + window.I18N.lang + '.js', BASE).href + '"><\/script>');
  }

  const METRONOMOS = [
    { app: 'metronomo-flamenco', nombre: 'Metrónomo flamenco' },
    { app: 'metronomo-latino', nombre: 'Metrónomo latino' },
    { app: 'metronomo-cancion-autor', nombre: 'Metrónomo de canción de autor' },
    { app: 'metronomo-estilos', nombre: 'Metrónomo de estilos' }
  ];

  function url(app, datos, ancla) {
    const u = new URL('/' + app + '/', location.origin);
    Object.keys(datos || {}).forEach(k => { if (datos[k] != null) u.searchParams.set(k, datos[k]); });
    return u.pathname + u.search + (ancla ? '#' + ancla : '');
  }
  function abrir(app, datos, ancla) {
    // un enlace con target=_blank (window.open con noopener devuelve null siempre y no se sabe si abrió)
    const a = document.createElement('a');
    a.href = url(app, datos, ancla); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function recibir(nombre) {
    let u;
    try { u = new URL(location.href); } catch (e) { return null; }
    if (!u.searchParams.has(nombre)) return null;
    const v = u.searchParams.get(nombre);
    u.searchParams.delete(nombre);
    try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    return v;
  }
  function encajarBpm(bpm, min, max) {
    let v = +bpm;
    if (!(v > 0) || !(min > 0) || !(max >= min)) return v;
    for (let i = 0; i < 3 && v > max && v / 2 >= min * 0.9; i++) v /= 2;
    for (let i = 0; i < 3 && v < min && v * 2 <= max * 1.1; i++) v *= 2;
    return v;
  }

  // ---------- estilo (lo justo, para que valga en cualquier app) ----------
  function estilo() {
    if (document.getElementById('enlaces-css')) return;
    const s = document.createElement('style');
    s.id = 'enlaces-css';
    s.textContent = `
.enlaces-menu{position:absolute;z-index:1000;min-width:240px;max-width:min(92vw,340px);padding:8px;border-radius:12px;
  background:#fffdf9;color:#1d1813;border:1px solid rgba(0,0,0,.14);box-shadow:0 12px 32px rgba(0,0,0,.28);font:inherit;font-size:15px}
.enlaces-menu p{margin:4px 8px 8px;font-size:13px;opacity:.75;line-height:1.35}
.enlaces-menu a{display:block;padding:11px 12px;border-radius:8px;color:inherit;text-decoration:none;font-weight:600;line-height:1.25}
.enlaces-menu a:hover,.enlaces-menu a:focus-visible{background:rgba(0,0,0,.07);outline:none}
.enlaces-menu a small{display:block;font-weight:400;opacity:.7;font-size:12.5px;margin-top:2px}
.enlaces-aviso{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1001;
  max-width:min(92vw,460px);padding:12px 18px;border-radius:12px;background:#1d1813;color:#f4eee3;font:inherit;font-size:15px;
  box-shadow:0 10px 30px rgba(0,0,0,.35);text-align:center;transition:opacity .3s}
@media (prefers-color-scheme:dark){.enlaces-menu{background:#241c15;color:#f1ebe2;border-color:rgba(255,255,255,.16)}
  .enlaces-menu a:hover,.enlaces-menu a:focus-visible{background:rgba(255,255,255,.09)}}`;
    document.head.appendChild(s);
  }

  let avisoT = 0;
  function aviso(texto, ms) {
    estilo();
    let a = document.querySelector('.enlaces-aviso');
    if (!a) { a = document.createElement('div'); a.className = 'enlaces-aviso'; a.setAttribute('role', 'status'); a.setAttribute('translate', 'no'); document.body.appendChild(a); }
    a.textContent = texto; a.style.opacity = 1;
    clearTimeout(avisoT);
    avisoT = setTimeout(() => { a.style.opacity = 0; setTimeout(() => a.remove(), 350); }, ms || 4500);
  }

  // ---------- menú para elegir metrónomo ----------
  let abierto = null;
  function cerrar() {
    if (!abierto) return;
    abierto.menu.remove();
    abierto.boton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', fuera, true);
    document.removeEventListener('keydown', tecla, true);
    abierto = null;
  }
  function fuera(e) { if (abierto && !abierto.menu.contains(e.target) && !abierto.boton.contains(e.target)) cerrar(); }
  function tecla(e) { if (e.key === 'Escape') { const b = abierto && abierto.boton; cerrar(); if (b) b.focus(); } }

  function menuMetronomos(boton, bpm) {
    if (abierto) { const era = abierto.boton; cerrar(); if (era === boton) return; }
    const v = Math.round(typeof bpm === 'function' ? bpm() : bpm);
    if (!(v > 0)) { aviso(tr('Aún no hay tempo para llevar.')); return; }
    estilo();
    const menu = document.createElement('div');
    menu.className = 'enlaces-menu';
    menu.setAttribute('role', 'menu');
    const p = document.createElement('p');
    p.textContent = tr('Se abre en otra pestaña con este tempo') + ': ' + v + ' BPM';
    menu.appendChild(p);
    const aqui = location.pathname.split('/').filter(Boolean)[0] || '';
    METRONOMOS.filter(m => m.app !== aqui).forEach(m => {
      const a = document.createElement('a');
      a.href = url(m.app, { bpm: v });
      a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('role', 'menuitem');
      a.textContent = tr(m.nombre);
      a.addEventListener('click', () => setTimeout(cerrar, 0));
      menu.appendChild(a);
    });
    document.body.appendChild(menu);
    const r = boton.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    let x = r.left + window.scrollX, y = r.bottom + window.scrollY + 6;
    x = Math.max(window.scrollX + 8, Math.min(x, window.scrollX + document.documentElement.clientWidth - w - 8));
    if (r.bottom + h + 12 > window.innerHeight && r.top > h + 12) y = r.top + window.scrollY - h - 6;
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
    boton.setAttribute('aria-expanded', 'true');
    abierto = { menu, boton };
    setTimeout(() => { document.addEventListener('pointerdown', fuera, true); document.addEventListener('keydown', tecla, true); }, 0);
    const primero = menu.querySelector('a'); if (primero) primero.focus({ preventScroll: true });
  }

  // ---------- recibir el tempo en un metrónomo ----------
  function tempoRecibido() {
    const rango = document.getElementById('bpm'), Motor = window.FlamencoMotor;
    if (!rango || !Motor || !Motor.estado) return;
    const q = recibir('bpm');
    const pedido = parseFloat(q);
    if (!(pedido >= 20 && pedido <= 400)) return;
    const palo = Motor.estado().palo;
    const info = window.FlamencoMarcajes && window.FlamencoMarcajes.info && window.FlamencoMarcajes.info[palo];
    const r = info && info.bpm;
    let v = r ? encajarBpm(pedido, r.min, r.max) : pedido;
    v = Math.round(Math.max(+rango.min || 1, Math.min(+rango.max || 999, v)));
    rango.value = v;
    rango.dispatchEvent(new Event('input', { bubbles: true }));
    const nombre = (info && info.nombre) ? ' · ' + tr(info.nombre) : '';
    aviso(tr('Tempo recibido') + ': ' + v + ' BPM' + nombre + (Math.round(pedido) !== v ? ' (' + tr('la canción va a') + ' ' + Math.round(pedido) + ')' : ''), 6000);
  }
  function alCargar() { try { tempoRecibido(); } catch (e) { console.warn(e); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alCargar, { once: true });
  else setTimeout(alCargar, 0);

  window.Enlaces = { METRONOMOS, url, abrir, recibir, encajarBpm, menuMetronomos, aviso };
})();
