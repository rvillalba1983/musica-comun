/*
 * rutina.js — Rutinas de práctica entre apps, que se comparten con un enlace (nivel 1: todas las apps).
 *
 * Lito, 20-dic (flujo K del estudio de sinergias): una lista de pasos entre apps (afinar 3 min, compás de
 * bulerías 10 min, el tema al 80 % en Practica…) que se guarda, se comparte por enlace y lleva de una app
 * a otra con «Siguiente paso».
 *
 * No hace falta cargarlo en las webs: sello.js pone «Rutinas» en el pie (#rutinas) y carga este archivo
 * cuando hace falta (#rutinas, ?rutina= en la dirección o una rutina en curso en esta pestaña).
 *
 * Datos (solo en este navegador; nada va a Supabase):
 *   localStorage   musica-comun:rutinas      [{id, n: nombre, p: [{u: enlace del kit o '', t: qué hacer, m: minutos}]}]
 *   sessionStorage musica-comun:rutina-curso {r: rutina, i: paso, t0: cuándo empezó el paso (ms)}
 * Enlaces:
 *   /<app del primer paso>/?rutina=<paquete {r}>          compartir: quien lo abre la ve y puede empezarla
 *   <enlace del paso> + ?rutina=<paquete {r, i, t0}>      al pasar de paso (por si la otra app no comparte
 *                                                         la pestaña: iPhone con apps instaladas)
 * El paquete es el de Enlaces.empaquetar (JSON comprimido). Si enlaces.js no está cargado, lo carga.
 * Un paso lleva un enlace normal del kit (?bpm=, ?nota=…#h-bordon, #c=, #d=…), así que cada app lo recibe
 * como ya lo hace: este archivo no toca ninguna app.
 *
 * window.Rutina = { abrir(), cerrar(), empezar(rutina), siguiente(), anterior(), salir(), enCurso() }
 */
(function () {
  'use strict';
  if (window.Rutina) return;

  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/rutina.js')).replace(/[^/]*$/, '');
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const AQUI = location.pathname.split('/').filter(Boolean)[0] || '';
  const GUARDADAS = 'musica-comun:rutinas', CURSO = 'musica-comun:rutina-curso';
  const MAX_PASOS = 30;
  const uso = n => { try { window.Metricas && Metricas.uso && Metricas.uso(n); } catch (e) {} };

  // Apps del kit: [carpeta, nombre, icono]
  const APPS = [
    ['metronomo-flamenco', 'Metrónomo flamenco', '🪘'],
    ['metronomo-latino', 'Metrónomo latino', '🪇'],
    ['metronomo-cancion-autor', 'Metrónomo de canción de autor', '🎸'],
    ['metronomo-estilos', 'Metrónomo de estilos', '🥁'],
    ['afina', 'Afina', '🎚️'],
    ['practica', 'Practica', '🎧'],
    ['directo', 'Directo', '🎤'],
    ['aprende', 'Aprende', '📖']
  ];
  const app = c => APPS.find(a => a[0] === c);
  const nombreApp = c => { const a = app(c); return a ? (/^metronomo/.test(c) ? tr(a[1]) : a[1]) : ''; };
  const appDe = u => { const m = /^\/([^/?#]+)/.exec(u || ''); return m && app(m[1]) ? m[1] : ''; };

  const LATINAS = /^(es|ca|gl|eu|pt|fr|it|ro)$/.test(LANG);
  const NOTAS = LATINAS ? ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si']
                        : ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

  // ---------- almacenamiento ----------
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const ss = {
    get() { try { const v = sessionStorage.getItem(CURSO); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(v) { try { if (v) sessionStorage.setItem(CURSO, JSON.stringify(v)); else sessionStorage.removeItem(CURSO); } catch (e) {} }
  };
  const mias = () => ls.get(GUARDADAS, []).filter(valida);
  function guardar(r) {
    const l = mias(), i = l.findIndex(x => x.id === r.id);
    if (i >= 0) l[i] = r; else l.unshift(r);
    ls.set(GUARDADAS, l);
  }
  function borrar(id) { ls.set(GUARDADAS, mias().filter(x => x.id !== id)); }
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // Lo que llega de un enlace se limpia: solo enlaces del kit, textos cortos, minutos razonables
  function limpiar(r) {
    if (!r || typeof r !== 'object' || !Array.isArray(r.p)) return null;
    const p = r.p.slice(0, MAX_PASOS).map(x => ({
      u: limpiarEnlace(x && x.u),
      t: String((x && x.t) || '').slice(0, 200),
      m: Math.max(0, Math.min(180, Math.round(+(x && x.m) || 0)))
    })).filter(x => x.u || x.t);
    if (!p.length) return null;
    return { id: String(r.id || nuevoId()).slice(0, 24), n: String(r.n || '').slice(0, 80) || tr('Rutina'), p };
  }
  function valida(r) { return r && Array.isArray(r.p) && r.p.length; }
  // Un enlace de una app del kit (pegado o recibido) → '/app/…' (mismo sitio); si no, ''
  function limpiarEnlace(u) {
    if (!u) return '';
    let x;
    try { x = new URL(String(u).trim(), location.href); } catch (e) { return ''; }
    const propio = x.origin === location.origin || x.hostname === 'rvillalba1983.github.io';
    if (!propio || !/^https?:$/.test(x.protocol)) return '';
    x.searchParams.delete('rutina');
    const ruta = x.pathname + x.search + x.hash;
    return appDe(ruta) ? ruta : '';
  }

  // ---------- Enlaces (empaquetar, compartir, QR, aviso): enlaces.js, cargado si falta ----------
  function cargar(src) {
    return new Promise(ok => {
      const s = document.createElement('script');
      s.charset = 'utf-8'; s.src = src;
      s.onload = s.onerror = () => ok();
      document.head.appendChild(s);
    });
  }
  let pEnlaces = null;
  function enlaces() {
    if (window.Enlaces) return Promise.resolve(window.Enlaces);
    if (!pEnlaces) pEnlaces = (LANG !== 'es' && window.I18N ? cargar(BASE + 'enlaces-i18n/' + LANG + '.js') : Promise.resolve())
      .then(() => cargar(BASE + 'enlaces.js')).then(() => window.Enlaces);
    return pEnlaces;
  }
  let pTextos = null;
  function textos() {
    if (!pTextos) pTextos = LANG === 'es' || !window.I18N ? Promise.resolve() : cargar(BASE + 'rutina-i18n/' + LANG + '.js');
    return pTextos;
  }
  function aviso(t, ms) { enlaces().then(E => { if (E) E.aviso(t, ms); }); }

  // ---------- diseño: el de la app que lo abre (como Créditos) ----------
  function color(el, prop) {
    for (; el; el = el.parentElement) {
      const c = getComputedStyle(el)[prop];
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return '';
  }
  function diseno() {
    const raiz = getComputedStyle(document.documentElement), cuerpo = getComputedStyle(document.body);
    const v = n => raiz.getPropertyValue(n).trim();
    const h = document.querySelector('h1') || document.querySelector('h2');
    return {
      fondo: color(document.body, 'backgroundColor') || color(document.documentElement, 'backgroundColor') || '#fff',
      tinta: cuerpo.color || '#222',
      letra: cuerpo.fontFamily,
      titulo: h ? getComputedStyle(h).fontFamily : cuerpo.fontFamily,
      acento: v('--almagra') || v('--cinta') || v('--madera') || v('--acento') || v('--amarilla') || cuerpo.color
    };
  }
  function variables(el) {
    const d = diseno();
    el.style.cssText += `;--ru-fondo:${d.fondo};--ru-tinta:${d.tinta};--ru-letra:${d.letra};--ru-titulo:${d.titulo};--ru-acento:${d.acento}`;
  }
  const CSS = `
.rutinas{position:fixed;inset:0;z-index:2147481000;overflow:auto;-webkit-overflow-scrolling:touch;
  background:var(--ru-fondo);color:var(--ru-tinta);font-family:var(--ru-letra);line-height:1.45;animation:ru-entra .25s ease}
@keyframes ru-entra{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rutinas,.ru-barra{animation:none}}
.ru-caja{max-width:760px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 18px max(40px,env(safe-area-inset-bottom))}
.ru-cab{position:sticky;top:0;display:flex;align-items:center;gap:12px;padding:12px 0;margin-bottom:6px;
  background:var(--ru-fondo);border-bottom:2px solid var(--ru-acento);z-index:1}
.ru-cab h2{flex:1;margin:0;font:400 clamp(1.5rem,6vw,2.2rem)/1.1 var(--ru-titulo);color:inherit;overflow-wrap:anywhere}
.rutinas h3{margin:22px 0 8px;font:400 1.2rem/1.2 var(--ru-titulo);color:var(--ru-acento)}
.ru-intro{margin:12px 0 4px;opacity:.82}
.ru-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px;padding:0 14px;
  border-radius:999px;cursor:pointer;border:2px solid currentColor;background:transparent;color:inherit;
  font:600 .95rem/1.1 var(--ru-letra);text-decoration:none}
.ru-b:hover,.ru-b:focus-visible{background:var(--ru-acento);border-color:var(--ru-acento);color:var(--ru-fondo)}
.ru-b.ru-fuerte{background:var(--ru-acento);border-color:var(--ru-acento);color:var(--ru-fondo)}
.ru-b.ru-fuerte:hover{filter:brightness(1.08)}
.ru-b.ru-mini{min-width:40px;min-height:40px;padding:0 10px}
.ru-acciones{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}
.ru-lista{list-style:none;margin:0;padding:0}
.ru-lista>li{padding:14px 0;border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.ru-nombre{font-weight:700;font-size:1.08rem;overflow-wrap:anywhere}
.ru-dato{opacity:.75;font-size:.92rem}
.ru-pasos{margin:8px 0 0;padding-inline-start:1.6em}
.ru-pasos li{margin:4px 0}
.ru-pasos .ru-app{font-weight:700}
.ru-vacio{opacity:.75;font-style:italic}
.ru-editor label{display:block;font-weight:700;margin:12px 0 4px}
.ru-editor input,.ru-editor select{font:inherit;color:inherit;background:color-mix(in srgb,var(--ru-fondo) 85%,currentColor 15%);
  border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:10px;min-height:44px;padding:6px 10px;
  box-sizing:border-box;max-width:100%}
.ru-editor input[type=text],.ru-editor input[type=url]{width:100%}
.ru-paso{margin:12px 0;padding:12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:14px}
.ru-paso-cab{display:flex;align-items:center;gap:6px;font-weight:700}
.ru-paso-cab span{flex:1}
.ru-fila{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
.ru-fila>div{flex:1 1 180px;min-width:0}
.ru-fila>div.ru-corto{flex:0 1 110px}
.ru-fila label{margin-top:8px}
.ru-error{color:var(--ru-acento);font-weight:700;margin:10px 0 0}
html.rutinas-abierto,html.rutinas-abierto body{overflow:hidden}
.ru-barra{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147480000;
  width:min(720px,calc(100vw - 16px));box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:8px 10px 8px 14px;
  background:var(--ru-fondo);color:var(--ru-tinta);font-family:var(--ru-letra);border:2px solid var(--ru-acento);border-radius:18px;
  box-shadow:0 10px 30px rgba(0,0,0,.32);animation:ru-sube .3s ease}
@keyframes ru-sube{from{opacity:0;transform:translate(-50%,14px)}to{opacity:1;transform:translateX(-50%)}}
.ru-barra .ru-que{flex:1;min-width:0;line-height:1.25}
.ru-barra .ru-donde{font-size:.78rem;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ru-barra .ru-texto{font-weight:700;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ru-barra .ru-reloj{font:700 1.05rem/1 ui-monospace,'DM Mono',monospace;font-variant-numeric:tabular-nums;padding:6px 8px;
  border-radius:10px;background:color-mix(in srgb,var(--ru-acento) 16%,transparent)}
.ru-barra.ru-cumplido .ru-reloj{background:var(--ru-acento);color:var(--ru-fondo);animation:ru-late 1s ease 3}
@keyframes ru-late{50%{transform:scale(1.12)}}
.ru-barra .ru-b{min-height:40px;padding:0 12px}
.ru-barra .ru-sig{background:var(--ru-acento);border-color:var(--ru-acento);color:var(--ru-fondo);white-space:nowrap}
@media (max-width:560px){.ru-barra{flex-wrap:wrap;gap:6px 8px}.ru-barra .ru-que{flex:1 1 100%;order:-1}
  .ru-barra .ru-sig{flex:1}}
body.ru-con-barra{padding-bottom:calc(var(--ru-alto,100px) + 20px)!important}
body.ru-con-barra .enlaces-aviso{bottom:calc(max(10px,env(safe-area-inset-bottom)) + var(--ru-alto,100px) + 10px);z-index:2147480001}
@media print{.ru-barra{display:none}}`;
  function estilo() {
    if (document.getElementById('rutina-css')) return;
    const s = document.createElement('style');
    s.id = 'rutina-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function el(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function boton(texto, clase, accion, titulo) {
    const b = el('button', 'ru-b' + (clase ? ' ' + clase : ''), texto);
    b.type = 'button';
    if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
    if (accion) b.addEventListener('click', accion);
    return b;
  }

  // ---------- describir un paso ----------
  function describir(p) {
    const a = appDe(p.u);
    let donde = a ? nombreApp(a) : '';
    if (a === 'afina' && /#h-bordon/.test(p.u)) {
      const n = /[?&]nota=(\d+)/.exec(p.u);
      donde += ' · ' + tr('Bordón en una nota') + (n ? ' (' + NOTAS[+n[1] % 12] + ')' : '');
    } else if (a === 'afina' && /#h-afinador/.test(p.u)) donde += ' · ' + tr('Afinar');
    const b = /[?&]bpm=(\d+)/.exec(p.u);
    if (b) donde += ' · ' + b[1] + ' BPM';
    // enlace «este compás» sin comprimir (#c=j…): se puede leer aquí mismo
    const c = /#c=j([\w-]+)/.exec(p.u);
    if (c) try {
      const d = JSON.parse(atob(c[1].replace(/-/g, '+').replace(/_/g, '/')));
      const info = window.FlamencoMarcajes && FlamencoMarcajes.info && FlamencoMarcajes.info[d.p];
      donde += ' · ' + (info && info.nombre ? tr(info.nombre) : String(d.p).charAt(0).toUpperCase() + String(d.p).slice(1).replace(/-/g, ' ')) + (d.b ? ' · ' + d.b + ' BPM' : '');
    } catch (e) {}
    return { app: a, donde, icono: a ? app(a)[2] : '📝' };
  }
  const minutos = r => r.p.reduce((s, x) => s + (x.m || 0), 0);
  function resumen(r) {
    const m = minutos(r);
    return r.p.length + ' ' + tr(r.p.length === 1 ? 'paso' : 'pasos') + (m ? ' · ' + m + ' min' : '');
  }
  function listaPasos(r) {
    const ol = el('ol', 'ru-pasos');
    r.p.forEach(p => {
      const d = describir(p), li = el('li');
      li.append(el('span', 'ru-app', d.icono + ' ' + (d.donde || tr('Sin app: solo el texto'))));
      if (p.m) li.append(' · ' + p.m + ' min');
      if (p.t) { li.append(el('br')); const t = el('span', '', p.t); t.dir = 'auto'; li.append(t); }
      ol.append(li);
    });
    return ol;
  }

  // ---------- enlaces de la rutina ----------
  async function enlaceCompartir(r) {
    const E = await enlaces();
    const a = r.p.map(x => appDe(x.u)).find(Boolean) || AQUI || 'afina';
    const limpio = { id: r.id, n: r.n, p: r.p.map(x => { const o = { t: x.t, m: x.m }; if (x.u) o.u = x.u; return o; }) };
    return '/' + a + '/?rutina=' + await E.empaquetar({ r: limpio });
  }
  async function compartir(r) {
    const E = await enlaces();
    uso('rutina:compartir');
    E.compartirEnlace(await enlaceCompartir(r), tr('Rutina') + ': ' + r.n);
  }
  async function qr(r) {
    const E = await enlaces();
    E.mostrarQR(await enlaceCompartir(r), tr('Rutina') + ': ' + r.n);
  }

  // ---------- en curso ----------
  function enCurso() { const c = ss.get(); return c && valida(c.r) ? c : null; }
  let yendo = false;   // ya se está abriendo otro paso: un segundo toque no salta dos pasos
  async function irA(c) {
    if (yendo) return;
    ss.set(c);
    const p = c.r.p[c.i];
    if (!p.u) { pintarBarra(); return; }
    // mismo enlace que ya está abierto: no recargar
    const ahora = location.pathname + location.search + location.hash;
    if (p.u === ahora) { pintarBarra(); return; }
    yendo = true;
    if (barra) barra.querySelectorAll('button').forEach(b => { b.disabled = true; });
    let paquete = '';
    try { const E = await enlaces(); paquete = await E.empaquetar(c); } catch (e) {}
    const u = new URL(p.u, location.href);
    if (paquete) u.searchParams.set('rutina', paquete);
    location.assign(u.pathname + u.search + u.hash);
  }
  function empezar(r) {
    r = limpiar(r);
    if (!r) return;
    cerrar(false);
    uso('rutina:empezar');
    irA({ r, i: 0, t0: Date.now() });
  }
  function siguiente() {
    const c = enCurso(); if (!c || yendo) return;
    if (c.i >= c.r.p.length - 1) return terminar();
    irA({ r: c.r, i: c.i + 1, t0: Date.now() });
  }
  function anterior() {
    const c = enCurso(); if (!c || c.i === 0 || yendo) return;
    irA({ r: c.r, i: c.i - 1, t0: Date.now() });
  }
  function terminar() {
    ss.set(null); quitarBarra();
    uso('rutina:terminada');
    aviso(tr('Rutina terminada. ¡Buen trabajo!'), 6000);
  }
  function salir() { ss.set(null); quitarBarra(); }

  // ---------- barra del paso en curso ----------
  let barra = null, reloj = null, avisado = false;
  // alto de la barra: la página deja ese hueco abajo y los avisos salen encima
  function medir() { if (barra) document.documentElement.style.setProperty('--ru-alto', barra.offsetHeight + 'px'); }
  addEventListener('resize', medir);
  function quitarBarra() {
    clearInterval(reloj); reloj = null;
    if (barra) barra.remove();
    barra = null;
    document.body.classList.remove('ru-con-barra');
  }
  function pintarBarra() {
    const c = enCurso();
    quitarBarra();
    if (!c) return;
    estilo();
    const p = c.r.p[c.i], d = describir(p), ultimo = c.i === c.r.p.length - 1;
    barra = el('div', 'ru-barra');
    barra.setAttribute('role', 'region');
    barra.setAttribute('aria-label', tr('Rutina') + ': ' + c.r.n);
    variables(barra);
    const que = el('div', 'ru-que');
    const donde = el('div', 'ru-donde', tr('Rutina') + ' «' + c.r.n + '» · ' + tr('Paso') + ' ' + (c.i + 1) + '/' + c.r.p.length + (d.donde ? ' · ' + d.donde : ''));
    const texto = el('div', 'ru-texto', p.t || d.donde || '');
    donde.dir = texto.dir = 'auto';
    que.append(donde, texto);
    const r = el('span', 'ru-reloj');
    r.setAttribute('role', 'timer');
    const atras = boton('◀', 'ru-mini', anterior, tr('Anterior'));
    if (c.i === 0) atras.disabled = true, atras.style.opacity = .4;
    const sig = boton(ultimo ? '✓ ' + tr('Terminar') : tr('Siguiente paso') + ' ▶', 'ru-sig', siguiente);
    const x = boton('✕', 'ru-mini', salir, tr('Salir de la rutina'));
    barra.append(que, r, atras, sig, x);
    document.body.appendChild(barra);
    document.body.classList.add('ru-con-barra');
    medir();
    avisado = false;
    const tic = () => {
      const pasado = Math.max(0, (Date.now() - (c.t0 || Date.now())) / 1000);
      const total = (p.m || 0) * 60;
      const s = total ? Math.max(0, total - pasado) : pasado;
      r.textContent = (total && s === 0 ? '0:00' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'));
      if (total && pasado >= total && !avisado) {
        avisado = true;
        barra.classList.add('ru-cumplido');
        if (document.visibilityState === 'visible') aviso(tr('¡Tiempo! Pasa al siguiente paso cuando quieras.'), 6000);
        try { navigator.vibrate && navigator.vibrate([180, 90, 180]); } catch (e) {}
      }
    };
    tic();
    reloj = setInterval(tic, 1000);
  }

  // ---------- panel «Rutinas» (#rutinas) ----------
  let capa = null, foco = null, conHistoria = false;
  function abrir(historia) {
    if (capa) return;
    foco = document.activeElement;
    conHistoria = !!historia;
    capa = 'cargando';
    textos().then(() => pintarPanel(lista));
  }
  function cerrar(boton) {
    if (!capa || capa === 'cargando') return;
    capa.remove(); capa = null;
    document.documentElement.classList.remove('rutinas-abierto');
    if (location.hash === '#rutinas') {
      if (boton && conHistoria) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
    }
    if (foco && foco.focus) try { foco.focus({ preventScroll: true }); } catch (e) {}
  }
  function pintarPanel(contenido, titulo) {
    estilo();
    if (!capa || capa === 'cargando') {
      capa = el('div', 'rutinas');
      capa.setAttribute('role', 'dialog');
      capa.setAttribute('aria-modal', 'true');
      capa.setAttribute('aria-labelledby', 'rutinas-titulo');
      variables(capa);
      capa.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.stopPropagation(); cerrar(true); }
        if (e.key === 'Tab') {
          const f = capa.querySelectorAll('a[href],button:not([disabled]),input,select');
          if (!f.length) return;
          const pri = f[0], ult = f[f.length - 1];
          if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
          else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
        }
      });
      document.body.appendChild(capa);
      document.documentElement.classList.add('rutinas-abierto');
    }
    capa.textContent = '';
    const caja = el('div', 'ru-caja');
    const cab = el('div', 'ru-cab');
    const h2 = el('h2', '', titulo || tr('Rutinas'));
    h2.id = 'rutinas-titulo'; h2.dir = 'auto';
    const x = boton('✕ ' + tr('Cerrar'), '', () => cerrar(true));
    cab.append(h2, x);
    caja.append(cab);
    contenido(caja);
    capa.append(caja);
    capa.scrollTop = 0;
    const f = caja.querySelector('input,.ru-fuerte') || x;
    try { f.focus({ preventScroll: true }); } catch (e) {}
  }

  function lista(caja) {
    caja.append(el('p', 'ru-intro', tr('Una lista de pasos que te lleva de una app a otra: afinar, compás, el tema al 80 %… Compártela con un enlace.')));
    const acc = el('div', 'ru-acciones');
    acc.append(boton('＋ ' + tr('Nueva rutina'), 'ru-fuerte', () => pintarPanel(c => editor(c, null), tr('Nueva rutina'))));
    caja.append(acc);
    caja.append(el('h3', '', tr('Mis rutinas')));
    const l = mias();
    if (!l.length) {
      caja.append(el('p', 'ru-vacio', tr('Aún no tienes rutinas.')));
      const e = el('div', 'ru-acciones');
      e.append(boton(tr('Añadir un ejemplo'), '', () => { guardar(ejemplo()); pintarPanel(lista); }));
      caja.append(e);
      return;
    }
    const ul = el('ul', 'ru-lista');
    l.forEach(r => {
      const li = el('li');
      const n = el('div', 'ru-nombre', r.n); n.dir = 'auto';
      li.append(n, el('div', 'ru-dato', resumen(r)), listaPasos(r));
      const a = el('div', 'ru-acciones');
      a.append(
        boton('▶ ' + tr('Empezar'), 'ru-fuerte', () => empezar(r)),
        boton('🔗 ' + tr('Compartir enlace'), '', () => compartir(r)),
        boton('▦ ' + tr('Código QR'), '', () => qr(r)),
        boton('✎ ' + tr('Editar'), '', () => pintarPanel(c => editor(c, r), tr('Editar'))),
        boton('🗑', 'ru-mini', () => { borrar(r.id); pintarPanel(lista); }, tr('Borrar'))
      );
      li.append(a);
      ul.append(li);
    });
    caja.append(ul);
  }

  // Ejemplo para empezar (textos en el idioma de la app)
  function ejemplo() {
    return { id: nuevoId(), n: tr('Calentamiento de guitarra'), p: [
      { u: '/afina/#h-afinador', t: tr('Afina la guitarra'), m: 3 },
      { u: '/metronomo-flamenco/#c=jeyJwIjoiYnVsZXJpYXMiLCJtIjoiYnVsZXJpYXMtY3VlbnRhIiwiYiI6MTIwfQ', t: tr('Compás de bulerías: empieza lento y sube poco a poco'), m: 10 },   // bulerías, «los 12 tiempos», 120
      { u: '/practica/', t: tr('Tu tema al 80 % de velocidad'), m: 15 },
      { u: '/aprende/', t: tr('Repasa una lección'), m: 5 }
    ] };
  }

  // ---------- editor ----------
  // Tipos de paso del desplegable «Dónde»
  function tipos() {
    const t = [
      ['afinar', '🎚️ Afina · ' + tr('Afinar')],
      ['bordon', '🎚️ Afina · ' + tr('Bordón en una nota')]
    ];
    APPS.filter(a => /^metronomo/.test(a[0])).forEach(a => t.push(['m:' + a[0], a[2] + ' ' + tr(a[1])]));
    t.push(['a:practica', '🎧 Practica'], ['a:directo', '🎤 Directo'], ['a:aprende', '📖 Aprende'],
      ['enlace', '🔗 ' + tr('Otro enlace del kit')], ['texto', '📝 ' + tr('Sin app: solo el texto')]);
    return t;
  }
  // de un paso guardado a lo que enseña el editor
  function aEditor(p) {
    const u = p.u || '', a = appDe(u);
    const q = (k) => { const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(u); return m ? decodeURIComponent(m[1]) : ''; };
    if (!u) return { tipo: 'texto' };
    if (u === '/afina/#h-afinador' || u === '/afina/') return { tipo: 'afinar' };
    if (/^\/afina\/\?nota=\d+#h-bordon$/.test(u)) return { tipo: 'bordon', nota: +q('nota') % 12 };
    if (/^metronomo/.test(a) && /^\/[^/]+\/(\?bpm=\d+)?$/.test(u)) return { tipo: 'm:' + a, bpm: q('bpm') };
    if (['practica', 'directo', 'aprende'].includes(a) && u === '/' + a + '/') return { tipo: 'a:' + a };
    return { tipo: 'enlace', enlace: u };
  }
  // de lo que hay en el editor a un enlace
  function deEditor(e) {
    if (e.tipo === 'texto') return '';
    if (e.tipo === 'afinar') return '/afina/#h-afinador';
    if (e.tipo === 'bordon') return '/afina/?nota=' + ((+e.nota || 0) % 12) + '#h-bordon';
    if (e.tipo.startsWith('m:')) { const b = Math.round(+e.bpm); return '/' + e.tipo.slice(2) + '/' + (b >= 20 && b <= 400 ? '?bpm=' + b : ''); }
    if (e.tipo.startsWith('a:')) return '/' + e.tipo.slice(2) + '/';
    return limpiarEnlace(e.enlace);
  }

  function editor(caja, original) {
    const r = original ? JSON.parse(JSON.stringify(original)) : { id: nuevoId(), n: '', p: [] };
    const pasos = r.p.length ? r.p.map(p => Object.assign(aEditor(p), { t: p.t, m: p.m })) : [{ tipo: 'afinar', t: '', m: 3 }];
    const f = el('div', 'ru-editor');
    const ln = el('label', '', tr('Nombre de la rutina'));
    const nombre = el('input'); nombre.type = 'text'; nombre.maxLength = 80; nombre.value = r.n; nombre.dir = 'auto';
    nombre.id = 'ru-nombre'; ln.htmlFor = 'ru-nombre';
    f.append(ln, nombre);
    const zona = el('div');
    f.append(zona);
    const error = el('p', 'ru-error'); error.setAttribute('role', 'alert');

    function campo(et, control, corto) {
      const d = el('div', corto ? 'ru-corto' : '');
      const l = el('label', '', et);
      const id = 'ru-c' + Math.random().toString(36).slice(2, 8);
      control.id = id; l.htmlFor = id;
      d.append(l, control);
      return d;
    }
    function pintar() {
      zona.textContent = '';
      pasos.forEach((p, i) => {
        const caja = el('div', 'ru-paso');
        const cab = el('div', 'ru-paso-cab');
        cab.append(el('span', '', tr('Paso') + ' ' + (i + 1)));
        const sube = boton('↑', 'ru-mini', () => { pasos.splice(i - 1, 0, pasos.splice(i, 1)[0]); pintar(); }, tr('Subir'));
        const baja = boton('↓', 'ru-mini', () => { pasos.splice(i + 1, 0, pasos.splice(i, 1)[0]); pintar(); }, tr('Bajar'));
        const quita = boton('✕', 'ru-mini', () => { pasos.splice(i, 1); pintar(); }, tr('Quitar'));
        if (i === 0) sube.disabled = true;
        if (i === pasos.length - 1) baja.disabled = true;
        cab.append(sube, baja, quita);
        caja.append(cab);
        const fila = el('div', 'ru-fila');
        const sel = el('select');
        tipos().forEach(([v, t]) => { const o = el('option', '', t); o.value = v; sel.append(o); });
        sel.value = p.tipo;
        sel.addEventListener('change', () => { p.tipo = sel.value; pintar(); });
        fila.append(campo(tr('Dónde'), sel));
        if (p.tipo === 'bordon') {
          const n = el('select');
          NOTAS.forEach((t, k) => { const o = el('option', '', t); o.value = k; n.append(o); });
          n.value = p.nota || 0;
          n.addEventListener('change', () => { p.nota = +n.value; });
          fila.append(campo(tr('Nota'), n, true));
        }
        if (p.tipo.startsWith('m:')) {
          const b = el('input'); b.type = 'number'; b.min = 20; b.max = 400; b.inputMode = 'numeric'; b.value = p.bpm || ''; b.placeholder = '—';
          b.addEventListener('input', () => { p.bpm = b.value; });
          fila.append(campo('BPM', b, true));
        }
        const m = el('input'); m.type = 'number'; m.min = 0; m.max = 180; m.inputMode = 'numeric'; m.value = p.m || '';
        m.placeholder = '—';
        m.addEventListener('input', () => { p.m = Math.max(0, Math.min(180, Math.round(+m.value || 0))); });
        fila.append(campo(tr('Minutos'), m, true));
        caja.append(fila);
        if (p.tipo === 'enlace') {
          const u = el('input'); u.type = 'url'; u.value = p.enlace ? new URL(p.enlace, location.href).href : '';
          u.placeholder = tr('Pega aquí un enlace de una de las apps'); u.dir = 'ltr';
          u.addEventListener('input', () => { p.enlace = u.value; });
          caja.append(campo(tr('Enlace'), u));
        }
        const t = el('input'); t.type = 'text'; t.maxLength = 200; t.value = p.t || ''; t.dir = 'auto';
        t.addEventListener('input', () => { p.t = t.value; });
        caja.append(campo(tr('Qué hacer'), t));
        zona.append(caja);
      });
      const mas = el('div', 'ru-acciones');
      const anadir = boton('＋ ' + tr('Añadir paso'), '', () => { pasos.push({ tipo: 'a:practica', t: '', m: 5 }); pintar(); });
      if (pasos.length >= MAX_PASOS) anadir.disabled = true;
      mas.append(anadir);
      zona.append(mas);
    }
    pintar();
    const acc = el('div', 'ru-acciones');
    acc.append(
      boton('✓ ' + tr('Guardar'), 'ru-fuerte', () => {
        error.textContent = '';
        for (const p of pasos) if (p.tipo === 'enlace' && !deEditor(p)) { error.textContent = tr('Ese enlace no es de ninguna app del kit.'); return; }
        const n = limpiar({ id: r.id, n: nombre.value.trim(), p: pasos.map(p => ({ u: deEditor(p), t: (p.t || '').trim(), m: p.m })) });
        if (!nombre.value.trim() || !n) { error.textContent = tr('Ponle un nombre y al menos un paso.'); return; }
        guardar(n);
        uso('rutina:guardar');
        pintarPanel(lista);
      }),
      boton(tr('Cancelar'), '', () => pintarPanel(lista))
    );
    f.append(error, acc);
    caja.append(f);
  }

  // ---------- rutina recibida por enlace ----------
  function recibida(r) {
    abrirCon(caja => {
      caja.append(el('p', 'ru-intro', tr('Te han mandado una rutina') + ': ' + resumen(r)));
      caja.append(listaPasos(r));
      const a = el('div', 'ru-acciones');
      const ya = mias().some(x => x.id === r.id);
      a.append(
        boton('▶ ' + tr('Empezar'), 'ru-fuerte', () => { guardar(r); empezar(r); }),
        boton(ya ? '✓ ' + tr('Guardada en Mis rutinas') : tr('Guardar en mis rutinas'), '', e => {
          guardar(r); e.currentTarget.textContent = '✓ ' + tr('Guardada en Mis rutinas'); e.currentTarget.disabled = true;
        }),
        boton(tr('Ahora no'), '', () => cerrar(false))
      );
      caja.append(a);
    }, r.n);
    uso('rutina:recibida');
  }
  function abrirCon(contenido, titulo) {
    foco = document.activeElement; conHistoria = false;
    capa = 'cargando';
    textos().then(() => pintarPanel(contenido, titulo));
  }

  // ---------- al cargar ----------
  async function alCargar() {
    let u;
    try { u = new URL(location.href); } catch (e) { return; }
    const q = u.searchParams.get('rutina');
    if (q != null) {
      u.searchParams.delete('rutina');
      try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
      let d = null;
      try { const E = await enlaces(); d = await E.desempaquetar(q); } catch (e) {}
      const r = d && limpiar(d.r);
      if (!r) { await textos(); aviso(tr('Este enlace está incompleto o roto.'), 6000); }
      else if (d.i != null) {
        // viene de otro paso de la misma rutina
        const i = Math.max(0, Math.min(r.p.length - 1, Math.round(+d.i) || 0));
        ss.set({ r, i, t0: +d.t0 || Date.now() });
      } else {
        await textos();
        recibida(r);
      }
    }
    if (enCurso()) { await textos(); pintarBarra(); }
    if (location.hash === '#rutinas') abrir(false);
  }
  addEventListener('hashchange', () => {
    if (location.hash === '#rutinas') abrir(true);
    else if (capa && capa !== 'cargando') cerrar(false);
  });
  // otra pestaña no comparte la rutina en curso (sessionStorage es por pestaña); al volver atrás, se repinta
  addEventListener('pageshow', e => { if (e.persisted) { yendo = false; if (enCurso()) pintarBarra(); else quitarBarra(); } });

  window.Rutina = {
    abrir: () => { if (location.hash !== '#rutinas') location.hash = '#rutinas'; else abrir(true); },
    cerrar: () => cerrar(true), empezar, siguiente, anterior, salir, enCurso
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alCargar, { once: true });
  else alCargar();
})();
