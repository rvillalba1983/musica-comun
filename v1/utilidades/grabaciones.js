/*
 * grabaciones.js — Utilidad «Grabaciones» (nivel 2b): «Mis grabaciones», compartidas con todas las
 * apps (lo grabado en un metrónomo se abre aquí), Grabar (solo micro) y Grabar encima.
 * Necesita v1/base/nucleo.js y v1/base/grabacion.js. La web la pide con 'grabaciones' en MusicaApp.herramientas.
 */
(function () {
  'use strict';
  const M = window.Musica, G = window.Grabacion;
  if (!M || !G) return;
  M.registrar({
    id: 'grabaciones',
    titulo: 'Grabaciones',
    icono: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke-width="1.8"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke-width="1.8" stroke-linecap="round"/></svg>',
    resumen: 'Graba con el micrófono o encima de lo que grabaste en los metrónomos, y compártelo.',
    crear(caja) {
      G.lista(caja, {
        conGrabar: true,
        ctx: () => M.ctx(),
        texto: (M.APP.nombre || '') + ' · ' + location.origin + location.pathname
      });
    }
  });
})();
