/*
 * enlaces.js — Pasar datos de una app a otra con un enlace (nivel 1: cualquier app).
 *
 * Lito, 14-dic: el tempo que saca Practica se lleva al metrónomo, y el tono de la canción al bordón
 * de Afina. Todas las apps están en rvillalba1983.github.io, así que basta un enlace con datos
 * (/metronomo-flamenco/?bpm=92). Se abre en otra pestaña para no perder lo que suena en esta.
 *
 * window.Enlaces:
 *   METRONOMOS                     [{app, nombre}]  los cuatro metrónomos (nombre en español; se traduce)
 *   url(app, datos, ancla)         '/app/?clave=valor#ancla'
 *   abrir(app, datos, ancla)       la abre en otra pestaña
 *   recibir(nombre)                lee ?nombre= de la dirección y lo quita (al recargar no vuelve a aplicarse)
 *   encajarBpm(bpm, min, max)      mitad o doble hasta caer en [min, max] (el error típico al contar)
 *   menuMetronomos(boton, bpm)     menú junto al botón para elegir metrónomo; bpm: número o función
 *   aviso(texto)                   aviso corto abajo de la pantalla
 *   empaquetar(obj)  -> Promise<texto>   datos dentro de un enlace (JSON comprimido, base64url; 20-dic)
 *   desempaquetar(texto) -> Promise<obj>
 *   leerAncla(clave)               lee #clave=… de la dirección y lo quita
 *   compartirEnlace(dir, titulo)   en el móvil, Compartir (WhatsApp…); en el ordenador, lo copia
 *   mostrarQR(dir, titulo)         enseña el enlace como código QR (si cabe: hasta unos 1200 caracteres)
 *
 * Lito, 20-dic: «Compartir enlace» en todas las apps. Los metrónomos mandan «lo que suena ahora»
 * (#c= con palo/estilo, marcaje, tempo y, si es un marcaje propio guardado en el navegador, el marcaje
 * entero); Directo manda una canción o un concierto (#d=). Solo datos: el audio nunca va en un enlace.
 *
 * Al cargar en un metrónomo (página con #bpm y FlamencoMotor): si llega ?bpm=, pone ese tempo, llevado
 * a la mitad o al doble si hace falta para que encaje en el palo o estilo, y lo avisa.
 * No depende de ningún otro archivo común: si falta I18N o el motor, no hace nada.
 */
(function () {
  'use strict';
  if (window.Enlaces) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);

  // textos en el idioma de la página (inglés a mano; el resto, traducción automática desde el inglés)
  const yo = document.currentScript;
  const BASE = (yo && yo.src) || (location.origin + '/musica-comun/v1/base/enlaces.js');
  if (window.I18N && window.I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('enlaces-i18n/' + window.I18N.lang + '.js', BASE).href + '"><\/script>');
  }

  const METRONOMOS = [
    { app: 'metronomo-flamenco', nombre: 'Metrónomo flamenco' },
    { app: 'metronomo-latino', nombre: 'Metrónomo latino' },
    { app: 'metronomo-cancion-autor', nombre: 'Metrónomo de canción de autor' },
    { app: 'metronomo-estilos', nombre: 'Metrónomo de estilos' }
  ];

  function url(app, datos, ancla) {
    const u = new URL('/' + app + '/', location.origin);
    Object.keys(datos || {}).forEach(k => { if (datos[k] != null) u.searchParams.set(k, datos[k]); });
    return u.pathname + u.search + (ancla ? '#' + ancla : '');
  }
  function abrir(app, datos, ancla) {
    // un enlace con target=_blank (window.open con noopener devuelve null siempre y no se sabe si abrió)
    const a = document.createElement('a');
    a.href = url(app, datos, ancla); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function recibir(nombre) {
    let u;
    try { u = new URL(location.href); } catch (e) { return null; }
    if (!u.searchParams.has(nombre)) return null;
    const v = u.searchParams.get(nombre);
    u.searchParams.delete(nombre);
    try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    return v;
  }
  function encajarBpm(bpm, min, max) {
    let v = +bpm;
    if (!(v > 0) || !(min > 0) || !(max >= min)) return v;
    for (let i = 0; i < 3 && v > max && v / 2 >= min * 0.9; i++) v /= 2;
    for (let i = 0; i < 3 && v < min && v * 2 <= max * 1.1; i++) v *= 2;
    return v;
  }

  // ---------- estilo (lo justo, para que valga en cualquier app) ----------
  function estilo() {
    if (document.getElementById('enlaces-css')) return;
    const s = document.createElement('style');
    s.id = 'enlaces-css';
    s.textContent = `
.enlaces-menu{position:absolute;z-index:1000;min-width:240px;max-width:min(92vw,340px);padding:8px;border-radius:12px;
  background:#fffdf9;color:#1d1813;border:1px solid rgba(0,0,0,.14);box-shadow:0 12px 32px rgba(0,0,0,.28);font:inherit;font-size:15px}
.enlaces-menu p{margin:4px 8px 8px;font-size:13px;opacity:.75;line-height:1.35}
.enlaces-menu a{display:block;padding:11px 12px;border-radius:8px;color:inherit;text-decoration:none;font-weight:600;line-height:1.25}
.enlaces-menu a:hover,.enlaces-menu a:focus-visible{background:rgba(0,0,0,.07);outline:none}
.enlaces-menu a small{display:block;font-weight:400;opacity:.7;font-size:12.5px;margin-top:2px}
.enlaces-aviso{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1001;
  max-width:min(92vw,460px);padding:12px 18px;border-radius:12px;background:#1d1813;color:#f4eee3;font:inherit;font-size:15px;
  box-shadow:0 10px 30px rgba(0,0,0,.35);text-align:center;transition:opacity .3s}
@media (prefers-color-scheme:dark){.enlaces-menu{background:#241c15;color:#f1ebe2;border-color:rgba(255,255,255,.16)}
  .enlaces-menu a:hover,.enlaces-menu a:focus-visible{background:rgba(255,255,255,.09)}}`;
    document.head.appendChild(s);
  }

  let avisoT = 0;
  function aviso(texto, ms) {
    estilo();
    let a = document.querySelector('.enlaces-aviso');
    if (!a) { a = document.createElement('div'); a.className = 'enlaces-aviso'; a.setAttribute('role', 'status'); a.setAttribute('translate', 'no'); document.body.appendChild(a); }
    a.textContent = texto; a.style.opacity = 1;
    clearTimeout(avisoT);
    avisoT = setTimeout(() => { a.style.opacity = 0; setTimeout(() => a.remove(), 350); }, ms || 4500);
  }

  // ---------- menú para elegir metrónomo ----------
  let abierto = null;
  function cerrar() {
    if (!abierto) return;
    abierto.menu.remove();
    abierto.boton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', fuera, true);
    document.removeEventListener('keydown', tecla, true);
    abierto = null;
  }
  function fuera(e) { if (abierto && !abierto.menu.contains(e.target) && !abierto.boton.contains(e.target)) cerrar(); }
  function tecla(e) { if (e.key === 'Escape') { const b = abierto && abierto.boton; cerrar(); if (b) b.focus(); } }

  function menuMetronomos(boton, bpm) {
    if (abierto) { const era = abierto.boton; cerrar(); if (era === boton) return; }
    const v = Math.round(typeof bpm === 'function' ? bpm() : bpm);
    if (!(v > 0)) { aviso(tr('Aún no hay tempo para llevar.')); return; }
    estilo();
    const menu = document.createElement('div');
    menu.className = 'enlaces-menu';
    menu.setAttribute('role', 'menu');
    const p = document.createElement('p');
    p.textContent = tr('Se abre en otra pestaña con este tempo') + ': ' + v + ' BPM';
    menu.appendChild(p);
    const aqui = location.pathname.split('/').filter(Boolean)[0] || '';
    METRONOMOS.filter(m => m.app !== aqui).forEach(m => {
      const a = document.createElement('a');
      a.href = url(m.app, { bpm: v });
      a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('role', 'menuitem');
      a.textContent = tr(m.nombre);
      a.addEventListener('click', () => setTimeout(cerrar, 0));
      menu.appendChild(a);
    });
    document.body.appendChild(menu);
    const r = boton.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    let x = r.left + window.scrollX, y = r.bottom + window.scrollY + 6;
    x = Math.max(window.scrollX + 8, Math.min(x, window.scrollX + document.documentElement.clientWidth - w - 8));
    if (r.bottom + h + 12 > window.innerHeight && r.top > h + 12) y = r.top + window.scrollY - h - 6;
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
    boton.setAttribute('aria-expanded', 'true');
    abierto = { menu, boton };
    setTimeout(() => { document.addEventListener('pointerdown', fuera, true); document.addEventListener('keydown', tecla, true); }, 0);
    const primero = menu.querySelector('a'); if (primero) primero.focus({ preventScroll: true });
  }

  // ---------- datos dentro del enlace ----------
  function b64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function deB64url(t) {
    const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  async function pasar(bytes, flujo) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flujo)).arrayBuffer());
  }
  // 'z' + deflate (CompressionStream) o 'j' + JSON tal cual si el navegador no sabe comprimir
  async function empaquetar(obj) {
    const json = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) { try { return 'z' + b64url(await pasar(json, new CompressionStream('deflate-raw'))); } catch (e) {} }
    return 'j' + b64url(json);
  }
  async function desempaquetar(t) {
    t = String(t || '');
    const tipo = t.charAt(0), b = deB64url(t.slice(1));
    const bytes = tipo === 'z' ? await pasar(b, new DecompressionStream('deflate-raw')) : tipo === 'j' ? b : null;
    if (!bytes) throw new Error('enlace');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function leerAncla(clave) {
    const m = location.hash.match(new RegExp('(?:^#|&)' + clave + '=([^&]*)'));
    if (!m) return null;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
    return decodeURIComponent(m[1]);
  }
  async function compartirEnlace(direccion, titulo) {
    const u = new URL(direccion, location.href).href;
    const tactil = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    if (navigator.share && tactil) {
      try { await navigator.share({ title: titulo || document.title, url: u }); return 'compartido'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
    }
    try { await navigator.clipboard.writeText(u); aviso(tr('Enlace copiado: pégalo donde quieras')); return 'copiado'; }
    catch (e) { aviso(u, 15000); return 'mostrado'; }
  }
  // Código QR del enlace (librería qrcode-generator, MIT, en lib/; se carga solo cuando se pide)
  const MAX_QR = 1200;
  let libQR = null;
  function cargarQR() {
    if (window.qrcode) return Promise.resolve();
    return libQR || (libQR = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = new URL('lib/qrcode.js', BASE).href;
      s.onload = ok; s.onerror = () => { libQR = null; mal(new Error('qr')); };
      document.head.appendChild(s);
    }));
  }
  async function mostrarQR(direccion, titulo) {
    const u = new URL(direccion, location.href).href;
    if (u.length > MAX_QR) { aviso(tr('Este enlace es demasiado largo para un código QR: compártelo como enlace'), 7000); return 'largo'; }
    try { await cargarQR(); } catch (e) { aviso(tr('No se pudo preparar el código QR')); return 'error'; }
    const q = window.qrcode(0, 'L'); q.addData(u); q.make();
    const n = q.getModuleCount(), m = 4, NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.style.cssText = 'width:min(78vw,340px);height:auto;display:block;background:#fff;border-radius:8px';
    const fondo = document.createElementNS(NS, 'rect');
    fondo.setAttribute('width', n + 2 * m); fondo.setAttribute('height', n + 2 * m); fondo.setAttribute('fill', '#fff');
    svg.appendChild(fondo);
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
    const tr_ = document.createElementNS(NS, 'path');
    tr_.setAttribute('d', d); tr_.setAttribute('fill', '#000');
    svg.appendChild(tr_);
    const fondoP = document.createElement('div');
    fondoP.className = 'enlaces-qr'; fondoP.setAttribute('translate', 'no');
    fondoP.setAttribute('role', 'dialog'); fondoP.setAttribute('aria-modal', 'true');
    fondoP.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px';
    const caja = document.createElement('div');
    caja.style.cssText = 'background:#222;color:#fff;border-radius:14px;padding:18px;max-width:92vw;text-align:center;font:16px/1.4 system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;gap:12px';
    const h = document.createElement('strong'); h.textContent = titulo || tr('Código QR');
    const p = document.createElement('div'); p.style.cssText = 'font-size:14px;opacity:.85'; p.textContent = tr('Que lo escanee con la cámara de otro móvil');
    const cerrar = document.createElement('button');
    cerrar.type = 'button'; cerrar.textContent = tr('Cerrar');
    cerrar.style.cssText = 'font:inherit;padding:8px 22px;border-radius:999px;border:0;background:#fff;color:#000;cursor:pointer';
    caja.append(h, svg, p, cerrar); fondoP.appendChild(caja); document.body.appendChild(fondoP);
    const fin = () => { fondoP.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = e => { if (e.key === 'Escape') fin(); };
    document.addEventListener('keydown', tecla);
    cerrar.addEventListener('click', fin);
    fondoP.addEventListener('click', e => { if (e.target === fondoP) fin(); });
    cerrar.focus();
    return 'mostrado';
  }
  const roto = () => aviso(tr('Este enlace está incompleto o roto.'));

  // ---------- metrónomos: compartir y recibir «lo que suena ahora» ----------
  const esMetronomo = () => document.getElementById('bpm') && window.FlamencoMotor && window.FlamencoApp && window.FlamencoMarcajes;
  function nombreMarcaje(p, id) {
    const m = (window.FlamencoMarcajes[p] || []).find(x => x.id === id);
    return m ? tr(m.nombre) : '';
  }
  function botonCompartir() {
    if (!esMetronomo() || document.getElementById('compartirCompas')) return;
    const ref = document.getElementById('revisarCompas') || document.getElementById('misGrabaciones') || document.getElementById('contarVoz');
    if (!ref) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'compartirCompas';
    b.textContent = '🔗 ' + tr('Compartir enlace');
    b.title = tr('Manda un enlace con lo que suena ahora: quien lo abra lo tendrá igual');
    ref.after(b);
    const q = document.createElement('button');
    q.type = 'button'; q.className = 'conmutar'; q.id = 'qrCompas';
    q.textContent = '▦ ' + tr('Código QR');
    q.title = tr('Que lo escanee con la cámara de otro móvil');
    b.after(q);
    async function compas() {
      const e = window.FlamencoMotor.estado(), P = window.MarcajesPropios;
      const d = { p: e.palo, m: e.marcaje, b: Math.round(+document.getElementById('bpm').value || e.bpm || 0) };
      const propio = P && P.buscar ? P.buscar(e.marcaje) : null;
      // un marcaje propio que solo está en este navegador viaja entero (los de la web ya los ve todo el mundo)
      if (propio && propio.origen !== 'web' && P.limpio) { const x = P.limpio(propio); if (x) { delete x.autor; delete x.autorNombre; d.d = x; } }
      const app = location.pathname.split('/').filter(Boolean)[0] || '';
      const info = window.FlamencoMarcajes.info && window.FlamencoMarcajes.info[e.palo];
      const titulo = [info && info.nombre ? tr(info.nombre) : '', nombreMarcaje(e.palo, e.marcaje), d.b + ' BPM'].filter(Boolean).join(' · ');
      return { dir: url(app, {}, 'c=' + await empaquetar(d)), titulo };
    }
    b.addEventListener('click', async () => { const c = await compas(); compartirEnlace(c.dir, c.titulo); });
    q.addEventListener('click', async () => { const c = await compas(); mostrarQR(c.dir, c.titulo); });
  }
  async function compasRecibido() {
    if (!esMetronomo()) return;
    const t = leerAncla('c');
    if (!t) return;
    let d;
    try { d = await desempaquetar(t); } catch (e) { roto(); return; }
    const M = window.FlamencoMarcajes, P = window.MarcajesPropios;
    if (!d || !M[d.p]) { roto(); return; }
    if (d.d && P && P.guardarLocal && !(P.buscar && P.buscar(d.d.id))) { try { P.guardarLocal(Object.assign({}, d.d, { palo: d.p })); } catch (e) {} }
    const hay = () => M[d.p].some(x => x.id === d.m);
    // los marcajes de la web (Supabase) llegan un poco después de cargar la página
    if (!hay()) await new Promise(ok => {
      const f = () => { if (hay()) fin(); };
      const fin = () => { removeEventListener('flamenco:marcajes', f); clearTimeout(tt); ok(); };
      addEventListener('flamenco:marcajes', f);
      const tt = setTimeout(fin, 8000);
    });
    const id = hay() ? d.m : (M[d.p][0] && M[d.p][0].id);
    if (!id) { roto(); return; }
    window.FlamencoApp.elegirMarcaje(d.p, id);
    const rango = document.getElementById('bpm');
    if (d.b >= 20 && d.b <= 400) {
      rango.value = Math.round(Math.max(+rango.min || 1, Math.min(+rango.max || 999, d.b)));
      rango.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const info = M.info && M.info[d.p];
    aviso(tr('Enlace abierto') + ': ' + [info && info.nombre ? tr(info.nombre) : '', nombreMarcaje(d.p, id), rango.value + ' BPM'].filter(Boolean).join(' · '), 6000);
  }

  // ---------- recibir el tempo en un metrónomo ----------
  function tempoRecibido() {
    const rango = document.getElementById('bpm'), Motor = window.FlamencoMotor;
    if (!rango || !Motor || !Motor.estado) return;
    const q = recibir('bpm');
    const pedido = parseFloat(q);
    if (!(pedido >= 20 && pedido <= 400)) return;
    const palo = Motor.estado().palo;
    const info = window.FlamencoMarcajes && window.FlamencoMarcajes.info && window.FlamencoMarcajes.info[palo];
    const r = info && info.bpm;
    let v = r ? encajarBpm(pedido, r.min, r.max) : pedido;
    v = Math.round(Math.max(+rango.min || 1, Math.min(+rango.max || 999, v)));
    rango.value = v;
    rango.dispatchEvent(new Event('input', { bubbles: true }));
    const nombre = (info && info.nombre) ? ' · ' + tr(info.nombre) : '';
    aviso(tr('Tempo recibido') + ': ' + v + ' BPM' + nombre + (Math.round(pedido) !== v ? ' (' + tr('la canción va a') + ' ' + Math.round(pedido) + ')' : ''), 6000);
  }
  function alCargar() {
    try { tempoRecibido(); } catch (e) { console.warn(e); }
    compasRecibido().catch(e => console.warn(e));
  }
  // el botón va detrás de Grabar, Mis grabaciones y Revisa tu compás, que se ponen al cargar
  if (document.readyState === 'complete') setTimeout(botonCompartir, 0);
  else addEventListener('load', () => setTimeout(botonCompartir, 0), { once: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alCargar, { once: true });
  else setTimeout(alCargar, 0);

  window.Enlaces = { METRONOMOS, url, abrir, recibir, encajarBpm, menuMetronomos, aviso,
                     empaquetar, desempaquetar, leerAncla, compartirEnlace, mostrarQR };
})();
