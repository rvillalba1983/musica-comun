/*
 * rider.js — Rider técnico: plano de escenario, canales, monitores, material y notas, en papel, PDF, imagen o texto
 * (nivel 2: utilidades). Usa plano.js, v1/base/panel.js y v1/base/hoja.js. No guarda nada: lo hace la app. Textos en rider-i18n/.
 *
 * window.Rider:
 *   abrir({datos, contacto, pie: [líneas], otros: [{nombre, datos, contacto}], nota, guardar(datos|null, contacto), compartir(blob, nombre)})
 *     datos: los de plano.js y además {grupo, notas}; null = aún no hay (enseña por dónde empezar)
 *     contacto: aparte, para que la app no lo mande al compartir · pie: fecha, sala… (ya traducido) · otros: riders que se pueden copiar
 *     nota: texto sobre qué se comparte (ya traducido)
 *   normal(datos)   -> datos limpios
 */
(function () {
  'use strict';
  if (window.Rider) return;
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/rider.js')).replace(/[^/]*$/, '');
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const corto = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const normal = d => Object.assign(Plano.normal(d), { grupo: corto(d && d.grupo, 80), notas: corto(d && d.notas, 4000) });
  const CSS = `<style>
.ri svg{display:block;width:100%;height:auto;max-height:150mm;direction:ltr}
.ri .ri-cab{display:flex;justify-content:space-between;gap:6mm;align-items:baseline;border-bottom:.8mm solid #000;margin-bottom:4mm}
.ri .ri-cab p{text-align:end}
.ri .ma{columns:3;column-gap:6mm}.ri .ma div{break-inside:avoid;border-bottom:.2mm solid #888;padding:1mm 0;display:flex;justify-content:space-between;gap:2mm}
.ri .no{white-space:pre-wrap;overflow-wrap:anywhere}.ri h2{break-after:avoid}
.ri .n{width:10mm;font-weight:700}
</style>`;
  const con = x => tr(Plano.CONEXIONES[x.m]) + (x.v ? ' · 48 V' : '');
  const titulo = d => d.grupo || tr('Rider técnico');

  function hoja(d, contacto, pie, entero) {
    const l = Plano.canales(d), mo = Plano.monitores(d), ma = Plano.material(d);
    const tabla = (cols, filas) => `<table><thead><tr>${cols.map(x => `<th>${esc(tr(x))}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map((x, i) => `<td${i ? '' : ' class="n"'}>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    return CSS + `<div class="ri"><div class="ri-cab"><h1>${esc(titulo(d))}</h1><p>${pie.map(esc).join('<br>')}</p></div>${Plano.svg(d)}` + (!entero ? '' :
      (l.length ? `<h2>${esc(tr('Canales'))}</h2>` + tabla(['', 'Canal', 'Conexión', 'Nombre'], l.map(x => [x.n, x.nombre, con(x), x.quien])) : '')
      + (mo.length ? `<h2>${esc(tr('Monitores'))}</h2>` + tabla(['', 'Monitor', 'Para quién', 'Qué quiere oír'], mo.map(x => ['M' + x.n, tr(Plano.TIPOS[x.t].n), x.nom, x.oir])) : '')
      + (ma.length ? `<h2>${esc(tr('Material'))}</h2><div class="ma">${ma.map(x => `<div><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('')}</div>` : '')
      + (d.notas ? `<h2>${esc(tr('Notas para el técnico'))}</h2><p class="no">${esc(d.notas)}</p>` : '')
      + (contacto ? `<h2>${esc(tr('Contacto del grupo'))}</h2><p class="no">${esc(contacto)}</p>` : '')) + '</div>';
  }
  function texto(d, contacto, pie) {
    const out = [titulo(d)].concat(pie), l = Plano.canales(d), mo = Plano.monitores(d), ma = Plano.material(d);
    const bloque = (t, f) => { if (f.length) out.push('', tr(t).toUpperCase(), ...f); };
    bloque('Canales', l.map(x => `${x.n}. ${x.nombre} — ${con(x)}${x.quien ? ' (' + x.quien + ')' : ''}`));
    bloque('Monitores', mo.map(x => `M${x.n}. ${[tr(Plano.TIPOS[x.t].n), x.nom, x.oir].filter(Boolean).join(' — ')}`));
    bloque('Material', ma.map(x => `${x[1]} × ${x[0]}`));
    bloque('Notas para el técnico', d.notas ? [d.notas] : []);
    bloque('Contacto del grupo', contacto ? [contacto] : []);
    return out.join('\n');
  }

  async function abrir(o) {
    const P = window.PanelKit;
    await P.textos(new URL('rider-i18n', DIR).href);
    let d = o.datos ? normal(o.datos) : null, contacto = o.contacto || '';
    const guardar = () => o.guardar(d, contacto);

    function ver() {
      Hoja.abrir({
        titulo: tr('Rider técnico'),
        formatos: [{ id: 'todo', nombre: tr('Rider completo'), html: () => hoja(d, contacto, o.pie || [], true) }, { id: 'plano', nombre: tr('Plano de escenario'), html: () => hoja(d, contacto, o.pie || [], false) }],
        texto: () => texto(d, contacto, o.pie || []),
        extra(caja) {
          const z = P.el('div', 'pk-acciones'), b = P.boton(tr('Enviar el plano como imagen'), '', async () => {
            b.disabled = true;
            try { await o.compartir(await Plano.imagen(d), (titulo(d).toLowerCase().replace(/[\\/:*?"<>|\s]+/g, '-') || 'plano') + '.png'); }
            catch (e) { console.error(e); }
            b.disabled = false;
          });
          z.append(P.boton(tr('Seguir cambiando'), '', editar), b);
          caja.append(z);
        }
      });
    }

    function empezar(caja) {
      caja.append(P.el('p', '', tr('Dibuja cómo os colocáis y la app saca sola la lista de canales, monitores y material para el técnico de la sala.')), P.el('p', 'pl-sub', tr('Empezar con')));
      const z = P.el('div', 'pk-acciones');
      const con = (nuevo, tel) => { d = normal(nuevo); if (tel) contacto = tel; guardar(); editar(); };
      Plano.PLANTILLAS.forEach(t => z.append(P.boton([].concat(t.n).map(tr).join(' + '), '', () => con(Plano.dePlantilla(t.id)))));
      caja.append(z);
      if ((o.otros || []).length) {
        const y = P.el('div', 'pk-acciones');
        o.otros.forEach(x => { const b = P.boton(x.nombre, '', () => con(JSON.parse(JSON.stringify(x.datos)), x.contacto)); b.setAttribute('translate', 'no'); y.append(b); });
        caja.append(P.el('p', 'pl-sub', tr('O copiar el de otro concierto')), y);
      }
    }

    function editar() {
      P.abrir({ hash: '#rider', titulo: tr('Rider y plano de escenario'), pintar(caja) {
        if (!d) { empezar(caja); return; }
        const campo = (nombre, valor, filas, poner) => {
          const l = P.el('label', 'ri-campo', nombre), i = P.el(filas ? 'textarea' : 'input');
          if (filas) i.rows = filas; else i.autocomplete = 'off';
          i.value = valor; i.setAttribute('translate', 'no'); i.oninput = () => { poner(i.value); guardar(); };
          l.append(i); caja.append(l); return i;
        };
        const listo = () => { const z = P.el('div', 'pk-acciones'); z.append(P.boton(tr('Ver, imprimir o enviar'), 'pk-fuerte', ver)); return z; };
        caja.append(listo());
        campo(tr('Nombre del grupo'), d.grupo, 0, v => { d.grupo = v; }).maxLength = 80;
        Plano.editor(caja, { datos: d, alCambiar(n) { d = Object.assign(n, { grupo: d.grupo, notas: d.notas }); guardar(); } });
        const n = campo(tr('Notas para el técnico'), d.notas, 4, v => { d.notas = v; });
        n.maxLength = 4000; n.placeholder = tr('Por ejemplo: qué llevamos nosotros, qué pone la sala y cuánto tardamos en montar.');
        campo(tr('Contacto del grupo'), contacto, 0, v => { contacto = v; }).maxLength = 120;
        if (o.nota) caja.append(P.el('p', 'pk-nota', o.nota));
        const z = listo();
        const b = P.boton(tr('Borrar el rider'), '', () => {
          if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = tr('¿Seguro? Pulsa otra vez para borrar.'); setTimeout(() => { b.dataset.seguro = ''; b.textContent = tr('Borrar el rider'); }, 4000); return; }
          d = null; contacto = ''; guardar(); editar();
        });
        z.append(b); caja.append(z);
      } });
    }
    if (!document.getElementById('rider-css')) { const s = P.el('style'); s.id = 'rider-css'; s.textContent = '.ri-campo{display:flex;flex-direction:column;gap:3px;margin:14px 0;font-size:.88rem}.ri-campo input,.ri-campo textarea{font-family:inherit;font-size:1rem}.pl-sub{margin:16px 0 4px;font-weight:700}'; document.head.appendChild(s); }
    editar();
  }

  window.Rider = { abrir, normal };
})();
