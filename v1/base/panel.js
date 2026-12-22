/*
 * panel.js — Panel a pantalla completa con el diseño de la app que lo abre (nivel 1). Lo usan diario-ver.js
 * («Mi práctica»), copia.js («Copia de seguridad»), cuaderno.js («Cuaderno de alumnos») y audicion.js («Audición de alumnos»), que lo cargan ellos mismos.
 *
 * window.PanelKit:
 *   abrir({hash, titulo, pintar(caja), alCerrar()})  lo abre (hash: '#mi-practica'; al cerrar se quita de la dirección).
 *     alCerrar: cuando lo cierra la persona, no cuando otro panel ocupa su sitio
 *   cerrar()
 *   el(tag, clase, texto), boton(texto, clase, accion, titulo)   piezas (clases pk-…)
 *   variables(e)   pone en e los colores y las letras de la app (--pk-fondo, --pk-tinta, --pk-acento, --pk-letra, --pk-titulo)
 *   textos(ruta)   -> Promise   carga <ruta>/<idioma>.js una sola vez (en español no hace falta)
 *   cargar(src)    -> Promise<bool>
 */
(function () {
  'use strict';
  if (window.PanelKit) return;
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/panel.js')).replace(/[^/]*$/, '');
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);

  const pedidos = {};
  function cargar(src) {
    return pedidos[src] || (pedidos[src] = new Promise(ok => {
      const s = document.createElement('script');
      s.charset = 'utf-8'; s.src = new URL(src, BASE).href;
      s.onload = () => ok(true);
      s.onerror = () => { delete pedidos[src]; ok(false); };
      document.head.appendChild(s);
    }));
  }
  const textos = ruta => (LANG === 'es' || !window.I18N ? Promise.resolve(true) : cargar(ruta + '/' + LANG + '.js'));

  // colores y letras de la app (como Rutinas y Créditos)
  function color(e, prop) {
    for (; e; e = e.parentElement) {
      const c = getComputedStyle(e)[prop];
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return '';
  }
  function variables(e) {
    const raiz = getComputedStyle(document.documentElement), cuerpo = getComputedStyle(document.body);
    const v = n => raiz.getPropertyValue(n).trim();
    const h = document.querySelector('h1') || document.querySelector('h2');
    const pon = (k, x) => e.style.setProperty(k, x);
    pon('--pk-fondo', color(document.body, 'backgroundColor') || color(document.documentElement, 'backgroundColor') || '#fff');
    pon('--pk-tinta', cuerpo.color || '#222');
    pon('--pk-letra', cuerpo.fontFamily);
    pon('--pk-titulo', h ? getComputedStyle(h).fontFamily : cuerpo.fontFamily);
    pon('--pk-acento', v('--amarilla') || v('--almagra') || v('--cinta') || v('--madera') || v('--acento') || cuerpo.color);
  }
  const CSS = `
.pk{position:fixed;inset:0;z-index:2147481000;overflow:auto;-webkit-overflow-scrolling:touch;background:var(--pk-fondo);
  color:var(--pk-tinta);font-family:var(--pk-letra);font-size:1rem;line-height:1.45;animation:pk-entra .25s ease}
@keyframes pk-entra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.pk{animation:none}}
.pk [hidden]{display:none!important}
.pk-caja{max-width:760px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 18px max(40px,env(safe-area-inset-bottom))}
.pk-cab{position:sticky;top:0;display:flex;align-items:center;gap:12px;padding:12px 0;margin-bottom:6px;background:var(--pk-fondo);
  border-bottom:2px solid var(--pk-acento);z-index:1}
.pk-cab h2{flex:1;margin:0;font:400 clamp(1.5rem,6vw,2.2rem)/1.1 var(--pk-titulo);color:inherit;overflow-wrap:anywhere}
.pk h3{margin:26px 0 8px;font:400 1.2rem/1.2 var(--pk-titulo);color:var(--pk-acento)}
.pk p{margin:10px 0}
.pk-nota{opacity:.8;font-size:.92rem}
.pk-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px;padding:0 16px;border-radius:999px;
  cursor:pointer;border:2px solid currentColor;background:transparent;color:inherit;font:600 .95rem/1.15 var(--pk-letra);text-align:center}
.pk-b:hover,.pk-b:focus-visible,.pk-b.pk-fuerte{background:var(--pk-acento);border-color:var(--pk-acento);color:var(--pk-fondo)}
.pk-b:disabled{opacity:.5;cursor:default}
.pk-acciones{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0}
.pk select{font:inherit;color:inherit;min-height:44px;padding:6px 10px;border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);
  background:color-mix(in srgb,var(--pk-fondo) 88%,var(--pk-tinta) 12%)}
.pk select option{color:#222;background:#fff}
html.pk-abierto,html.pk-abierto body{overflow:hidden}`;

  function el(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function boton(texto, clase, accion, titulo) {
    const b = el('button', 'pk-b' + (clase ? ' ' + clase : ''), texto);
    b.type = 'button';
    if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
    if (accion) b.addEventListener('click', accion);
    return b;
  }

  let capa = null, foco = null, hash = '', alCerrar = null;
  function cerrar() { const f = alCerrar; quitar(); if (f) f(); }
  function quitar() {
    alCerrar = null;
    if (!capa) return;
    capa.remove(); capa = null;
    document.documentElement.classList.remove('pk-abierto');
    if (hash && location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
    if (foco && foco.focus) try { foco.focus({ preventScroll: true }); } catch (e) {}
  }
  function abrir(o) {
    if (!document.getElementById('panel-css')) {
      const s = el('style'); s.id = 'panel-css'; s.textContent = CSS; document.head.appendChild(s);
    }
    quitar();
    foco = document.activeElement; hash = o.hash || ''; alCerrar = o.alCerrar || null;
    capa = el('div', 'pk');
    capa.setAttribute('role', 'dialog');
    capa.setAttribute('aria-modal', 'true');
    capa.setAttribute('aria-label', o.titulo);
    variables(capa);
    capa.addEventListener('keydown', e => {
      e.stopPropagation();          // las teclas de la app (espacio, flechas) no llegan
      if (e.key === 'Escape') cerrar();
      if (e.key !== 'Tab') return;
      const f = [...capa.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,summary')].filter(x => x.offsetParent);
      const pri = f[0], ult = f[f.length - 1];
      if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
      else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
    });
    const caja = el('div', 'pk-caja'), cab = el('div', 'pk-cab'), cuerpo = el('div');
    const x = boton('✕ ' + tr('Cerrar'), '', cerrar);
    cab.append(el('h2', '', o.titulo), x);
    caja.append(cab, cuerpo);
    capa.append(caja);
    document.body.appendChild(capa);
    document.documentElement.classList.add('pk-abierto');
    o.pintar(cuerpo);
    try { x.focus({ preventScroll: true }); } catch (e) {}
  }
  // atrás del navegador: se va el hash y se cierra
  addEventListener('hashchange', () => { if (capa && hash && location.hash !== hash) cerrar(); });

  window.PanelKit = { abrir, cerrar, el, boton, variables, textos, cargar };
})();
