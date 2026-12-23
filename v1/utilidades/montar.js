/*
 * montar.js — Nivel 2 «utilidades». Monta la página con las utilidades que pide la web
 * (MusicaApp.herramientas, en su orden): un índice (#indice) y una sección por utilidad en #utilidades
 * (sin pestañas: todo en una página). Cada utilidad se apunta con Musica.registrar({id, titulo, icono,
 * resumen, crear(contenedor)}). Con MusicaApp.grupos [{nombre, desde: id}] la lista se parte en grupos con título
 * (en la página y en el índice). Si los grupos llevan además {color, icono: '<svg…>'}, el índice sale en grupos
 * plegables de su color (estilos en indice-grupos.css) y cada sección recibe --g con el color de su grupo;
 * el contador .ind-g-n lo puede cambiar la app. Con MusicaApp.unaAUna y una-a-una.js se ve una sección cada vez, y cada una
 * se crea al abrirla. Con MusicaApp.menuAbajo y menu-abajo.js, también una cada vez, pero todas creadas y vivas. Emite 'montado' al terminar. Al pie, #hermanas recibe los enlaces de MusicaApp.hermanas [{nombre, url}].
 */
(function () {
  'use strict';
  const M = window.Musica, P = M.APP;

  function montar() {
    const indice = document.getElementById('indice');
    const zona = document.getElementById('utilidades');
    const ids = (P.herramientas || Object.keys(M.herramientas)).filter(id => M.herramientas[id]);
    const una = P.unaAUna && M.unaAUna;      // una-a-una.js
    const menu = P.menuAbajo && M.menuAbajo;      // menu-abajo.js
    const grupos = {}, creadas = {};
    function crear(id) {
      if (creadas[id]) return;
      creadas[id] = true;
      const caja = document.querySelector('#h-' + id + ' > .cuerpo');
      try { M.herramientas[id].crear(caja); }
      catch (e) { console.error(e); caja.innerHTML = '<p class="nota">No se pudo cargar esta utilidad en este navegador.</p>'; }
    }
    let grupo = null, enCurso = null, lista = indice;       // grupo con color en curso y dónde van sus enlaces
    ids.forEach(id => {
      const h = M.herramientas[id];
      const gr = (P.grupos || []).find(g => g.desde === id);
      if (gr) enCurso = gr;
      grupos[id] = enCurso;
      if (gr && gr.icono) {
        grupo = gr;
        if (!una) zona.insertAdjacentHTML('beforeend', `<h2 class="grupo grupo-color" style="--g:${gr.color}"><span class="ind-g-ico" aria-hidden="true">${gr.icono}</span><span>${gr.nombre}</span></h2>`);
        indice.classList.add('con-grupos');
        indice.insertAdjacentHTML('beforeend', `<details class="ind-g" style="--g:${gr.color}"><summary><span class="ind-g-ico" aria-hidden="true">${gr.icono}</span><span class="ind-g-t">${gr.nombre}</span><span class="ind-g-n" translate="no"></span></summary><div class="ind-g-lista"></div></details>`);
        lista = indice.lastElementChild.querySelector('.ind-g-lista');
      } else if (gr) {
        grupo = null; lista = indice;
        if (!una) zona.insertAdjacentHTML('beforeend', `<h2 class="grupo">${gr.nombre}</h2>`);
        indice.insertAdjacentHTML('beforeend', `<span class="ind-grupo">${gr.nombre}</span>`);
      }
      const sec = document.createElement('section');
      sec.className = 'bloque herramienta';
      sec.id = 'h-' + id;
      if (grupo) sec.style.setProperty('--g', grupo.color);
      sec.setAttribute('aria-labelledby', 't-' + id);
      sec.innerHTML = `<header class="bloque-cab"><span class="ico" aria-hidden="true">${h.icono || ''}</span>
        <div><h2 id="t-${id}">${h.titulo}</h2><p>${h.resumen || ''}</p></div></header><div class="cuerpo"></div>`;
      zona.appendChild(sec);
      if (una) sec.hidden = true; else crear(id);

      const a = document.createElement('a');
      a.href = '#h-' + id;
      a.className = 'ind';
      a.innerHTML = `<span class="ico" aria-hidden="true">${h.icono || ''}</span><span>${h.titulo}</span>`;
      lista.appendChild(a);
    });
    indice.querySelectorAll('.ind-g').forEach(g => { g.querySelector('.ind-g-n').textContent = g.querySelectorAll('.ind').length; });

    // índice: marcar la sección a la vista
    if (!una && !menu && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        es.forEach(e => {
          if (!e.isIntersecting) return;
          indice.querySelectorAll('.ind').forEach(a => a.classList.toggle('aqui', a.getAttribute('href') === '#' + e.target.id));
          indice.querySelectorAll('.ind-g').forEach(g => g.classList.toggle('aqui', !!g.querySelector('.ind.aqui')));
        });
      }, { rootMargin: '-40% 0px -55% 0px' });
      zona.querySelectorAll('.herramienta').forEach(s => io.observe(s));
    }

    // webs hermanas
    const pie = document.getElementById('hermanas');
    if (pie && P.hermanas) P.hermanas.forEach(m => pie.insertAdjacentHTML('beforeend', `<a href="${m.url}" rel="noopener">${m.nombre}</a>`));

    M.emitir('montado', { ids });
    if (una) una.montar({ ids, indice, zona, crear, grupoDe: id => grupos[id] || null });
    else if (menu) menu.montar({ ids, indice });
    else if (/^#[\w-]+$/.test(location.hash)) { const s = document.getElementById(location.hash.slice(1)); if (s) setTimeout(() => s.scrollIntoView(), 50); }   // #d=… (enlaces) no es una sección
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
