/*
 * montar.js — Nivel 2 «utilidades». Monta la página con las utilidades que pide la web
 * (MusicaApp.herramientas, en su orden): un índice (#indice) y una sección por utilidad en #utilidades
 * (sin pestañas: todo en una página). Cada utilidad se apunta con Musica.registrar({id, titulo, icono,
 * resumen, crear(contenedor)}). Con MusicaApp.grupos [{nombre, desde: id}] la lista se parte en grupos con título
 * (en la página y en el índice). Al pie, #hermanas recibe los enlaces de MusicaApp.hermanas [{nombre, url}].
 */
(function () {
  'use strict';
  const M = window.Musica, P = M.APP;

  function montar() {
    const indice = document.getElementById('indice');
    const zona = document.getElementById('utilidades');
    const ids = (P.herramientas || Object.keys(M.herramientas)).filter(id => M.herramientas[id]);
    ids.forEach((id, i) => {
      const h = M.herramientas[id];
      const gr = (P.grupos || []).find(g => g.desde === id);
      if (gr) {
        zona.insertAdjacentHTML('beforeend', `<h2 class="grupo">${gr.nombre}</h2>`);
        indice.insertAdjacentHTML('beforeend', `<span class="ind-grupo">${gr.nombre}</span>`);
      }
      const sec = document.createElement('section');
      sec.className = 'bloque herramienta';
      sec.id = 'h-' + id;
      sec.setAttribute('aria-labelledby', 't-' + id);
      sec.innerHTML = `<header class="bloque-cab"><span class="ico" aria-hidden="true">${h.icono || ''}</span>
        <div><h2 id="t-${id}">${h.titulo}</h2><p>${h.resumen || ''}</p></div></header><div class="cuerpo"></div>`;
      zona.appendChild(sec);
      try { h.crear(sec.querySelector('.cuerpo')); }
      catch (e) { console.error(e); sec.querySelector('.cuerpo').innerHTML = '<p class="nota">No se pudo cargar esta utilidad en este navegador.</p>'; }

      const a = document.createElement('a');
      a.href = '#h-' + id;
      a.className = 'ind';
      a.innerHTML = `<span class="ico" aria-hidden="true">${h.icono || ''}</span><span>${h.titulo}</span>`;
      indice.appendChild(a);
    });

    // índice: marcar la sección a la vista
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        es.forEach(e => {
          if (!e.isIntersecting) return;
          indice.querySelectorAll('.ind').forEach(a => a.classList.toggle('aqui', a.getAttribute('href') === '#' + e.target.id));
        });
      }, { rootMargin: '-40% 0px -55% 0px' });
      zona.querySelectorAll('.herramienta').forEach(s => io.observe(s));
    }

    // webs hermanas
    const pie = document.getElementById('hermanas');
    if (pie && P.hermanas) P.hermanas.forEach(m => pie.insertAdjacentHTML('beforeend', `<a href="${m.url}" rel="noopener">${m.nombre}</a>`));

    if (/^#[\w-]+$/.test(location.hash)) { const s = document.getElementById(location.hash.slice(1)); if (s) setTimeout(() => s.scrollIntoView(), 50); }   // #d=… (enlaces) no es una sección
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
