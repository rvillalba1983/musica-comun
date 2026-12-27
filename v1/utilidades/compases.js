/*
 * compases.js — Nivel 2 «utilidades» (necesita nucleo.js): los marcajes y los sonidos de los 4 metrónomos, para usarlos desde
 * otra app. Lo usa Directo (el clic del escenario). No copia nada: lee marcajes.js y sonidos.js de cada metrónomo, cada
 * uno en su propio «window» de mentira para que no se pisen, y los guarda en la caché 'musica-compases' para tocar sin conexión.
 *
 * Un ritmo es la foto de un marcaje, pequeña, para guardarla en una canción y mandarla:
 *   {web, palo, nombre, marcaje, p: pulsos por compás, s: pasos por pulso, t: pulsos por tiempo del metrónomo,
 *    a: [pulsos acentuados, desde 1], e: [cómo se cuenta cada pulso] o null, pistas: {instrumento: 'un carácter por paso'}}
 *
 * Compases.WEBS                    [[id, nombre]]
 * Compases.limpio(x)               -> ritmo de fiar, o null (lo que llega de un enlace o archivo pasa por aquí)
 * Compases.fuerza(ritmo, inst, i)  -> 0..1
 * Compases.catalogo(web)           -> Promise [{id, nombre, bpm, marcajes: [{nombre, uso, nivel, texto, ritmo}]}]
 * Compases.preparar(ritmo)         -> Promise: carga los sonidos de su metrónomo (y los deja guardados)
 * Compases.guardado(web)           -> Promise<bool>: sus sonidos están en este aparato
 * Compases.sonar(ritmo, i, t, {destino, vol})  toca el paso i en el instante t. Devuelve false si sus sonidos no están cargados
 * Compases.elegir({ritmo, bpm, alElegir(ritmo, bpmHabitual)})   ventana para buscar, oír y elegir uno
 */
(function () {
  'use strict';
  const M = window.Musica;
  const WEBS = [['flamenco', 'Flamenco'], ['latino', 'Latino'], ['cancion-autor', 'Canción de autor'], ['estilos', 'Estilos']];
  const RUTA = w => '/metronomo-' + w + '/', CACHE = 'musica-compases';
  const LANG = (window.I18N && I18N.lang) || 'es';
  const AQUI = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/compases.js')).replace(/[^/]*$/, '');
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const esWeb = w => WEBS.some(x => x[0] === w);

  // ---------- el ritmo ----------
  const aLetra = v => Math.max(0, Math.min(35, Math.round((v || 0) * 35))).toString(36);
  const fuerza = (r, inst, i) => (parseInt((r.pistas[inst] || '')[i], 36) || 0) / 35;
  function deMarcaje(web, palo, nombre, m, t) {
    const pistas = {};
    Object.keys(m.pistas).forEach(k => { if (m.pistas[k].some(v => v > 0)) pistas[k] = m.pistas[k].map(aLetra).join(''); });
    // los acentos vienen según la cuenta (bulerías: 12, 3, 6…): aquí, por posición
    const a = (m.acentos || [1]).map(x => (m.etiquetas ? m.etiquetas.indexOf(x) + 1 : x)).filter(x => x > 0);
    return { web, palo, nombre, marcaje: m.nombre, p: m.pulsosPorCompas, s: m.subdivision, t, a: a.length ? a : [1], e: m.etiquetas ? m.etiquetas.slice() : null, pistas };
  }
  function limpio(x) {
    if (!x || typeof x !== 'object' || !esWeb(x.web)) return null;
    const ent = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null), txt = v => (typeof v === 'string' ? v.slice(0, 80) : '');
    const p = ent(x.p, 1, 32), s = ent(x.s, 1, 12), t = typeof x.t === 'number' && x.t > 0 && x.t <= 12 ? x.t : null;
    if (!p || !s || !t || !x.pistas || typeof x.pistas !== 'object') return null;
    const pistas = {};
    Object.keys(x.pistas).slice(0, 16).forEach(k => { const v = x.pistas[k]; if (/^[a-zA-Z0-9]{1,30}$/.test(k) && typeof v === 'string' && v.length === p * s && /^[0-9a-z]+$/.test(v)) pistas[k] = v; });
    if (!Object.keys(pistas).length) return null;
    const a = (Array.isArray(x.a) ? x.a : []).filter(v => ent(v, 1, p)).slice(0, p);
    const e = Array.isArray(x.e) && x.e.length === p ? x.e.map(v => (typeof v === 'number' && isFinite(v) ? v : txt(v).slice(0, 4))) : null;
    return { web: x.web, palo: txt(x.palo).replace(/[^\w-]/g, ''), nombre: txt(x.nombre), marcaje: txt(x.marcaje), p, s, t, a: a.length ? a : [1], e, pistas };
  }

  // ---------- leer los archivos de cada metrónomo ----------
  // De la caché si está (y se refresca por detrás, una vez por visita); si no, de la red
  const refrescado = new Set();
  async function traer(ruta) {
    const u = new URL(ruta, location.origin).href;
    const c = window.caches ? await caches.open(CACHE).catch(() => null) : null;
    const h = c && await c.match(u);
    const red = async () => {
      const r = await fetch(u, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status + ' ' + u);
      if (c) await c.put(u, r.clone()).catch(() => {});
      return r.text();
    };
    if (!h) { refrescado.add(u); return red(); }
    if (!refrescado.has(u)) { refrescado.add(u); red().catch(() => {}); }
    return h.text();
  }
  // Son archivos de estas mismas webs. Cada uno ve su propio «window», así no se pisan entre sí ni con la app
  const correr = (codigo, ventana) => { new Function('window', codigo)(ventana); return ventana; };
  const una = f => { const m = {}; return k => m[k] || (m[k] = f(k).catch(e => { delete m[k]; throw e; })); };

  // Como en i18n.js: en los diccionarios los números van como {0}, lo que va entre comillas como {q0} y los estilos como {p0}
  function traductor(dic, estilos) {
    const re = new RegExp('(?<![\\p{L}{])(' + estilos.sort((x, y) => y.length - x.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}}])', 'gu');
    return s => {
      if (!s || dic[s]) return dic[s] || s || '';
      const n = [], q = [], p = [];
      let k = s.replace(/«([^»]*)»|"([^"<>=]*)"|“([^”]*)”/g, (m, a, b, c) => m[0] + '{q' + (q.push(a != null ? a : b != null ? b : c) - 1) + '}' + m[m.length - 1])
        .replace(/(^|[^\w{-])(\d+(?:[.,]\d+)?)(?![\w}])/g, (m, a, x) => a + '{' + (n.push(x) - 1) + '}');
      if (!dic[k]) k = k.replace(re, x => '{p' + (p.push(x) - 1) + '}');
      return !dic[k] ? s : dic[k].replace(/\{([qp]?)(\d+)\}/g, (m, c, i) => { const v = (c === 'q' ? q : c === 'p' ? p : n)[i]; return v == null ? m : c === 'p' ? dic[v] || v : v; });
    };
  }

  const catalogo = una(async web => {
    const [comp, marc] = await Promise.all([traer('/musica-comun/v1/metronomo/complejos.js'), traer(RUTA(web) + 'js/marcajes.js')]);
    const v = {};
    correr(comp, v); correr(marc, v);
    const F = v.FlamencoMarcajes, dic = {};
    if (LANG !== 'es') {        // los nombres ya están traducidos en cada metrónomo
      const con = { I18N: { add: d => Object.assign(dic, d) } };
      await Promise.all([RUTA(web) + 'i18n/' + LANG + '.js', '/musica-comun/v1/metronomo/complejos-i18n/' + LANG + '.js']
        .map(r => traer(r).then(x => new Function('window', 'I18N', x)(con, con.I18N)).catch(() => {})));
    }
    const t = traductor(dic, Object.keys(F).map(k => (F.info[k] || {}).nombre).filter(n => n && n.length > 2));
    return Object.keys(F).map(id => {
      const inf = F.info[id] || {}, nombre = inf.nombre || id;
      return { id, nombre: t(nombre), bpm: (inf.bpm && inf.bpm.defecto) || 100, marcajes: F[id].map(m => ({
        nombre: t(m.nombre), nivel: m.nivel, texto: t(m.descripcion),
        ritmo: deMarcaje(web, id, nombre, m, m.pulsosPorTiempo || (F.pulsosPorTiempo ? F.pulsosPorTiempo(id) : 1)) })) };
    });
  });

  // ---------- sonar ----------
  const listos = {};              // web -> {S, g: su volumen, a: adónde está conectado}
  const sonidos = una(async web => {
    const [reales, sint] = await Promise.all([traer(RUTA(web) + 'js/sonidos-reales.js').catch(() => ''), traer(RUTA(web) + 'js/sonidos.js')]);
    const v = {};
    if (reales) correr(reales, v);
    correr(sint, v);
    const ctx = M.ctx(), g = ctx.createGain();
    v.FlamencoSonidos.init(ctx, g);
    return (listos[web] = { S: v.FlamencoSonidos, g, a: null });
  });
  const preparar = r => sonidos(r.web);
  async function guardado(web) {
    if (!window.caches) return false;
    const c = await caches.open(CACHE), v = await Promise.all(['js/sonidos.js', 'js/sonidos-reales.js'].map(f => c.match(new URL(RUTA(web) + f, location.origin).href)));
    return v.every(Boolean);
  }
  function sonar(r, i, t, o) {
    const x = listos[r.web];
    if (!x) return false;
    const d = (o && o.destino) || M.salida;
    if (x.a !== d) { if (x.a) x.g.disconnect(); x.g.connect(d); x.a = d; }
    x.g.gain.value = o && o.vol != null ? o.vol : 1;
    Object.keys(r.pistas).forEach(k => {
      const f = fuerza(r, k, i);
      if (f > 0) { try { x.S.play(k, t, { vel: f >= 0.99 ? 1 : f * (1 - Math.random() * 0.06), humano: 0.3 }); } catch (e) {} }   // un sonido que ya no exista no para el compás
    });
    return true;
  }

  // ---------- elegir ----------
  const CSS = `
  dialog.cmp{width:min(620px,100vw);max-width:100vw;height:min(760px,100dvh);max-height:100dvh;margin:auto;padding:0;border:1px solid var(--borde,#ccc);border-radius:16px;background:var(--panel,#fff);color:var(--texto,#222);font:inherit}
  @media(max-width:640px){dialog.cmp{width:100vw;height:100dvh;border:0;border-radius:0}}
  dialog.cmp::backdrop{background:rgba(0,0,0,.7)}
  .cmp-d{display:flex;flex-direction:column;height:100%}
  .cmp-cab{display:grid;gap:10px;padding:14px 18px;border-bottom:1px solid var(--borde,#ccc)}
  .cmp-cab>div:first-child{display:flex;justify-content:space-between;align-items:center;gap:10px}.cmp-cab h2{margin:0;font-size:1.4rem}
  .cmp button{font:inherit;color:inherit;cursor:pointer;min-height:44px;border:1px solid var(--borde,#ccc);border-radius:12px;background:var(--suelo,#f5f5f5);padding:6px 14px}
  .cmp-webs{display:flex;flex-wrap:wrap;gap:6px}.cmp button[aria-pressed=true]{background:var(--foco,#222);border-color:var(--foco,#222);color:var(--tinta,#fff);font-weight:700}
  .cmp-l{flex:1;overflow:auto;padding:4px 18px 20px}
  .cmp-l details{border-bottom:1px solid var(--borde,#ccc)}.cmp-l summary{cursor:pointer;font-weight:700;padding:12px 0}
  .cmp-m{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:8px 0}
  .cmp-m small{display:block;opacity:.75}.cmp-m .cmp-oir{min-width:48px}`;
  let estilo = false, textos = null;
  const cargarTextos = () => textos || (textos = LANG === 'es' ? Promise.resolve() : new Promise(ok => {
    const s = document.createElement('script'); s.charset = 'utf-8'; s.src = AQUI + 'compases-i18n/' + LANG + '.js'; s.onload = s.onerror = ok; document.head.appendChild(s);
  }));

  async function elegir(o) {
    await cargarTextos();
    if (!estilo) { estilo = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
    const d = document.createElement('dialog'); d.className = 'cmp';
    d.innerHTML = `<div class="cmp-d"><div class="cmp-cab"><div><h2>${esc(tr('Compás de la canción'))}</h2><button type="button" class="cmp-x" aria-label="${esc(tr('Cerrar'))}">✕</button></div>
      <div class="cmp-webs" role="group">${WEBS.map(([id, n]) => `<button type="button" data-w="${id}">${esc(tr(n))}</button>`).join('')}</div>
      <input type="search" class="cmp-q" placeholder="${esc(tr('Buscar un ritmo'))}" aria-label="${esc(tr('Buscar un ritmo'))}"></div><div class="cmp-l"></div></div>`;
    document.body.appendChild(d);
    const L = d.querySelector('.cmp-l'), q = d.querySelector('.cmp-q');
    let web = (o.ritmo && o.ritmo.web) || M.ajustes.get('compasesWeb', 'flamenco'), datos = [], prueba = null, id = 0;
    if (!esWeb(web)) web = 'flamenco';
    const parar = () => { if (!prueba) return; clearTimeout(id); prueba.b.textContent = '▶'; prueba.b.setAttribute('aria-pressed', 'false'); prueba = null; };
    async function oir(b, m, bpm) {
      const era = prueba && prueba.b === b;
      parar(); if (era) return;
      const yo = prueba = { b }; b.textContent = '■'; b.setAttribute('aria-pressed', 'true');
      try { M.emitir('parar-todo'); await preparar(m.ritmo); } catch (e) { parar(); M.aviso(tr('Hace falta internet la primera vez.')); return; }
      if (prueba !== yo) return;
      const ctx = M.ctx(), r = m.ritmo, dura = 60 / (bpm * r.t) / r.s;
      let t = ctx.currentTime + 0.08, i = 0;
      (function poner() {
        if (prueba !== yo || !d.open) return;
        while (t < ctx.currentTime + 0.15) { if (t > ctx.currentTime) sonar(r, i % (r.p * r.s), t); t += dura; i++; }
        id = setTimeout(poner, 25);
      })();
    }
    const plano = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    function pintar() {
      parar();
      d.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === web));
      const f = plano(q.value.trim());
      const l = datos.map((e, i) => [e, i, f && !plano(e.nombre).includes(f) ? e.marcajes.filter(m => plano(m.nombre).includes(f)) : e.marcajes]).filter(x => x[2].length);
      L.innerHTML = l.length ? l.map(([e, i, ms]) => `<details ${(f && l.length < 4) || (o.ritmo && o.ritmo.web === web && o.ritmo.palo === e.id && !f) ? 'open' : ''}><summary>${esc(e.nombre)}</summary>${ms.map(m => {
        const j = e.marcajes.indexOf(m), puesto = o.ritmo && o.ritmo.web === web && o.ritmo.palo === e.id && o.ritmo.marcaje === m.ritmo.marcaje;
        return `<div class="cmp-m"><button type="button" class="cmp-oir" data-i="${i}" data-j="${j}" aria-pressed="false" aria-label="${esc(tr('Escuchar'))}: ${esc(m.nombre)}">▶</button><span><b>${esc(m.nombre)}</b><small>${esc(m.texto)}</small></span>
          <button type="button" class="cmp-si" data-i="${i}" data-j="${j}" aria-pressed="${!!puesto}">${esc(tr(puesto ? 'Puesto' : 'Usar'))}</button></div>`;
      }).join('')}</details>`).join('') : `<p>${esc(tr('No hay ningún ritmo con ese nombre.'))}</p>`;
      const a = L.querySelector('details[open]'); if (a && !f) a.scrollIntoView({ block: 'start' }); else L.scrollTop = 0;
    }
    async function ver(w) {
      web = w; M.ajustes.set('compasesWeb', w); datos = []; pintar(); L.innerHTML = `<p>${esc(tr('Un momento…'))}</p>`;
      try { const x = await catalogo(w); if (web === w) { datos = x; pintar(); } }
      catch (e) { console.warn(e); if (web === w) L.innerHTML = `<p>${esc(tr('Hace falta internet la primera vez.'))}</p>`; }
    }
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('.cmp-x')) { d.close(); return; }
      const w = e.target.closest('[data-w]'); if (w) { ver(w.dataset.w); return; }
      const b = e.target.closest('[data-j]'); if (!b) return;
      const es = datos[b.dataset.i], m = es && es.marcajes[b.dataset.j]; if (!m) return;
      if (b.classList.contains('cmp-oir')) { oir(b, m, o.bpm || es.bpm); return; }
      d.close(); preparar(m.ritmo).catch(() => {});
      o.alElegir(JSON.parse(JSON.stringify(m.ritmo)), es.bpm);
    });
    d.addEventListener('close', () => { parar(); d.remove(); });
    let tq = 0; q.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(pintar, 150); });
    d.showModal();
    ver(web);
  }

  window.Compases = { WEBS, limpio, fuerza, catalogo, preparar, guardado, sonar, elegir };
})();
