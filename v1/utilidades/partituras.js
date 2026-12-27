/*
 * partituras.js — Partituras, fotos y PDF guardados en el aparato, y su visor para tocar (nivel 2: utilidades).
 * Usa v1/base/panel.js para sus textos (partituras-i18n/) y v1/base/lib/pdfjs/ para los PDF, que solo se carga al abrir uno.
 *
 * Cada página se guarda ya como imagen (2200 px de lado como mucho, unos 100–500 KB), no el PDF ni la foto original: ocupa
 * poco y en el escenario se ve al momento y sin conexión. A las de un PDF se les recortan los márgenes blancos.
 * IndexedDB 'musica-partituras', almacén 'hojas': {id, cambiada, paginas: [{b: Blob, w, h}]}. El id lo pone la app con su
 * nombre delante ('directo:<canción>'), porque la base es común a todas. Entra en la copia de seguridad (copia.js).
 *
 * window.Partituras:
 *   listo                Promise: ya se sabe qué ids tienen hojas
 *   hay(id)              -> bool, sin esperar
 *   leer(id), borrar(id), poner(id, paginas)   poner: cambia las que haya por estas (las que llegan con una canción)
 *   editor(caja, {id, nota, clase, alCambiar(numero, nombre)})   añadir, girar, ordenar y quitar. clase: la de los botones de la app;
 *                        nombre: el del archivo añadido, sin extensión. Devuelve {parar()}, para cuando se borra su dueño
 *   tira(cuerpo, caja, id, {zoom, alMover(pagina, total)})   -> Promise<visor | null>. cuerpo: lo que se desplaza; caja: dentro
 *                        visor: avanzar(), volver() (false si ya no hay más), zoom(factor) -> el nuevo, inicio(), cerrar()
 */
(function () {
  'use strict';
  if (window.Partituras) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/partituras.js')).replace(/[^/]*$/, '');
  const LIB = new URL('../base/lib/pdfjs/', DIR).href;
  const LADO = 2200, MAX = 30, PREGUNTAR = 8, TOPE = 700e3;      // px, páginas por canción, desde cuántas se pregunta cuáles y bytes por página
  const LANG = (window.I18N && I18N.lang) || 'es';
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  const falla = t => Object.assign(new Error(t), { para: true });     // error con un texto para la persona

  // ---------- guardar ----------
  let dbp = null;
  const ids = new Set();
  function abrir() {
    return dbp || (dbp = new Promise((ok, mal) => {
      const r = indexedDB.open('musica-partituras', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('hojas', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { dbp = null; mal(r.error); };
    }));
  }
  const tx = (modo, fn) => abrir().then(d => new Promise((ok, mal) => {
    const t = d.transaction('hojas', modo), r = fn(t.objectStore('hojas'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => mal(t.error);
  }));
  const leer = id => tx('readonly', s => s.get(id));
  const borrar = id => { ids.delete(id); return tx('readwrite', s => s.delete(id)); };
  async function guardar(r) {
    if (!r.paginas.length) return borrar(r.id);
    r.cambiada = Date.now();
    await tx('readwrite', s => s.put(r));
    ids.add(r.id);
  }
  const listo = tx('readonly', s => s.getAllKeys()).then(l => l.forEach(id => ids.add(id))).catch(e => console.warn('partituras:', e));

  // ---------- de archivo a páginas ----------
  function lienzo(w, h) {
    const c = el('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return [c, x];
  }
  const aBlob = (c, tipo, q) => new Promise((ok, mal) => c.toBlob(b => (b ? ok(b) : mal(new Error('toBlob'))), tipo, q));
  async function aPagina(c, dibujo) {
    const foto = async q => { const b = await aBlob(c, 'image/webp', q); return b.type === 'image/webp' ? b : aBlob(c, 'image/jpeg', q); };   // Safari no sabe crear WebP
    let b = await foto(0.82);
    if (dibujo) { const p = await aBlob(c, 'image/png'); if (p.size < b.size) b = p; }   // en líneas y letras a veces gana
    for (const q of [0.6, 0.4]) if (b.size > TOPE) { const p = await foto(q); if (p.size < b.size) b = p; }   // fotos con mucho grano
    const r = { b, w: c.width, h: c.height };
    c.width = c.height = 0;               // iPhone tarda en soltar la memoria de los lienzos
    return r;
  }
  // Quita márgenes blancos: a los lados y arriba hasta un 14 % (para no agrandar de más una hoja con poco texto); abajo, todo
  function recortar(c) {
    const w = 400, h = Math.max(1, Math.round(400 * c.height / c.width)), [m, x] = lienzo(w, h);
    x.drawImage(c, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) {
      if (d[i] + d[i + 1] + d[i + 2] > 720) continue;
      if (k < x0) x0 = k; if (k > x1) x1 = k; if (j < y0) y0 = j; y1 = j;
    }
    m.width = 0;
    if (x1 < 0) return c;
    const aire = w * 0.02;
    x0 = Math.min(Math.max(0, x0 - aire), w * 0.14); x1 = Math.max(Math.min(w, x1 + 1 + aire), w * 0.86);
    y0 = Math.min(Math.max(0, y0 - aire), h * 0.14); y1 = Math.max(Math.min(h, y1 + 1 + aire), y0 + h * 0.15);
    const e = c.width / w, [n, y] = lienzo((x1 - x0) * e, (y1 - y0) * e);
    y.drawImage(c, -Math.round(x0 * e), -Math.round(y0 * e));
    c.width = c.height = 0;
    return n;
  }
  async function deImagen(f) {
    const url = URL.createObjectURL(f);
    try {
      const im = new Image(); im.src = url; await im.decode();        // ya derecha: el navegador aplica el giro de la cámara
      const w = im.naturalWidth || 1200, h = im.naturalHeight || 1600, e = Math.min(1, LADO / Math.max(w, h)), [c, x] = lienzo(w * e, h * e);
      x.imageSmoothingQuality = 'high';
      x.drawImage(im, 0, 0, c.width, c.height);
      return await aPagina(c, f.type === 'image/png');
    } finally { URL.revokeObjectURL(url); }
  }
  async function girar(p) {
    const url = URL.createObjectURL(p.b);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const [c, x] = lienzo(p.h, p.w);
      x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(im, 0, 0);
      return await aPagina(c, p.b.type === 'image/png');
    } finally { URL.revokeObjectURL(url); }
  }
  let pdfjs = null;
  async function abrirPdf(f) {
    if (!pdfjs) {
      try {
        // el worker se pide desde la página: así pasa por el service worker, queda guardado y la próxima vez abre sin conexión
        const w = await fetch(LIB + 'pdf.worker.min.mjs'); if (!w.ok) throw new Error('worker ' + w.status);
        const url = URL.createObjectURL(new Blob([await w.blob()], { type: 'text/javascript' })), m = await import(LIB + 'pdf.min.mjs');
        m.GlobalWorkerOptions.workerSrc = url; pdfjs = m;
      } catch (e) { console.warn('partituras:', e); throw falla('Para abrir tu primer PDF hace falta internet.'); }
    }
    try {
      return await pdfjs.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false, enableXfa: false, standardFontDataUrl: LIB + 'standard_fonts/', useWorkerFetch: false }).promise;
    } catch (e) { throw e && e.name === 'PasswordException' ? falla('Este PDF tiene contraseña. Quítasela y vuelve a probar.') : e; }
  }
  async function dePdf(doc, n) {
    const p = await doc.getPage(n), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: LADO / Math.max(v1.width, v1.height) });
    const [c, x] = lienzo(v.width, v.height);
    await p.render({ canvasContext: x, viewport: v }).promise;
    p.cleanup();
    return aPagina(recortar(c), true);
  }
  // «3-5, 8» -> [3, 4, 5, 8]
  function rango(t, max) {
    const out = [];
    (t.match(/\d+(?:\s*[-–—]\s*\d+)?/g) || []).forEach(x => {
      const [a, b] = x.split(/[-–—]/).map(Number), fin = Math.min(b || a, max);
      for (let i = Math.max(1, a); i <= fin; i++) if (!out.includes(i)) out.push(i);
    });
    return out;
  }

  // ---------- textos y estilo ----------
  const CSS = `
.pt-t{margin:0 0 6px}.pt-nota{margin:6px 0;font-size:.88rem;opacity:.75}
.pt-b{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pt-est{margin:8px 0;font-weight:700}.pt-est:empty{display:none}
.pt-cual{margin:8px 0}.pt-cual input{width:9em}
.pt-l{list-style:none;margin:10px 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.pt-l:empty{display:none}
.pt-l li{display:flex;flex-direction:column;gap:6px;min-width:0}
.pt-l figure{margin:0;height:190px;display:grid;place-items:center;overflow:hidden;border-radius:8px;background:rgba(128,128,128,.18)}
.pt-l img{max-width:100%;max-height:190px;display:block;background:#fff}
.pt-l .pt-m{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.pt-l .pt-m button{min-width:0;min-height:44px;padding:0;border:1px solid rgba(128,128,128,.5);border-radius:8px;background:none;color:inherit;font:inherit;font-size:1.1rem;cursor:pointer}
.pt-l .pt-m button:disabled{opacity:.3}
.pt-tira{display:flex;flex-wrap:wrap;justify-content:safe center;align-items:flex-start;direction:ltr}
.pt-tira img{display:block;flex:none;height:auto;background:#fff;border:solid transparent;border-width:0 3px 6px;background-clip:padding-box;box-sizing:border-box}
.pt-tira.oscura img{filter:invert(1) hue-rotate(180deg)}`;
  let preparado = null;
  function preparar() {
    return preparado || (preparado = (async () => {
      const s = el('style', '', CSS); document.head.appendChild(s);
      if (window.PanelKit) await PanelKit.textos(new URL('partituras-i18n', DIR).href);
    })());
  }
  const megas = b => { const o = { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }, n = Math.max(b, 1e5) / 1e6; try { return new Intl.NumberFormat(LANG, o).format(n); } catch (e) { return new Intl.NumberFormat('es', o).format(n); } };
  const cuantas = n => tr(n === 1 ? '1 página' : n + ' páginas');

  // ---------- añadir y ordenar ----------
  function editor(caja, o) {
    let r = { id: o.id, paginas: [] }, vivo = true, ocupado = true, quitada = null, urls = [];
    caja.textContent = '';
    const raiz = el('div'), estado = el('p', 'pt-est'), cual = el('div', 'pt-b pt-cual'), lista = el('ul', 'pt-l');
    estado.setAttribute('role', 'status'); cual.hidden = true;
    caja.append(raiz);
    const boton = (t, f) => { const b = el('button', o.clase || '', t); b.type = 'button'; b.onclick = f; return b; };

    async function guardarYa(nombre) {
      if (!vivo) return;
      await guardar(r);
      if (o.alCambiar) o.alCambiar(r.paginas.length, nombre);
    }
    // una cosa cada vez: mientras se prepara una página no se puede mover otra
    async function hacer(f) {
      if (ocupado) return;
      ocupado = true; pintar();
      try { await f(); estado.textContent = ''; }
      catch (e) {
        if (!e || !e.para) console.warn('partituras:', e);
        estado.textContent = tr(e && e.para ? e.message : e && e.name === 'QuotaExceededError' ? 'No queda sitio en este aparato.' : 'No se pudo abrir. Prueba con un PDF, un JPG o un PNG.');
        const g = await leer(o.id).catch(() => null);      // lo que de verdad quedó guardado
        r = g || { id: o.id, paginas: [] };
      }
      ocupado = false; pintar();
    }
    function preguntar(n) {        // un cancionero entero: qué páginas son
      return new Promise(ok => {
        const i = el('input'), b = boton(tr('Añadir'), () => { const l = rango(i.value, n); if (l.length) fin(l); else i.focus(); });
        const fin = l => { cual.hidden = true; cual.textContent = ''; ok(l); };
        estado.textContent = tr(`Este PDF tiene ${n} páginas. ¿Cuáles son de esta canción?`);
        i.placeholder = '3-5'; i.setAttribute('translate', 'no'); i.setAttribute('aria-label', estado.textContent); i.autocomplete = 'off';
        i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } };
        cual.append(i, b, boton(tr('Cancelar'), () => fin([])));
        cual.hidden = false; i.focus();
      });
    }
    async function anadir(fs) {
      for (const f of fs) {
        const nombre = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
        const lleno = () => { if (r.paginas.length >= MAX) throw falla('Máximo 30 páginas por canción.'); };
        const meter = async p => { r.paginas.push(p); quitada = null; await guardarYa(nombre); pintar(); };
        lleno();
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
          estado.textContent = tr('Un momento…');
          const doc = await abrirPdf(f);
          try {
            const l = doc.numPages > PREGUNTAR ? await preguntar(doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
            for (let i = 0; i < l.length && vivo; i++) {
              lleno();
              estado.textContent = tr(`Preparando la página ${i + 1} de ${l.length}`);
              await meter(await dePdf(doc, l[i]));
            }
          } finally { doc.destroy(); }
        } else {
          estado.textContent = tr('Un momento…');
          await meter(await deImagen(f));
        }
      }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    function entrada(attrs) {
      const i = el('input'); i.type = 'file'; i.hidden = true; Object.assign(i, attrs);
      i.onchange = e => { e.stopPropagation(); const fs = [...i.files]; i.value = ''; if (fs.length) hacer(() => anadir(fs)); };
      return i;
    }
    const archivos = entrada({ accept: 'application/pdf,image/*', multiple: true }), camara = entrada({ accept: 'image/*' });
    camara.setAttribute('capture', 'environment');

    function pintar() {
      const viejas = urls; urls = [];
      b1.disabled = b2.disabled = ocupado;
      lista.textContent = '';
      r.paginas.forEach((p, i) => {
        const li = el('li'), fig = el('figure'), im = el('img'), m = el('div', 'pt-m'), n = i + 1;
        im.src = URL.createObjectURL(p.b); urls.push(im.src); im.alt = tr('Página ' + n); im.width = p.w; im.height = p.h; im.style.cssText = 'width:auto;height:auto';
        const b = (t, nombre, no, f) => { const x = el('button', '', t); x.type = 'button'; x.title = tr(nombre); x.setAttribute('aria-label', tr(nombre) + ' · ' + tr('Página ' + n)); x.disabled = ocupado || no; x.onclick = () => hacer(f); m.append(x); };
        const mover = a => async () => { r.paginas.splice(a, 0, r.paginas.splice(i, 1)[0]); await guardarYa(); };
        b('▲', 'Subir', !i, mover(i - 1));
        b('▼', 'Bajar', n === r.paginas.length, mover(i + 1));
        b('↻', 'Girar', false, async () => { r.paginas[i] = await girar(p); await guardarYa(); });
        b('✕', 'Quitar', false, async () => { quitada = [i, p]; r.paginas.splice(i, 1); await guardarYa(); });
        fig.append(im); li.append(fig, m); lista.append(li);
      });
      setTimeout(() => viejas.forEach(u => URL.revokeObjectURL(u)), 1000);
      resumen.textContent = r.paginas.length ? cuantas(r.paginas.length) + ' · ' + megas(r.paginas.reduce((s, p) => s + p.b.size, 0)) : '';
      deshacer.hidden = !quitada || ocupado;
    }
    const b1 = boton('', () => archivos.click()), b2 = boton('', () => camara.click()), resumen = el('span'), deshacer = boton('', () => hacer(async () => { r.paginas.splice(quitada[0], 0, quitada[1]); quitada = null; await guardarYa(); }));
    b1.disabled = b2.disabled = true; deshacer.hidden = true;
    b2.hidden = !(window.matchMedia && matchMedia('(pointer: coarse)').matches);      // en el ordenador abriría lo mismo
    preparar().then(async () => {
      const botones = el('div', 'pt-b');
      b1.textContent = tr('Añadir PDF o fotos'); b2.textContent = tr('Hacer una foto'); deshacer.textContent = tr('Deshacer');
      botones.append(b1, b2, resumen, deshacer);
      raiz.append(el('p', 'pt-t etiqueta', tr('Partituras y fotos')), botones, estado, cual, lista);
      if (o.nota) raiz.append(el('p', 'pt-nota', o.nota));
      raiz.append(archivos, camara);
      r = await leer(o.id).catch(() => null) || r;
      ocupado = false; pintar();
    });
    return { parar() { vivo = false; } };
  }

  // ---------- ver y pasar páginas ----------
  async function tira(cuerpo, caja, id, o) {
    await preparar();
    const r = await leer(id).catch(() => null);
    if (!r || !r.paginas || !r.paginas.length) return null;
    const t = el('div', 'pt-tira'), total = r.paginas.length;
    const ims = r.paginas.map((p, i) => {
      const im = el('img'); im.width = p.w; im.height = p.h; im.decoding = 'async'; im.draggable = false;
      im.alt = tr('Página ' + (i + 1)); im.src = URL.createObjectURL(p.b); t.append(im); return im;
    });
    caja.textContent = ''; caja.append(t);
    // sin zoom elegido: a lo ancho; en una pantalla grande y apaisada, dos páginas a la vez
    let z = o.zoom || (cuerpo.clientWidth >= 1000 && cuerpo.clientWidth > cuerpo.clientHeight ? (total > 1 ? 0.5 : 0.7) : 1), destino = null, reloj = 0;
    const poner = () => ims.forEach(im => { im.style.width = z * 100 + '%'; });
    poner();
    const tope = () => cuerpo.scrollHeight - cuerpo.clientHeight;
    const donde = () => (destino == null ? cuerpo.scrollTop : destino);       // dos pisadas seguidas cuentan como dos
    function filas() {
      const base = cuerpo.getBoundingClientRect().top - cuerpo.scrollTop, out = [];
      ims.forEach((im, i) => {
        const c = im.getBoundingClientRect(), a = c.top - base, u = out[out.length - 1];
        if (u && Math.abs(u.a - a) < 2) { u.b = Math.max(u.b, c.bottom - base); u.fin = i; } else out.push({ a, b: c.bottom - base, ini: i, fin: i });
      });
      return out;
    }
    function ir(y) {
      destino = Math.max(0, Math.min(tope(), y));
      clearTimeout(reloj); reloj = setTimeout(() => { destino = null; }, 700);
      cuerpo.scrollTo({ top: destino, behavior: 'smooth' });
      return true;
    }
    const aqui = (l, y) => { let i = l.length - 1; while (i > 0 && l[i].a > y + 8) i--; return i; };
    let ultima = '';
    function mover() {
      if (!o.alMover) return;
      const l = filas(), y = cuerpo.scrollTop, v = cuerpo.clientHeight;
      const f = y >= tope() - 8 ? l[l.length - 1] : l[aqui(l, y + v / 3)], s = (f.ini === f.fin ? f.ini + 1 : (f.ini + 1) + '-' + (f.fin + 1)) + '/' + total;
      if (s !== ultima) { ultima = s; o.alMover(s); }
    }
    cuerpo.addEventListener('scroll', mover, { passive: true });
    window.addEventListener('resize', mover);
    mover();
    return {
      avanzar() {
        const y = donde(), v = cuerpo.clientHeight, l = filas(), i = aqui(l, y);
        if (y >= tope() - 8) return false;
        if (l[i].b - y > v + 12) return ir(Math.min(y + v * 0.85, l[i].b - v));      // queda página: con un poco de lo ya visto
        return l[i + 1] ? ir(l[i + 1].a) : false;
      },
      volver() {
        const y = donde(), v = cuerpo.clientHeight, l = filas(), i = aqui(l, y);
        if (y <= 8) return false;
        if (y - l[i].a > 8) return ir(Math.max(i ? l[i].a : 0, y - v * 0.85));
        return ir(i ? Math.max(l[i - 1].a, l[i - 1].b - v) : 0);
      },
      zoom(f) {
        const antes = cuerpo.scrollTop / Math.max(1, cuerpo.scrollHeight);
        z = Math.max(0.3, Math.min(2.5, +(z * f).toFixed(3))); poner();
        destino = null; cuerpo.scrollTop = antes * cuerpo.scrollHeight; mover();
        return z;
      },
      inicio() { destino = null; cuerpo.scrollTop = 0; mover(); },
      cerrar() {
        cuerpo.removeEventListener('scroll', mover); window.removeEventListener('resize', mover); clearTimeout(reloj);
        ims.forEach(im => URL.revokeObjectURL(im.src)); t.remove();
      }
    };
  }

  window.Partituras = { listo, hay: id => ids.has(id), leer, borrar, poner: (id, paginas) => guardar({ id, paginas: paginas.slice(0, MAX) }), editor, tira };
})();
