/*
 * pwa.js — Registra el service worker (funciona sin conexión) y ofrece instalar la app.
 *
 * Botón «Instalar app» (14-dic, pedido de Lito), dentro de .hero-texto:
 *  - Chrome, Edge, Samsung… (Android y ordenador): sale cuando el navegador avisa de que se puede
 *    instalar (beforeinstallprompt) y abre su ventana de instalar.
 *  - iPhone / iPad: no hay instalación automática; el botón explica cómo hacerlo desde Compartir.
 *  - Android sin aviso del navegador (Firefox…): explica cómo hacerlo desde el menú.
 *  - Ya instalada (abierta como app, o recién instalada): no sale.
 * Si la app lleva más de 10 días abierta sin recargarse, la pone al día al volver a ella.
 * Textos en otros idiomas: instalar-i18n/<idioma>.js.
 */
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src) || location.href;
  if (window.I18N && window.I18N.lang && window.I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('instalar-i18n/' + window.I18N.lang + '.js', BASE).href + '"><\/script>');
  }
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    // sin la caché de 10 min de GitHub Pages: el service worker nuevo (sw-base.js incluido) entra en la primera visita
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('Service worker:', e));
  });

  // Una app que lleva abierta más de 10 días sin recargarse (instalada en el ordenador, pestaña olvidada) se recarga
  // al volver a ella tras 8 horas o más fuera, si hay internet y no se pierde nada: ni sonando, ni con un diálogo,
  // un texto o un editor a medias. Al recargar, el service worker trae lo nuevo (sw-base.js).
  const ABIERTA = Date.now(), DIAS = 10 * 864e5, FUERA = 8 * 36e5;
  let oculta = document.hidden ? Date.now() : 0;
  function aMedias() {
    const M = window.FlamencoMotor;
    try { if (M && M.estado && M.estado().sonando) return true; } catch (e) { return true; }
    for (const m of document.querySelectorAll('audio,video')) if (!m.paused && !m.ended) return true;
    for (const n of document.querySelectorAll('dialog[open],[role="dialog"],#editorMarcajes[open],.sec-editor:not([hidden]),textarea')) {
      if (n.getClientRects().length && (n.tagName !== 'TEXTAREA' || n.value !== n.defaultValue)) return true;
    }
    const f = document.activeElement;
    return !!f && (f.isContentEditable || (f.tagName === 'INPUT' && !/^(button|checkbox|radio|range)$/.test(f.type)));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { oculta = Date.now(); return; }
    const fuera = oculta ? Date.now() - oculta : 0;
    oculta = 0;
    if (fuera >= FUERA && Date.now() - ABIERTA > DIAS && navigator.onLine && navigator.serviceWorker.controller && !aMedias()) location.reload();
  });

  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };
  const App = window.MusicaApp || {};
  const INSTALADA = (App.prefijo || location.pathname) + ':instalada';
  const comoApp = () => (window.matchMedia && (matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches)) ||
    navigator.standalone === true;
  if (comoApp()) { ls.set(INSTALADA, '1'); return; }   // ya se está usando como app

  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);

  let aviso = null, panel = null;
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'instalar-app';
  boton.hidden = true;
  boton.innerHTML = '<img src="img/iconos/icono-192.png" alt="" width="22" height="22"> <span>Instalar app</span>';
  boton.title = App.instalarTitulo || 'Instala el metrónomo en tu ordenador o móvil; funciona sin conexión';
  const poner = () => { if (!boton.isConnected) (document.querySelector('.cab-instalar') || document.querySelector('.hero-texto') || document.body).appendChild(boton); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner); else poner();

  const estilo = document.createElement('style');
  estilo.textContent = `
.instalar-app[hidden]{display:none!important}
.instalar-panel{position:fixed;z-index:60;left:50%;bottom:max(16px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);
  width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:16px 18px;border-radius:14px;background:#fffdf8;color:#2a211c;
  border:1px solid rgba(0,0,0,.15);box-shadow:0 10px 30px rgba(0,0,0,.3);font-size:15px;line-height:1.45;text-align:start}
.instalar-panel p{margin:0 0 10px}
.instalar-panel b{font-weight:700}
.instalar-panel .ip-paso{display:flex;gap:10px;align-items:flex-start}
.instalar-panel .ip-icono{flex:none;min-width:20px;text-align:center;font-weight:700;font-size:18px;line-height:1.2}
.instalar-panel .ip-botones{display:flex;justify-content:flex-end;margin-top:12px}
.instalar-panel button{border:1px solid #2a211c;background:#2a211c;color:#fff;border-radius:999px;padding:6px 16px;font:inherit;cursor:pointer}`;
  document.head.appendChild(estilo);

  function cerrarPanel() { if (panel) { panel.remove(); panel = null; } }
  function explicar() {
    if (panel) return cerrarPanel();
    panel = document.createElement('div');
    panel.className = 'instalar-panel';
    panel.setAttribute('role', 'dialog');
    const compartir = '<svg class="ip-icono" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 9H6v11h12V9h-2"/><path d="M12 3v12M8 7l4-4 4 4"/></svg>';
    const pasos = ios
      ? `<p class="ip-paso">${compartir}<span>En iPhone o iPad: pulsa el botón Compartir y luego Añadir a pantalla de inicio.</span></p>`
      : '<p class="ip-paso"><span class="ip-icono" aria-hidden="true">⋮</span><span>Abre el menú del navegador y elige Instalar aplicación o Añadir a pantalla de inicio.</span></p>';
    panel.innerHTML = `<p><b>Instalar app</b></p>${pasos}
      <p><span>Así se abre como una app, a pantalla completa, y funciona sin conexión.</span></p>
      ${ios ? '' : '<p><span>Si ya la tienes instalada, ábrela desde la pantalla de inicio.</span></p>'}
      <div class="ip-botones"><button type="button">Cerrar</button></div>`;
    panel.querySelector('button').onclick = cerrarPanel;
    document.body.appendChild(panel);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarPanel(); });
  document.addEventListener('pointerdown', e => { if (panel && !panel.contains(e.target) && e.target !== boton && !boton.contains(e.target)) cerrarPanel(); });

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); aviso = e; boton.hidden = false; });
  boton.addEventListener('click', async () => {
    if (!aviso) return explicar();
    boton.disabled = true;
    aviso.prompt();
    const r = await aviso.userChoice.catch(() => null);
    aviso = null; boton.disabled = false;
    if (r && r.outcome === 'accepted') { boton.hidden = true; ls.set(INSTALADA, '1'); }
    // si dice que no, el navegador volverá a avisar más adelante (y el botón saldrá de nuevo)
    else boton.hidden = true;
  });
  window.addEventListener('appinstalled', () => { boton.hidden = true; cerrarPanel(); ls.set(INSTALADA, '1'); });

  // Donde no hay aviso del navegador: en iPhone siempre se explica; en Android, si al rato no ha avisado
  if (ios) boton.hidden = false;
  else if (android && !ls.get(INSTALADA)) {
    window.addEventListener('load', () => setTimeout(() => { if (!aviso) boton.hidden = false; }, 3000));
  }
})();
