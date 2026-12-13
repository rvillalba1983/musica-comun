/*
 * sesion.js — Entrar / salir siempre visible arriba a la derecha.
 * Muestra si hay sesión iniciada y si esa cuenta es la del autor (puede guardar en la web).
 * Usa window.JaleosNube (nube.js); los demás módulos se enteran del cambio por alCambiarSesion.
 */
(function () {
  'use strict';
  const N = window.JaleosNube;
  if (!N || !N.disponible) return;

  const caja = document.createElement('div');
  caja.className = 'sesion';
  caja.innerHTML = '<span class="sesion-quien" aria-live="polite"></span><button type="button" class="sesion-btn"></button>';
  document.body.appendChild(caja);
  const quien = caja.querySelector('.sesion-quien'), btn = caja.querySelector('.sesion-btn');

  async function pintar() {
    const u = await N.sesion().catch(() => null);
    if (!u) {
      caja.classList.remove('dentro', 'autor');
      quien.textContent = '';
      quien.title = '';
      btn.textContent = 'Entrar';
      btn.title = 'Entrar con Google';
      btn.onclick = () => { btn.disabled = true; N.entrar(location.origin + location.pathname + location.search); };
      btn.disabled = false;
      return;
    }
    const admin = await N.esAdmin().catch(() => false);
    const nombre = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || u.email || 'Tú';
    caja.classList.add('dentro');
    caja.classList.toggle('autor', admin);
    quien.textContent = (admin ? '● Autor · ' : '● ') + nombre.split(' ')[0];
    const lleno = !admin && (await N.registro().catch(() => 'ok')) === 'lleno';
    caja.classList.toggle('lleno', lleno);
    if (lleno) quien.textContent += ' · solo en tu navegador';
    quien.title = (u.email || '') + (admin ? ' — autor: puedes borrar lo de todos'
      : lleno ? ' — el metrónomo ha llegado al máximo de 200 usuarios: lo que guardes se queda en este navegador'
      : ' — lo que guardes va a la web y lo ve todo el mundo (hasta 20 marcajes, 20 secuencias y 2 audios de cada sonido)');
    btn.textContent = 'Salir';
    btn.title = 'Cerrar sesión';
    btn.disabled = false;
    btn.onclick = async () => { btn.disabled = true; try { await N.salir(); } finally { pintar(); } };
  }

  N.alCambiarSesion(pintar);
  pintar();
})();
