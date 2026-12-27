/*
 * sw-base.js — Service worker común de las webs (PWA). Cada web tiene su sw.js, que solo dice:
 *   self.MUSICA_SW = { cache: 'compas-', fijos: [...] };   // prefijo de sus cachés y archivos fijos
 *   importScripts('/musica-comun/v1/base/sw-base.js');
 * - El código común (/musica-comun/…) se sirve desde la caché y se refresca por detrás: un arreglo
 *   en musica-comun llega a todas las webs en la siguiente visita sin tocarlas. Al abrir la app también se
 *   refrescan los archivos comunes que solo se cargan al usarlos (cámara, vídeo…): si no, seguían siendo
 *   los viejos junto a los demás ya nuevos.
 * - Si han pasado más de 10 días desde la última puesta al día y hay internet, al entrar se trae todo lo nuevo
 *   ANTES de enseñar la página (8 s como mucho; si tarda más, sigue por detrás y vale para la siguiente visita).
 *   Una app que se queda abierta esos días sin recargarse la recarga pwa.js al volver a ella.
 * - La página (index.html) va primero a la red para recoger siempre la última versión;
 *   sin conexión se sirve la guardada.
 * - Los recursos propios (js, css, img, con su ?v=N) se guardan al instalar leyendo index.html,
 *   y se sirven desde la caché; al cambiar de versión se borran los que ya no usa la página.
 * - Fuentes de Google y la librería de Supabase: caché y se refrescan por detrás.
 * - Grabaciones públicas de Supabase (jaleos y sonidos): caché para que suenen sin conexión.
 * - El resto de Supabase (login, base de datos) nunca pasa por la caché.
 * - Las voces que cuentan (…/voz/*.json) van a la caché de audio: no se borran al cambiar de versión.
 * - Audio compartido desde otra app (share_target del manifiesto, POST a ./?compartir): los archivos se
 *   guardan en la caché 'musica-compartido' (<app>/__compartido/<n>) y se salta a ./?compartido=<n>;
 *   recibir.js los pasa a «Mis grabaciones».
 * - Aviso para practicar (avisos.js): llega vacío; el texto está en la caché 'musica-avisos' de este aparato.
 */
const CFG = self.MUSICA_SW || {};
const PREFIJO = CFG.cache || 'musica-';
const ESTATICO = PREFIJO + 'estatico-v1';
const EXTERNO = PREFIJO + 'externo-v1';
const AUDIO = PREFIJO + 'audio-v1';
const BASE = new URL('./', self.location).href;
const COMUN = new URL('/musica-comun/', self.location).href;
const FIJOS = ['./', 'manifest.webmanifest', 'img/iconos/icono-192.png', 'img/iconos/icono-512.png',
  'img/iconos/icono-maskable-512.png', 'img/iconos/apple-touch-icon.png'].concat(CFG.fijos || []);

// Puesta al día: la fecha de la última completa se guarda en la propia caché
const DIAS = 10, ESPERA = 8000;
const FECHA = BASE + '__actualizada';
async function apuntarFecha() {
  await (await caches.open(ESTATICO)).put(FECHA, new Response(String(Date.now())));
}
async function caducada() {
  try {
    const r = await (await caches.open(ESTATICO)).match(FECHA);
    return !!r && Date.now() - Number(await r.text()) > DIAS * 864e5;   // sin fecha no se hace esperar: ya la pondrá esta visita
  } catch (_) { return false; }
}

// Rutas locales (con su ?v=) que pide index.html
function recursosDe(html) {
  const out = new Set();
  const re = /(?:src|href)="([^"#]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const u = new URL(m[1], BASE);
    if ((u.href.startsWith(BASE) || u.href.startsWith(COMUN)) && !u.pathname.endsWith('/')) out.add(u.href);
  }
  return [...out];
}

async function guardarVersion(html) {
  const c = await caches.open(ESTATICO);
  const urls = recursosDe(html).concat(FIJOS.map(f => new URL(f, BASE).href));
  await Promise.all(urls.map(u => c.match(u).then(h => h || c.add(u)).catch(() => {})));
  // Quitar lo que ya no usa esta versión de la página
  const vivos = new Set(urls);
  // Los diccionarios de idioma (i18n/xx.js) no salen en index.html: se guardan los de la versión actual
  // (la de js/config.js, o la de js/i18n.js en las webs sin config)
  const vi = (urls.find(u => /\/js\/(config|i18n)\.js\?/.test(u)) || '').split('?')[1];
  for (const req of await c.keys()) {
    if (vivos.has(req.url) || req.url === FECHA || req.url.startsWith(COMUN)) continue;   // lo común se refresca solo
    if (vi && /\/i18n\/[\w-]+\.js\?/.test(req.url) && req.url.split('?')[1] === vi) continue;
    await c.delete(req);
  }
}

// Los archivos comunes ya guardados que no pide index.html (los de /lib/ son grandes y no cambian)
async function refrescarSueltos(html) {
  const c = await caches.open(ESTATICO), pagina = new Set(recursosDe(html));
  const bien = await Promise.all((await c.keys()).filter(q => q.url.startsWith(COMUN) && !q.url.includes('/lib/') && !pagina.has(q.url))
    .map(q => fetch(q.url, { cache: 'no-cache' }).then(async r => { if (r.ok) await c.put(q, r); return r.status < 500; }).catch(() => false)));
  return bien.every(Boolean);
}

// Todo lo guardado que puede haberse quedado viejo: lo común (también lo que pide la página) y lo propio sin ?v=
// (manifiesto, iconos). Se cambia todo junto al final, para no mezclar archivos nuevos y viejos si se corta.
async function refrescarTodo(html) {
  const c = await caches.open(ESTATICO);
  const urls = new Set(recursosDe(html).filter(u => u.startsWith(COMUN)));
  for (const q of await c.keys()) {
    if (q.url.startsWith(COMUN) ? !q.url.includes('/lib/') : q.url !== BASE && q.url !== FECHA && !q.url.includes('?')) urls.add(q.url);
  }
  const nuevos = await Promise.all([...urls].map(async u => {
    const r = await fetch(u, { cache: 'no-cache' });
    if (r.ok) return [u, r];
    if (r.status === 404 || r.status === 410) return null;   // ya no existe: no impide dar el resto por actualizado
    throw new Error(r.status + ' ' + u);
  }));
  await Promise.all(nuevos.filter(Boolean).map(([u, r]) => c.put(u, r)));
  await apuntarFecha();
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const r = await fetch(new Request(BASE, { cache: 'reload' }));
    const html = await r.clone().text();
    await (await caches.open(ESTATICO)).put(BASE, r);
    await guardarVersion(html);
    await refrescarTodo(html).catch(() => refrescarSueltos(html));   // si falla algo, lo que se pueda; la app se instala igual
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const validas = [ESTATICO, EXTERNO, AUDIO];
    for (const k of await caches.keys()) if (k.startsWith(PREFIJO) && !validas.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function pagina(req, e) {
  try {
    const r = await fetch(req);
    if (r.ok) {
      const html = await r.clone().text();
      const c = await caches.open(ESTATICO);
      await c.put(BASE, r.clone());
      if (await caducada()) {
        const alDia = guardarVersion(html).then(() => refrescarTodo(html)).catch(() => {});
        e.waitUntil(alDia);
        await Promise.race([alDia, new Promise(ok => setTimeout(ok, ESPERA))]);
      } else {
        e.waitUntil(guardarVersion(html).then(() => refrescarSueltos(html)).then(bien => bien && apuntarFecha())); // en segundo plano
      }
    }
    return r;
  } catch (_) {
    return (await caches.match(BASE)) || Response.error();
  }
}

async function primeroCache(req, nombre) {
  const c = await caches.open(nombre);
  const h = await c.match(req);
  if (h) return h;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone());
  return r;
}

async function cacheYRefresca(req, nombre) {
  const c = await caches.open(nombre);
  const h = await c.match(req);
  // no-cache: pregunta al servidor (sin esperar los 10 min de caché de GitHub Pages) para que el arreglo llegue en la siguiente visita
  const red = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => h);
  return h || red;
}

// Lito, 20-dic: recibir un audio desde WhatsApp u otra app (menú Compartir de Android, app instalada)
async function recibirCompartido(req) {
  let n = 0;
  try {
    const datos = await req.formData();
    const c = await caches.open('musica-compartido');
    for (const f of datos.getAll('audio')) {
      if (!f || typeof f === 'string' || !f.size) continue;
      const clave = BASE + '__compartido/' + Date.now().toString(36) + '-' + (n++);
      await c.put(clave, new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream',
                                                     'X-Nombre': encodeURIComponent(f.name || 'audio') } }));
    }
  } catch (e) { console.warn('sw: no se pudo recibir lo compartido', e); }
  return Response.redirect(BASE + '?compartido=' + n, 303);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method === 'POST' && u.href.startsWith(BASE) && u.searchParams.has('compartir')) { e.respondWith(recibirCompartido(req)); return; }
  if (req.method !== 'GET') return;

  if (req.mode === 'navigate' && u.href.startsWith(BASE)) { e.respondWith(pagina(req, e)); return; }
  if (/\/voz\/[\w-]+\.json$/.test(u.pathname)) { e.respondWith(primeroCache(req, AUDIO)); return; }
  if (u.href.startsWith(COMUN)) { e.respondWith(cacheYRefresca(req, ESTATICO)); return; }
  if (u.href.startsWith(BASE)) { e.respondWith(primeroCache(req, ESTATICO)); return; }
  if (u.hostname.endsWith('.supabase.co')) {
    if (u.pathname.includes('/storage/v1/object/public/')) e.respondWith(primeroCache(req, AUDIO));
    return; // login, base de datos y API: siempre a la red
  }
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) {
    e.respondWith(cacheYRefresca(req, EXTERNO));
  }
});

// ---------- aviso para practicar (avisos.js) ----------
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let f = {};
    try { const r = await caches.match('/musica-comun/__aviso', { cacheName: 'musica-avisos' }); if (r) f = await r.json(); } catch (_) {}
    const a = new Date(), hoy = a.getFullYear() + '-' + String(a.getMonth() + 1).padStart(2, '0') + '-' + String(a.getDate()).padStart(2, '0');
    // siempre se enseña algo: el navegador retira el permiso a quien recibe un aviso y no lo muestra
    await self.registration.showNotification(f.titulo || 'Hora de practicar', {
      body: f.hecho && f.dia === hoy ? '🎉 ' + f.listo : f.texto || 'Unos minutos ya cuentan. Toca para empezar.',
      icon: BASE + 'img/iconos/icono-192.png', lang: f.lang || 'es', dir: 'auto', tag: 'practica'
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const v = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(BASE));
    return v ? v.focus() : self.clients.openWindow(BASE);
  })());
});
