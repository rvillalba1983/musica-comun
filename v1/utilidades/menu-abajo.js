/*
 * menu-abajo.js — Una utilidad por pantalla, con su menú (nivel 2). Para webs de montar.js con pocas utilidades (Afina,
 * Practica, Directo): en el móvil, barra fija abajo; en el ordenador, el índice de la cabecera hace de pestañas. Se carga
 * antes de montar.js, con menu-abajo.css y <body class="con-menu">. El dibujo de la cabecera lleva la clase hero-dibujo.
 *
 * MusicaApp.menuAbajo = { nombres: {<id>: 'nombre corto'}, mas: [ids que van dentro de «Más»], inicio: () => id }
 *   inicio (opcional): por cuál se abre; sin él, por la primera.
 *
 * A diferencia de una-a-una.js, TODAS las utilidades se crean al entrar y siguen vivas al cambiar: lo que suena o se está
 * grabando no se corta. La que no se ve no es display:none sino invisible y sin alto (clase .fuera): así los lienzos
 * miden bien su ancho y el vídeo en pequeño (video.js) se sigue viendo encima de las demás.
 *
 * Va por la dirección, #h-<id>: valen el botón atrás y los enlaces de siempre. Otras anclas (#rutinas…) no cambian nada.
 *   Musica.abrirSeccion(id)          abre una (Musica.enviar la usa)
 *   Musica.seccion()                 id de la que se ve
 *   Musica.marcarSeccion(id, si)     punto en su botón: ahí hay algo en marcha (sonando, grabando)
 * Emite 'seccion' {id, antes} al cambiar. El alto de la barra queda en --menu-alto (en <html>) para lo que flota abajo.
 */
(function () {
  'use strict';
  const M = window.Musica, C = M.APP.menuAbajo;
  if (!C) return;
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/menu-abajo.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('menu-abajo-i18n/' + encodeURIComponent(I18N.lang) + '.js', DIR).href + '"><\/script>');
  }
  const PUNTOS = '<svg viewBox="0 0 24 24"><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g></svg>';

  // Lo llama montar.js con las utilidades ya creadas
  M.menuAbajo = {
    montar({ ids, indice }) {
      const mas = (C.mas || []).filter(id => ids.includes(id)), nombres = C.nombres || {};
      const sec = id => document.getElementById('h-' + id);
      let actual = null;

      function boton(etq, id, icono, texto) {
        const b = document.createElement(etq);
        b.className = 'mab-b';
        if (id) { b.href = '#h-' + id; b.dataset.id = id; } else b.type = 'button';
        const i = document.createElement('span'), t = document.createElement('span');
        i.className = 'mab-ico'; i.setAttribute('aria-hidden', 'true'); i.innerHTML = icono || '';
        t.className = 'mab-t'; t.textContent = tr(texto);
        b.append(i, t);
        return b;
      }
      const deUtilidad = (id, corto) => boton('a', id, M.herramientas[id].icono, (corto && nombres[id]) || M.herramientas[id].titulo);

      const barra = document.createElement('nav');
      barra.className = 'mab'; barra.setAttribute('aria-label', tr('Utilidades'));
      const fila = document.createElement('div');
      fila.className = 'mab-fila';
      ids.filter(id => !mas.includes(id)).forEach(id => fila.append(deUtilidad(id, true)));
      let bMas = null, hoja = null;
      if (mas.length) {
        bMas = boton('button', null, PUNTOS, 'Más');
        bMas.setAttribute('aria-expanded', 'false');
        bMas.setAttribute('aria-controls', 'mab-hoja');
        fila.append(bMas);
        hoja = document.createElement('div');
        hoja.className = 'mab-hoja'; hoja.id = 'mab-hoja'; hoja.hidden = true;
        mas.forEach(id => hoja.append(deUtilidad(id)));
        barra.append(hoja);
        bMas.addEventListener('click', () => abrirMas(hoja.hidden));
        document.addEventListener('pointerdown', e => { if (!hoja.hidden && !barra.contains(e.target)) abrirMas(false); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && !hoja.hidden) { abrirMas(false); bMas.focus(); } });
      }
      barra.append(fila);
      document.body.append(barra);
      function abrirMas(si) { if (hoja) { hoja.hidden = !si; bMas.setAttribute('aria-expanded', si ? 'true' : 'false'); } }

      const medir = () => document.documentElement.style.setProperty('--menu-alto', fila.offsetHeight + 'px');
      medir();
      if (window.ResizeObserver) new ResizeObserver(medir).observe(fila); else addEventListener('resize', medir);

      const botones = () => [...barra.querySelectorAll('.mab-b[data-id]'), ...indice.querySelectorAll('.ind')];
      const idDe = a => a.getAttribute('href').slice(3);

      function mostrar(id) {
        abrirMas(false);
        if (id === actual) return;
        const antes = actual, foco = document.activeElement;
        actual = id;
        ids.forEach(x => sec(x).classList.toggle('fuera', x !== id));
        botones().forEach(a => { const si = idDe(a) === id; a.classList.toggle('aqui', si); if (si) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
        if (bMas) bMas.classList.toggle('aqui', mas.includes(id));
        M.emitir('seccion', { id, antes });
        if (!antes) return;
        arriba();
        // el foco no se queda en algo que ya no se ve; si se ha tocado el menú, sigue en el menú
        if (!foco || foco === document.body || (foco.closest && foco.closest('.fuera'))) {
          const h = sec(id).querySelector('h2');
          if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
        }
      }
      const arriba = () => scrollTo({ top: 0, behavior: 'instant' });

      M.seccion = () => actual;
      M.abrirSeccion = id => {
        if (!ids.includes(id)) return;
        if (id === actual) arriba(); else mostrar(id);
        if (location.hash !== '#h-' + id) location.hash = '#h-' + id;
      };
      M.marcarSeccion = (id, si) => {
        botones().forEach(a => { if (idDe(a) === id) a.classList.toggle('en-marcha', !!si); });
        if (bMas && mas.includes(id)) bMas.classList.toggle('en-marcha', !!si);
      };
      const deAncla = () => { const m = location.hash.match(/^#h-(.+)$/); return m && ids.includes(m[1]) ? m[1] : null; };
      const inicio = () => { let id = null; try { id = C.inicio && C.inicio(); } catch (e) { console.error(e); } return ids.includes(id) ? id : ids[0]; };
      const primera = inicio();
      const mirar = () => { const id = deAncla() || (location.hash ? null : primera); if (id) mostrar(id); };
      addEventListener('hashchange', mirar);
      addEventListener('popstate', mirar);
      // tocar el botón de la que ya se ve: arriba del todo
      document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[href^="#h-"]');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey || !ids.includes(idDe(a))) return;
        e.preventDefault(); M.abrirSeccion(idDe(a));
      });
      mostrar(deAncla() || primera);
      if (deAncla()) setTimeout(arriba, 60);      // el navegador baja al ancla al cargar
    }
  };
})();
