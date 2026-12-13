/* pwa.js — Registra el service worker (funciona sin conexión) y ofrece instalar la app. */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker:', e));
  });

  // Botón «Instalar app» cuando el navegador lo permite (Chrome, Edge, Android)
  let aviso = null;
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'instalar-app';
  boton.hidden = true;
  boton.innerHTML = '<img src="img/iconos/icono-192.png" alt="" width="22" height="22"> Instalar app';
  boton.title = (window.MusicaApp && window.MusicaApp.instalarTitulo) || 'Instala el metrónomo en tu ordenador o móvil; funciona sin conexión';
  document.addEventListener('DOMContentLoaded', () => {
    const sitio = document.querySelector('.hero-texto') || document.body;
    sitio.appendChild(boton);
  });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); aviso = e; boton.hidden = false; });
  boton.addEventListener('click', async () => {
    if (!aviso) return;
    boton.disabled = true;
    aviso.prompt();
    await aviso.userChoice.catch(() => {});
    aviso = null; boton.hidden = true; boton.disabled = false;
  });
  window.addEventListener('appinstalled', () => { boton.hidden = true; });
})();
