/* mandos.js — Los mandos del metrónomo, en orden (común a los 4 metrónomos).
   - En el móvil, barra fija abajo: empezar, −, velocidad, + y Tap. Son los botones de siempre, que se mudan
     ahí y vuelven a su sitio en pantalla ancha o tumbada. − y + suben de 1 en 1; si se dejan pulsados, de 5 en 5.
   - Debajo de esos mandos, el menú: Compás, Marcajes, Secuencia y Sonidos, una pantalla cada vez, con el mismo
     aspecto que en Afina, Practica y Directo (menu-abajo.css). Nada se para al cambiar: la que no se ve sigue viva.
     Para llevar a algo que está en otra pantalla: MandosMenu.abrir(elemento) antes de desplazarse a él.
   - Las opciones del compás, en cuatro grupos que se abren: Practicar, Grabar, Compartir y Ajustes. Cada pieza
     (silencios.js, grabar.js, enlaces.js…) sigue poniendo su botón donde siempre y aquí se lleva a su grupo.
     Botón nuevo: apuntar su id en GRUPOS; si no está, cae en Ajustes.
   - El marcaje elegido, junto al compás, con «Cambiar».
   - En el móvil, los palos ocupan dos filas como mucho; el resto, en «+N».
   El aspecto está en movil.css. Va después de movil.js y enlaces.js. */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor, M = window.FlamencoMarcajes || {}, App = window.MusicaApp || {};
  const $ = s => document.querySelector(s);
  const tablao = $('#compas'), mando = tablao && tablao.querySelector('.mando'), opciones = $('.opciones-visual');
  if (!Motor || !mando || !opciones) return;
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/mandos.js')).replace(/[^/]*$/, '');
  const tr = t => (window.I18N ? I18N.t(t) : t);
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const crear = (etq, clase, dentro) => { const e = document.createElement(etq); if (clase) e.className = clase; if (dentro) e.innerHTML = dentro; return e; };
  const icono = d => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

  /* ---------- Cuatro grupos ---------- */
  const GRUPOS = [
    { id: 'practicar', nombre: 'Practicar', botones: ['destello', 'mudo', 'contarVoz', 'silencios', 'revisarCompas'],
      icono: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' },
    { id: 'grabar', nombre: 'Grabar', botones: ['grabarToma', 'grabarVideo', 'misGrabaciones'],
      icono: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>' },
    { id: 'compartir', nombre: 'Compartir', botones: ['compartirCompas', 'qrCompas', 'exportarAudio'],
      icono: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>' },
    { id: 'ajustes', nombre: 'Ajustes', botones: ['vibrar', 'relojMidi'],
      icono: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>' }
  ];
  const DE = {}; GRUPOS.forEach(g => g.botones.forEach(id => { DE[id] = g; }));
  const CLAVE = (App.prefijo || 'metronomo') + ':grupo';
  let abierto = null;
  try { abierto = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento */ }

  function montarGrupos() {
    const extra = tablao.querySelector('.opciones-extra'), ayuda = opciones.querySelector('.visual-ayuda');
    const fila = crear('div', 'mg-fila');
    GRUPOS.forEach(g => {
      g.cab = crear('button', 'mg-cab', icono(g.icono) + '<span></span><i aria-hidden="true"></i>');
      g.cab.type = 'button';
      g.cab.querySelector('span').textContent = tr(g.nombre);
      g.cab.setAttribute('aria-controls', 'mg-' + g.id);
      g.cab.onclick = () => {
        abierto = abierto === g.id ? null : g.id;
        try { localStorage.setItem(CLAVE, abierto || ''); } catch (e) { /* sin almacenamiento */ }
        pintarGrupos();
      };
      g.panel = crear('div', 'mg-panel');
      g.panel.id = 'mg-' + g.id;
      g.panel.setAttribute('role', 'group'); g.panel.setAttribute('aria-label', tr(g.nombre));
      fila.appendChild(g.cab);
    });
    opciones.append(fila, ...GRUPOS.map(g => g.panel));
    opciones.classList.add('con-grupos');
    ordenar();
    if (ayuda) GRUPOS[0].panel.appendChild(ayuda);
    if (extra) GRUPOS[3].panel.appendChild(extra);
    pintarGrupos();
    // Varios botones llegan más tarde (cuando carga su idioma) y otros cambian solos: se colocan y se repinta
    new MutationObserver(() => { ordenar(); pintarGrupos(); })
      .observe(opciones, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-checked', 'class', 'hidden'] });
  }
  function ordenar() {
    const sueltos = [...opciones.children].filter(b => b.classList.contains('conmutar') && !DE[b.id]);
    sueltos.forEach(b => GRUPOS[3].panel.prepend(b));
    GRUPOS.forEach(g => {
      const quiero = g.botones.map(id => document.getElementById(id)).filter(Boolean);
      const hay = [...g.panel.children].filter(b => DE[b.id]);
      if (quiero.length === hay.length && quiero.every((b, i) => b === hay[i])) return;
      g.panel.prepend(...quiero);
    });
  }
  function pintarGrupos() {
    GRUPOS.forEach(g => {
      const grabando = !!g.panel.querySelector('.grabando');   // mientras graba, el botón de parar no se esconde
      const si = abierto === g.id || grabando;
      const puestas = g.panel.querySelectorAll('.conmutar[aria-pressed="true"]:not([hidden]), .segmentado [aria-checked="true"]:not([data-v="0"])').length;
      const punto = g.cab.lastElementChild, t = grabando ? '●' : puestas ? String(puestas) : '';
      if (g.panel.hidden === si) g.panel.hidden = !si;
      if (g.cab.getAttribute('aria-expanded') !== String(si)) g.cab.setAttribute('aria-expanded', si);
      if (punto.textContent !== t) punto.textContent = t;
    });
  }

  /* ---------- El marcaje elegido, junto al compás ---------- */
  function montarMarcaje() {
    const panel = $('#panelMarcajes'), lista = $('#marcajes');
    if (!panel || !lista) return;
    const b = crear('button', 'mc-fila', '<span class="mc-que"><small></small><b></b></span><span class="mc-cambiar"></span>');
    b.type = 'button';
    b.querySelector('small').textContent = tr('Marcaje');
    b.querySelector('.mc-cambiar').textContent = tr('Cambiar');
    const pintar = () => {
      const e = Motor.estado(), m = (M[e.palo] || []).find(x => x.id === e.marcaje) || (Motor.marcaje && Motor.marcaje()) || {};
      const t = tr(m.nombre || ''), n = b.querySelector('b');
      b.hidden = !t;
      if (n.dataset.t !== t) { n.dataset.t = t; n.textContent = t; }
    };
    b.onclick = () => document.body.classList.contains('con-dock') ? ir('panelMarcajes') : panel.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' });
    mando.before(b);
    pintar();
    new MutationObserver(pintar).observe(lista, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    Motor.on('compas', () => setTimeout(pintar, 0));
  }

  /* ---------- Barra fija abajo (móvil de pie) ---------- */
  const raiz = document.documentElement;
  const estrecho = matchMedia('(max-width: 760px)'), tumbado = matchMedia('(orientation: landscape) and (max-height: 520px)');
  const barra = crear('div', 'dock'), fila = crear('div', 'dock-mandos');
  barra.append(fila);
  const mudables = [];   // [elemento, marca que guarda su sitio, dónde va en el móvil]
  function masMenos(signo) {
    const b = crear('button', 'dock-pm');
    b.type = 'button'; b.textContent = signo > 0 ? '+' : '−';
    b.setAttribute('aria-label', (signo > 0 ? '+1' : '−1') + ' bpm');
    let espera = 0, largo = false;
    const mover = n => {
      const r = $('#bpm');
      r.value = Math.max(+r.min, Math.min(+r.max, Math.round(Motor.estado().bpm) + n * signo));
      r.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const soltar = () => { clearTimeout(espera); clearInterval(espera); };
    b.addEventListener('pointerdown', e => {
      if (e.button) return;
      soltar(); largo = false;
      espera = setTimeout(() => { largo = true; mover(5); espera = setInterval(() => mover(5), 220); }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, soltar));
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', () => { if (largo) { largo = false; return; } mover(1); });
    return b;
  }
  function montarBarra() {
    const play = $('#play'), bpm = mando.querySelector('.bpm'), tap = $('#tap'), vista = $('#vistaSel'), sellos = tablao.querySelector('.sellos');
    if (!play || !bpm || !tap || !$('#bpm')) return;
    const menos = masMenos(-1), mas = masMenos(1);
    fila.append(menos, mas);
    document.body.appendChild(barra);
    const mudar = (e, poner) => { if (!e) return; const marca = document.createComment(''); e.before(marca); mudables.push([e, marca, poner]); };
    mudar(play, () => fila.prepend(play));
    mudar(bpm, () => menos.after(bpm));
    mudar(tap, () => fila.append(tap));
    if (sellos) mudar(vista, () => sellos.firstElementChild.after(vista));
    const medir = () => { if (barra.offsetHeight) raiz.style.setProperty('--dock-alto', barra.offsetHeight + 'px'); };
    if (window.ResizeObserver) new ResizeObserver(medir).observe(barra);
    const colocar = () => {
      const si = estrecho.matches && !tumbado.matches;
      if (si !== document.body.classList.contains('con-dock')) {
        document.body.classList.toggle('con-dock', si);
        mudables.forEach(([e, marca, poner]) => { if (si) poner(); else marca.after(e); });
        dispatchEvent(new Event('resize'));   // lo que se mide solo (círculo, escenario) se ajusta al hueco nuevo
      }
      medir();
    };
    [estrecho, tumbado].forEach(m => m.addEventListener('change', colocar));
    montarMenu();
    colocar();
  }

  /* ---------- Menú debajo de los mandos: una pantalla cada vez ---------- */
  const PANTALLAS = [
    { id: 'compas', nombre: 'Compás', icono: '<path d="M9 3h6l4 17H5z"/><path d="M12 16l4-9"/>' },
    { id: 'panelMarcajes', nombre: 'Marcajes', icono: '<path d="M4 7h.01M4 12h.01M4 17h.01M9 7h11M9 12h11M9 17h11"/>' },
    { id: 'panelSecuencia', nombre: 'Secuencia', icono: '<rect x="3" y="5" width="8" height="5" rx="1.5"/><rect x="13" y="5" width="8" height="5" rx="1.5"/><path d="M3 16h13M13 12.5l3.5 3.5-3.5 3.5"/>' },
    { id: 'panelSonidos', nombre: 'Sonidos', icono: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' }
  ];
  let pantalla = null, ir = () => {};
  function montarMenu() {
    const hay = PANTALLAS.filter(p => document.getElementById(p.id));
    const css = crear('link'); css.rel = 'stylesheet'; css.href = BASE + '../utilidades/menu-abajo.css';
    document.head.appendChild(css);
    const menu = crear('nav', 'mab-fila dock-menu');
    menu.setAttribute('aria-label', 'Menú');
    hay.forEach(p => {
      p.sec = document.getElementById(p.id);
      p.boton = crear('a', 'mab-b', `<span class="mab-ico" aria-hidden="true">${icono(p.icono)}</span><span class="mab-t"></span>`);
      p.boton.href = '#' + p.id;
      p.boton.querySelector('.mab-t').textContent = tr(p.nombre);
      p.boton.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); ir(p.id); });
      menu.append(p.boton);
    });
    barra.append(menu);
    const mostrar = id => {
      if (id === pantalla) return;
      pantalla = id;
      hay.forEach(p => {
        const si = p.id === id;
        p.sec.classList.toggle('fuera', !si);
        p.boton.classList.toggle('aqui', si);
        if (si) p.boton.setAttribute('aria-current', 'page'); else p.boton.removeAttribute('aria-current');
      });
      document.body.dataset.pantalla = id;
    };
    const conDock = () => document.body.classList.contains('con-dock');
    const arriba = () => { if (conDock()) scrollTo({ top: 0, behavior: 'instant' }); };
    ir = id => {
      mostrar(id); arriba();
      if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    };
    const deAncla = () => { const p = hay.find(x => '#' + x.id === location.hash); return p && p.id; };
    // botón atrás y enlaces; otras anclas (#rutinas, #sec=…) no cambian lo que se ve
    const mirar = () => { const id = deAncla() || (location.hash ? null : 'compas'); if (id && id !== pantalla) { mostrar(id); arriba(); } };
    addEventListener('popstate', mirar);
    addEventListener('hashchange', mirar);
    window.MandosMenu = { abrir: el => { const p = el && hay.find(x => x.sec.contains(el)); if (p) mostrar(p.id); } };
    // punto en Compás: se está grabando (el botón de parar está allí)
    const marcar = () => hay[0].boton.classList.toggle('en-marcha', !!opciones.querySelector('.grabando'));
    new MutationObserver(marcar).observe(opciones, { subtree: true, attributes: true, attributeFilter: ['class'] });
    mostrar(deAncla() || 'compas');
    if (deAncla()) addEventListener('load', () => setTimeout(arriba, 60), { once: true });      // el navegador baja al ancla al cargar
  }

  /* ---------- Los palos, en dos filas como mucho ---------- */
  function montarPalos() {
    const nav = $('#palos');
    if (!nav) return;
    let ancho = 0;
    const recortar = () => {
      ancho = nav.clientWidth;
      const fila = nav.querySelector('.fila-principal'), mas = fila && fila.querySelector('.palos-mas');
      if (!mas) return;
      const bs = [...fila.children].filter(b => b !== mas);
      bs.forEach(b => { b.hidden = false; });
      const nodo = document.createTreeWalker(mas, NodeFilter.SHOW_TEXT);
      let n = nodo.nextNode(); while (n && !/\d/.test(n.nodeValue)) n = nodo.nextNode();
      if (n && !mas.dataset.n) mas.dataset.n = n.nodeValue.match(/\d+/)[0];
      const poner = quitados => { if (n) n.nodeValue = n.nodeValue.replace(/\d+/, +mas.dataset.n + quitados); };
      poner(0);
      if (!document.body.classList.contains('con-dock') || mas.getAttribute('aria-expanded') === 'true' || !n) return;
      const filas = () => new Set([...fila.children].filter(b => !b.hidden).map(b => Math.round(b.offsetTop / 8))).size;
      let quitados = 0;
      for (const b of bs.reverse()) {
        if (filas() <= 2) break;
        if (b.getAttribute('aria-pressed') === 'true') continue;
        b.hidden = true; poner(++quitados);
      }
    };
    recortar();
    new MutationObserver(recortar).observe(nav, { childList: true });
    addEventListener('resize', () => { if (nav.clientWidth !== ancho) recortar(); });
    [estrecho, tumbado].forEach(m => m.addEventListener('change', recortar));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(recortar);
  }

  montarBarra();
  montarPalos();
  let hecho = false;
  const conTextos = () => { if (hecho) return; hecho = true; montarGrupos(); montarMarcaje(); };
  if (window.I18N && I18N.lang !== 'es') {
    const s = document.createElement('script');
    s.charset = 'utf-8'; s.src = BASE + 'mandos-i18n/' + encodeURIComponent(I18N.lang) + '.js';
    s.onload = s.onerror = conTextos;
    document.head.appendChild(s);
  } else conTextos();
})();
