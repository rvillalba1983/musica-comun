/*
 * atajos.js — Atajos del icono de la app (nivel 1). En Android y en el ordenador, al dejar pulsado el icono (o con el
 * botón derecho) salen los `shortcuts` del manifest.webmanifest de cada app; en iPhone no existen.
 * Lo carga sello.js solo si la dirección trae ?atajo=.
 *
 *   ./?atajo=palo:<id>    metrónomos: ese palo o estilo, con el tempo y el marcaje que tenía la última vez
 *   ./?atajo=concierto    Directo: el próximo concierto (si no hay ninguno por venir, el último)
 *   ./?atajo=leccion      Aprende: la primera lección con el reto sin hacer
 * Para ir a una parte de la app no hace falta: basta el ancla (./#h-bordon, ./#mi-practica, ./#rutinas).
 * Un atajo desconocido o que ya no vale abre la app como siempre.
 */
(function () {
  'use strict';
  const u = new URL(location.href), que = u.searchParams.get('atajo');
  if (!que) return;
  u.searchParams.delete('atajo');
  try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
  const ir = (e, bloque) => { if (e) setTimeout(() => e.scrollIntoView({ block: bloque || 'start' }), 60); };
  const [tipo, dato] = que.split(':');
  const M = window.Musica;

  if (tipo === 'palo') {
    const Ma = window.FlamencoMarcajes, A = window.FlamencoApp;
    if (!A || !Ma || !Object.prototype.hasOwnProperty.call(Ma, dato) || !Array.isArray(Ma[dato]) || !Ma[dato].length) return;
    let pref = {};
    try { pref = JSON.parse(localStorage.getItem(((window.MusicaApp || {}).prefijo || '') + ':v1')) || {}; } catch (e) {}
    const usado = (pref.marcaje || {})[dato];
    A.elegirMarcaje(dato, Ma[dato].some(m => m.id === usado) ? usado : Ma[dato][0].id);
    // el navegador no deja sonar sin tocar la pantalla: se deja a mano el botón de empezar
    const b = document.getElementById('play');
    ir(b, 'center');
    if (b) b.focus({ preventScroll: true });
  } else if (tipo === 'concierto' && window.Directo) {
    const f = new Date(), hoy = [f.getFullYear(), f.getMonth() + 1, f.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    const l = Directo.conciertos.filter(k => k && k.fecha).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const k = l.find(x => x.fecha >= hoy) || l[l.length - 1], sel = document.querySelector('#h-conciertos .elegir');
    if (k && sel) { sel.value = k.id; sel.dispatchEvent(new Event('change')); }
    if (M && M.abrirSeccion) M.abrirSeccion('conciertos'); else ir(document.getElementById('h-conciertos'));
  } else if (tipo === 'leccion' && M && M.ajustes) {
    const hechas = M.ajustes.get('progreso-lecciones', {});
    const l = [...document.querySelectorAll('#utilidades > [id^="h-"]')];
    const s = l.find(x => !hechas[x.id.slice(2)]) || l[0];
    if (s && M.abrirSeccion) M.abrirSeccion(s.id.slice(2)); else ir(s);      // una-a-una.js: solo se ve la elegida
  }
})();
