/*
 * hoja.js — Hojas para imprimir o guardar en PDF (nivel 1: cualquier app). Usa panel.js, que carga él mismo si falta.
 * Textos en hoja-i18n/. El PDF lo hace el navegador (imprimir → guardar como PDF): vale para los 62 idiomas y no
 * hace falta ninguna librería.
 *
 * window.Hoja:
 *   abrir({titulo, formatos, opciones, nota, texto(), archivo})   panel con la hoja en papel y sus botones
 *     formatos: [{id, nombre, html(op) -> HTML (ya escapado), encajar}]   encajar: la letra tan grande como quepa en una página
 *     opciones: [{id, nombre, valor}]    casillas; op = {id: true|false}
 *     nota: texto pequeño encima (ya traducido) · extra(caja): añade algo entre la nota y la hoja
 *     alCerrar(): al cerrar el panel (para volver a donde se estaba)
 *     texto(op): lo que copia «Copiar el texto» · archivo: {nombre, tipo, datos()} lo que baja «Descargar»
 *   repintar()   vuelve a dibujar la hoja abierta (si han cambiado los datos)
 *   csv(filas)   -> texto CSV con BOM y punto y coma (se abre bien en Excel y en LibreOffice)
 */
(function () {
  'use strict';
  if (window.Hoja) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/hoja.js')).replace(/[^/]*$/, '');
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  // lo que cabe a la vez en A4 y en carta con 12 mm de margen
  const ANCHO = 186, ALTO = 250;
  const CSS = `
.hoja-marco{overflow:hidden;margin:16px 0 0;border-radius:4px;box-shadow:0 6px 24px rgba(0,0,0,.35);background:#fff}
.hoja-papel{box-sizing:border-box;width:${ANCHO}mm;background:#fff;color:#000;font:400 11pt/1.35 var(--pk-letra,sans-serif);text-align:start}
.hoja-marco .hoja-papel{transform-origin:0 0;padding:0;margin:12mm;min-height:${ALTO}mm}
[dir=rtl] .hoja-marco .hoja-papel{transform-origin:100% 0}
.hoja-papel *{color:inherit}
.hoja-papel h1{margin:0 0 3mm;font:400 20pt/1.1 var(--pk-titulo,sans-serif);color:#000}
.hoja-papel h2{margin:5mm 0 1.5mm;font:700 11pt/1.2 var(--pk-letra,sans-serif);color:#000}
.hoja-papel p{margin:0 0 2mm}
.hoja-papel table{width:100%;border-collapse:collapse}
.hoja-papel th{font-size:8.5pt;text-align:start;border-bottom:.6mm solid #000;padding:1mm 1.5mm}
.hoja-papel td{border-bottom:.2mm solid #888;padding:1.6mm 1.5mm;vertical-align:top;overflow-wrap:anywhere}
.hoja-papel tr{break-inside:avoid}
.hoja-op{display:inline-flex;gap:8px;align-items:center;min-height:44px;margin-inline-end:18px;cursor:pointer}
.hoja-op input{width:20px;height:20px}
#hoja-imprimir{display:none}
@page{margin:12mm}
@media print{
  html.con-hoja,html.con-hoja body{background:#fff!important;overflow:visible!important;height:auto!important;padding:0!important;margin:0!important}
  html.con-hoja body>*{display:none!important}
  html.con-hoja body>#hoja-imprimir{display:block!important}
  #hoja-imprimir .hoja-papel{width:100%;-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;

  function panel() {
    if (window.PanelKit) return Promise.resolve();
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.charset = 'utf-8'; s.src = DIR + 'panel.js'; s.onload = ok; s.onerror = mal;
      document.head.appendChild(s);
    });
  }
  let actual = null;

  // la letra más grande con la que todo cabe en una página
  function encajar(papel) {
    const mm = papel.getBoundingClientRect().width ? papel.offsetWidth / ANCHO : 3.78, tope = ALTO * mm;
    const dentro = papel.firstElementChild;
    let a = 12, b = 150;
    const cabe = t => { dentro.style.fontSize = t + 'px'; return dentro.offsetHeight <= tope && dentro.scrollWidth <= papel.clientWidth + 1; };
    if (!cabe(a)) { dentro.style.fontSize = '16px'; return; }     // no cabe ni pequeña: varias páginas
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (cabe(m)) a = m; else b = m; }
    dentro.style.fontSize = Math.floor(a) + 'px';
  }

  async function abrir(o) {
    await panel();
    const P = window.PanelKit;
    await P.textos(new URL('hoja-i18n', DIR).href);
    if (!document.getElementById('hoja-css')) { const s = P.el('style'); s.id = 'hoja-css'; s.textContent = CSS; document.head.appendChild(s); }
    const op = {};
    (o.opciones || []).forEach(x => { op[x.id] = !!x.valor; });
    let f = o.formatos[0];
    P.abrir({
      titulo: o.titulo, alCerrar: o.alCerrar,
      pintar(caja) {
        const marco = P.el('div', 'hoja-marco'), papel = P.el('div', 'hoja-papel');
        papel.setAttribute('translate', 'no');
        marco.append(papel);
        const pintar = () => {
          papel.style.transform = ''; papel.innerHTML = '<div>' + f.html(op) + '</div>';
          if (f.encajar) encajar(papel);
          const lado = papel.offsetWidth * (24 / ANCHO + 1), e = marco.clientWidth / lado;
          papel.style.transform = 'scale(' + e + ')';
          papel.style.margin = (12 / ANCHO * papel.offsetWidth * e) + 'px';
          marco.style.height = (papel.offsetHeight + papel.offsetWidth * 24 / ANCHO) * e + 'px';
        };
        actual = { pintar, papel };
        if (o.nota) caja.append(P.el('p', 'pk-nota', o.nota));
        if (o.formatos.length > 1) {
          const fila = P.el('div', 'pk-acciones');
          o.formatos.forEach(x => {
            const b = P.boton(x.nombre, x === f ? 'pk-fuerte' : '', () => {
              f = x; [...fila.children].forEach(y => { y.classList.toggle('pk-fuerte', y === b); y.setAttribute('aria-pressed', y === b); }); pintar();
            });
            b.setAttribute('aria-pressed', x === f);
            fila.append(b);
          });
          caja.append(fila);
        }
        (o.opciones || []).forEach(x => {
          const l = P.el('label', 'hoja-op'), i = P.el('input');
          i.type = 'checkbox'; i.checked = op[x.id];
          i.onchange = () => { op[x.id] = i.checked; pintar(); };
          l.append(i, P.el('span', '', x.nombre)); caja.append(l);
        });
        if (o.extra) o.extra(caja, pintar);
        const ac = P.el('div', 'pk-acciones');
        ac.append(P.boton(tr('Imprimir o guardar en PDF'), 'pk-fuerte', imprimir));
        if (o.texto) ac.append(P.boton(tr('Copiar el texto'), '', async e => {
          const b = e.currentTarget;
          try { await navigator.clipboard.writeText(o.texto(op)); b.textContent = tr('Copiado'); } catch (err) { b.textContent = tr('No se pudo copiar'); }
          setTimeout(() => { b.textContent = tr('Copiar el texto'); }, 2000);
        }));
        if (o.archivo) ac.append(P.boton(tr('Descargar para Excel'), '', () => {
          const a = P.el('a');
          a.href = URL.createObjectURL(new Blob([o.archivo.datos(op)], { type: o.archivo.tipo || 'text/csv' }));
          a.download = o.archivo.nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
        }));
        caja.append(ac, P.el('p', 'pk-nota', tr('En la pantalla de imprimir también puedes guardarla como PDF.')), marco);
        pintar();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (papel.isConnected) pintar(); });
        const alCambiar = () => { if (papel.isConnected) pintar(); else removeEventListener('resize', alCambiar); };
        addEventListener('resize', alCambiar);
      }
    });
  }

  // Se imprime esta misma página con todo escondido menos la hoja: en Android y iPhone imprimir un marco aparte falla.
  function imprimir() {
    let z = document.getElementById('hoja-imprimir');
    if (!z) { z = document.createElement('div'); z.id = 'hoja-imprimir'; document.body.appendChild(z); }
    z.textContent = '';
    const c = actual.papel.cloneNode(true), pk = getComputedStyle(actual.papel);
    c.removeAttribute('style');
    ['--pk-letra', '--pk-titulo'].forEach(v => c.style.setProperty(v, pk.getPropertyValue(v)));
    z.appendChild(c);
    document.documentElement.classList.add('con-hoja');
    window.print();
  }
  const quitar = () => { document.documentElement.classList.remove('con-hoja'); const z = document.getElementById('hoja-imprimir'); if (z) z.remove(); };
  addEventListener('afterprint', () => setTimeout(quitar, 500));

  const csv = filas => '\ufeff' + filas.map(f => f.map(x => {
    let t = String(x == null ? '' : x);
    if (/^[=+\-@]/.test(t)) t = "'" + t;                 // que la hoja de cálculo no lo tome por una fórmula
    return /[";\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }).join(';')).join('\r\n');

  window.Hoja = { abrir, csv, repintar: () => { if (actual && actual.papel.isConnected) actual.pintar(); } };
})();
