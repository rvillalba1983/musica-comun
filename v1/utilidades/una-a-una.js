/*
 * una-a-una.js — Una sección cada vez (nivel 2). Para webs de montar.js con muchas secciones (Aprende): al entrar se ve
 * la lista y, al elegir, solo esa sección, con «Todas…» arriba y anterior / siguiente al final. Se carga antes de
 * montar.js; sus estilos, en una-a-una.css. Cada sección se crea la primera vez que se abre.
 *
 * MusicaApp.unaAUna = { volver: 'Todas las lecciones', progreso: 'clave de ajustes' }
 *   progreso (opcional): {<id>: {aciertos, de}}, el mismo que usa propuesta.js. Sin él no se sabe si está superada.
 *
 * Todo va por la dirección: #h-<id> abre esa sección y sin ancla sale la lista. Así valen el botón atrás, los enlaces
 * de rutinas, del cuaderno y de «Hoy te propongo». Las demás anclas (#rutinas, #mi-practica…) no cambian lo que se ve.
 * Musica.abrirSeccion(id) abre una; sin id, la lista.
 * Emite 'seccion' {id, antes} al cambiar (id null = la lista): la web calla ahí lo que esté sonando.
 * «Seguir donde lo dejaste» (ajustes 'seccion-ultima') sale encima de la lista; si esa ya está superada, propone la
 * siguiente sin superar. Textos en una-a-una-i18n/, que se cargan con la página.
 */
(function () {
  'use strict';
  const M = window.Musica, C = M.APP.unaAUna;
  if (!C) return;
  const aj = M.ajustes, tr = t => (window.I18N && t ? I18N.t(t) : t);
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/una-a-una.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('una-a-una-i18n/' + encodeURIComponent(I18N.lang) + '.js', DIR).href + '"><\/script>');
  }
  const superada = id => { const p = C.progreso && aj.get(C.progreso, {})[id]; return !!p && p.aciertos >= Math.ceil(p.de * 0.8); };
  const FLECHA = d => `<svg class="una-f" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const ATRAS = FLECHA('M15 5l-7 7 7 7'), ALANTE = FLECHA('M9 5l7 7-7 7');

  // Lo llama montar.js: ids en orden, grupoDe(id) -> grupo o null, crear(id) rellena la sección (una sola vez)
  M.unaAUna = {
    montar({ ids, indice, zona, grupoDe, crear }) {
      let actual, sigue = null;
      const sec = id => document.getElementById('h-' + id);
      const enlace = id => indice.querySelector(`a[href="#h-${id}"]`);
      const limpia = () => location.pathname + location.search;
      const poner = (clase, texto) => { const e = document.createElement('span'); e.className = clase; e.textContent = texto; return e; };

      // arriba: volver a la lista (y sitio para algún botón de la web) y por dónde se va
      const barra = document.createElement('nav');
      barra.className = 'una-barra'; barra.hidden = true;
      const volver = document.createElement('a');
      volver.className = 'una-volver'; volver.href = limpia(); volver.innerHTML = ATRAS;
      volver.append(poner('', tr(C.volver)));
      volver.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); M.abrirSeccion(null); });
      const donde = document.createElement('p');
      donde.className = 'una-donde'; donde.setAttribute('translate', 'no');
      barra.append(volver, donde);
      // al final: la anterior y la siguiente
      const pie = document.createElement('nav');
      pie.className = 'una-pie'; pie.hidden = true;
      zona.prepend(barra); zona.append(pie);

      function vecina(id, clase, texto, flecha) {
        const a = document.createElement('a'), g = grupoDe(id), t = document.createElement('span');
        a.className = 'una-vecina ' + clase; a.href = '#h-' + id;
        if (g && g.color) a.style.setProperty('--g', g.color);
        t.className = 'una-t'; t.append(poner('una-que', tr(texto)), poner('una-cual', M.herramientas[id].titulo));
        a.innerHTML = flecha; a[clase === 'una-ant' ? 'append' : 'prepend'](t);
        return a;
      }

      function mostrar(id) {
        if (id === actual) return;
        const antes = actual === undefined ? null : actual, primera = actual === undefined;
        actual = id;
        if (window.Espejo && Espejo.cerrar && !primera) Espejo.cerrar();
        ids.forEach(x => { sec(x).hidden = x !== id; });
        if (id) crear(id);      // ya a la vista, por si algo se mide al crearse
        document.body.classList.toggle('en-seccion', !!id);
        barra.hidden = pie.hidden = !id;
        indice.querySelectorAll('.ind').forEach(a => a.classList.toggle('aqui', a.getAttribute('href') === '#h-' + (id || antes)));
        if (id) {
          aj.set('seccion-ultima', id);
          const n = ids.indexOf(id), g = grupoDe(id);
          barra.style.setProperty('--g', (g && g.color) || 'currentColor');
          donde.textContent = '';
          if (g) donde.append(poner('una-grupo', tr(g.nombre)));
          donde.append(poner('una-n', (n + 1) + ' / ' + ids.length));
          pie.textContent = '';
          if (n) pie.append(vecina(ids[n - 1], 'una-ant', 'Anterior', ATRAS));
          if (n < ids.length - 1) pie.append(vecina(ids[n + 1], 'una-sig', 'Siguiente', ALANTE));
        } else seguir();
        dispatchEvent(new Event('cabecera:cambia'));
        M.emitir('seccion', { id, antes });
        if (id) {
          scrollTo({ top: 0, behavior: 'instant' });
          const h = sec(id).querySelector('h2');
          if (h && !primera) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
        } else if (antes) {
          // de vuelta en la lista: donde se estaba, con su grupo abierto
          const a = enlace(antes), det = a && a.closest('details');
          if (det) det.open = true;
          if (a) { a.scrollIntoView({ block: 'center', behavior: 'instant' }); a.focus({ preventScroll: true }); }
        }
      }

      // «Seguir donde lo dejaste»
      function seguir() {
        const ult = aj.get('seccion-ultima', null), n = ids.indexOf(ult);
        let id = n < 0 ? null : ult, texto = 'Seguir donde lo dejaste';
        if (id && superada(id)) { id = ids.slice(n + 1).concat(ids.slice(0, n)).find(x => !superada(x)) || null; texto = 'Siguiente'; }
        if (sigue) sigue.remove();
        sigue = null;
        if (!id) return;
        sigue = vecina(id, 'una-sig una-seguir', texto, ALANTE);
        const p = document.getElementById('propuesta');
        (p || indice).before(sigue);
      }

      function mirar() {
        const m = location.hash.match(/^#h-(.+)$/);
        if (m && ids.includes(m[1])) mostrar(m[1]);
        else if (!location.hash) mostrar(null);
        else if (actual === undefined) mostrar(null);      // se entra con #rutinas, #creditos…: debajo, la lista
      }
      M.abrirSeccion = id => {
        if (id && ids.includes(id)) { if (location.hash === '#h-' + id) mirar(); else location.hash = '#h-' + id; }
        else if (!id) { history.pushState(null, '', limpia()); mostrar(null); }
      };
      addEventListener('hashchange', mirar);
      addEventListener('popstate', mirar);
      // tocar en la lista la que ya dice la dirección (p. ej. tras cerrar un panel) no cambia el ancla: se abre igual
      document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="#h-"]'); if (a && a.getAttribute('href') === location.hash) mirar(); });
      mirar();
    }
  };
})();
