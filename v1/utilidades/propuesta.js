/*
 * propuesta.js — Tarjeta «Hoy te propongo» (nivel 2b; necesita nucleo.js): una lección al día, elegida por sorteo.
 * La web pone <section id="propuesta"></section>, carga este archivo antes que montar.js y le da sus estilos (.prop…).
 *
 * MusicaApp.propuesta = { progreso: 'clave de ajustes', antes: {id: [ids que conviene haber superado]} }
 *   El progreso es {<id>: {aciertos, de, cuando}}; superada = 80 % de aciertos. Se sortea entre MusicaApp.herramientas.
 * Sorteo: la mitad de las veces una lección nueva para la que ya se está listo; el resto, un reto empezado y sin
 * superar, un repaso (superada hace más de 10 días) o una sorpresa. Lo que no tenga candidatas no entra en el sorteo,
 * y las sorpresas solo salen cuando ya hay algo hecho.
 * Es la misma todo el día (fecha del aparato). «Otra» sortea de nuevo sin repetir; «Ocultar» la deja en un botón.
 * Todo se queda en el aparato: ajustes 'propuesta' {dia, id, tipo, vistas, hecha} y 'propuesta-oculta'.
 *
 * Escucha 'progreso' {id} (reto terminado) y emite 'propuesta' {id, tipo} al pulsar «Vamos».
 * Musica.propuesta.candidatas(progreso, ahora) y .sortear(progreso, ahora, vistas, azar): el sorteo, sin pantalla.
 * Textos en propuesta-i18n/, que se cargan con la página.
 */
(function () {
  'use strict';
  const M = window.Musica, C = M.APP.propuesta;
  if (!C) return;
  const aj = M.ajustes;
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/propuesta.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('propuesta-i18n/' + I18N.lang + '.js', DIR).href + '"><\/script>');
  }

  const REPASO = 10 * 24 * 3600 * 1000;
  const PESOS = { nueva: 50, reto: 20, repaso: 20, sorpresa: 10 };
  const TEXTOS = { nueva: 'Una lección nueva', reto: 'Un reto que se te resiste', repaso: 'Para repasar', sorpresa: 'Una sorpresa' };

  // ---------- sorteo ----------
  const lecciones = () => (M.APP.herramientas || []).filter(id => M.herramientas[id]);
  const superada = p => !!p && p.aciertos >= Math.ceil(p.de * 0.8);

  function candidatas(progreso, ahora) {
    const c = { nueva: [], reto: [], repaso: [], sorpresa: [] };
    const ids = lecciones(), empezado = ids.some(id => progreso[id]);
    ids.forEach(id => {
      const p = progreso[id];
      if (p && !superada(p)) c.reto.push(id);
      else if (p && ahora - (p.cuando || 0) > REPASO) c.repaso.push(id);
      else if (!p && ((C.antes || {})[id] || []).every(a => superada(progreso[a]))) c.nueva.push(id);
      else if (empezado) c.sorpresa.push(id);
    });
    return c;
  }

  function sortear(progreso, ahora, vistas, azar) {
    azar = azar || Math.random;
    const c = candidatas(progreso, ahora);
    const bolsas = Object.keys(PESOS).map(tipo => ({ tipo, ids: c[tipo].filter(id => !vistas.includes(id)) })).filter(b => b.ids.length);
    if (!bolsas.length) return null;
    let n = azar() * bolsas.reduce((s, b) => s + PESOS[b.tipo], 0);
    const b = bolsas.find(x => (n -= PESOS[x.tipo]) < 0) || bolsas[bolsas.length - 1];
    return { id: b.ids[Math.floor(azar() * b.ids.length)], tipo: b.tipo };
  }
  M.propuesta = { candidatas, sortear };

  // ---------- la de hoy ----------
  function hoy() {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  }
  function nueva(vistas) {
    const pr = aj.get(C.progreso, {}), ahora = Date.now();
    let s = sortear(pr, ahora, vistas);
    if (!s && vistas.length) { vistas = vistas.slice(-1); s = sortear(pr, ahora, vistas); }      // ya salieron todas: vuelta a empezar
    if (!s) return null;
    const e = { dia: hoy(), id: s.id, tipo: s.tipo, vistas: vistas.concat(s.id), hecha: false };
    aj.set('propuesta', e);
    return e;
  }
  function actual() {
    const e = aj.get('propuesta', null);
    return e && e.dia === hoy() && TEXTOS[e.tipo] && Array.isArray(e.vistas) && lecciones().includes(e.id) ? e : nueva([]);
  }

  // ---------- tarjeta ----------
  function montar() {
    const caja = document.getElementById('propuesta');
    if (!caja) return;
    let pintada = '';
    const boton = (clase, texto, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = clase; b.textContent = texto;
      b.addEventListener('click', fn);
      return b;
    };
    const poner = (etiqueta, clase, texto) => {
      const e = document.createElement(etiqueta);
      e.className = clase; e.textContent = texto;
      return e;
    };

    function pintar(foco) {
      const e = actual();
      pintada = hoy();
      caja.textContent = '';
      caja.hidden = !e;
      if (!e) return;
      const oculta = !!aj.get('propuesta-oculta', false);
      caja.classList.toggle('prop-cerrada', oculta);
      if (oculta) {
        caja.append(boton('prop-abrir', 'Hoy te propongo', () => { aj.set('propuesta-oculta', false); pintar('.prop-ir'); }));
      } else {
        const h = M.herramientas[e.id];
        const cab = document.createElement('div'), bot = document.createElement('div'), ir = poner('a', 'boton prop-ir', 'Vamos');
        cab.className = 'prop-cab'; bot.className = 'prop-botones';
        cab.append(poner('h2', 'prop-hoy', 'Hoy te propongo'),
          boton('prop-ocultar', 'Ocultar', () => { aj.set('propuesta-oculta', true); pintar('.prop-abrir'); }));
        ir.href = '#h-' + e.id;
        ir.addEventListener('click', () => M.emitir('propuesta', { id: e.id, tipo: e.tipo }));
        bot.append(ir, boton('boton prop-otra', 'Otra', () => { nueva(e.vistas); pintar('.prop-otra'); }));
        caja.append(cab, poner('p', 'prop-tipo prop-' + e.tipo, TEXTOS[e.tipo]), poner('h3', 'prop-titulo', h.titulo), poner('p', 'prop-resumen', h.resumen || ''));
        if (e.hecha) caja.append(poner('p', 'prop-hecha', 'Hecho por hoy. Mañana te propongo otra cosa.'));
        caja.append(bot);
      }
      if (foco) { const f = caja.querySelector(foco); if (f) f.focus({ preventScroll: true }); }
    }
    M.on('progreso', d => {
      const e = actual();
      if (!e || !d || d.id !== e.id || e.hecha) return;
      e.hecha = true;
      aj.set('propuesta', e);
      pintar();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && pintada !== hoy()) pintar(); });   // la app seguía abierta de ayer
    pintar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
