/*
 * midi.js — Mandar MIDI a un aparato conectado (nivel 1): pedalera, teclado, caja de ritmos… Lo usan Directo (cambio de
 * sonido en cada canción) y los metrónomos (v1/metronomo/reloj-midi.js).
 *
 * Web MIDI: Chrome, Edge, Opera y Samsung Internet en ordenador y Android, y Firefox en ordenador. En iPhone y iPad no
 * existe en ningún navegador. El navegador pide permiso la primera vez.
 *
 * window.MidiSalida = {
 *   puede            si el navegador tiene MIDI
 *   listo            Promise: textos cargados y, si ya había un aparato elegido y permiso, conectado
 *   conectar()       -> Promise<[{id, nombre}]>  pide permiso si hace falta (dentro de un toque)
 *   salidas()        [{id, nombre}] conectadas ahora
 *   elegir(id)       '' = ninguna. Se recuerda en este aparato (localStorage 'musica-comun:midi-salida:…')
 *   elegida()        {id, nombre, conectada} o null
 *   enviar(bytes, t) t en milisegundos de performance.now() (sin él, ya). Devuelve si había adónde
 *   programa({p, c, b})  cambio de programa: p 1-128, c canal 1-16, b banco 0-16383 o null
 *   on(fn)           avisa al conectar, desconectar o elegir
 *   ajustes(caja)    pinta «Buscar aparatos MIDI», la lista y «Probar»
 * }
 */
(function () {
  'use strict';
  if (window.MidiSalida) return;
  // los metrónomos comparten aparato; Directo lleva el suyo (la caja de ritmos no suele ser la pedalera)
  const APP = location.pathname.split('/').filter(Boolean)[0] || '';
  const CLAVE = 'musica-comun:midi-salida:' + (/^metronomo/.test(APP) ? 'metronomo' : APP);
  const DIR = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/base/midi.js')).replace(/[^/]*$/, '');
  const tr = s => (window.I18N && s ? I18N.t(s) : s);
  const puede = !!navigator.requestMIDIAccess;
  let midi = null, pedido = null;
  const oyentes = [];
  const avisar = () => oyentes.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  let guardada = null;
  try { guardada = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
  if (!guardada || !guardada.nombre) guardada = null;

  function conectar() {
    if (!puede) return Promise.reject(new Error(tr('Este navegador no tiene MIDI. Prueba con Chrome o Edge.')));
    pedido = pedido || navigator.requestMIDIAccess().then(m => {
      midi = m; midi.addEventListener('statechange', avisar); avisar();
    }).catch(e => { pedido = null; throw e; });
    return pedido.then(salidas);
  }
  const vivas = () => (midi ? [...midi.outputs.values()].filter(o => o.state === 'connected') : []);
  const salidas = () => vivas().map(o => ({ id: o.id, nombre: o.name || 'MIDI' }));
  // por id y, si el navegador lo ha cambiado (otro puerto USB), por nombre
  function salida() {
    if (!guardada) return null;
    const l = vivas();
    return l.find(o => o.id === guardada.id) || l.find(o => (o.name || 'MIDI') === guardada.nombre) || null;
  }
  function elegir(id) {
    const o = salidas().find(x => x.id === id);
    guardada = o || null;
    try { if (o) localStorage.setItem(CLAVE, JSON.stringify(o)); else localStorage.removeItem(CLAVE); } catch (e) {}
    avisar();
  }
  function enviar(bytes, t) {
    const o = salida();
    if (!o) return false;
    try { if (t) o.send(bytes, t); else o.send(bytes); return true; } catch (e) { console.warn('MIDI:', e); return false; }
  }
  function programa(x) {
    const c = Math.max(1, Math.min(16, x.c || 1)) - 1;
    const b = x.b == null ? [] : [0xB0 | c, 0, (x.b >> 7) & 127, 0xB0 | c, 32, x.b & 127];
    return enviar(b.concat([0xC0 | c, Math.max(1, Math.min(128, x.p || 1)) - 1]));
  }

  function ajustes(caja) {
    const ref = document.createElement('div'); ref.className = 'fila-botones';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'boton';
    const l = document.createElement('label'); l.className = 'fila';
    const s = document.createElement('select'), p = document.createElement('button'); p.type = 'button'; p.className = 'boton';
    const n = document.createElement('p'); n.className = 'nota'; n.setAttribute('role', 'status');
    b.textContent = tr('Buscar aparatos MIDI'); p.textContent = tr('Probar');
    l.append(tr('Enviar a') + ' ', s); s.setAttribute('translate', 'no');
    ref.append(b, l, p); caja.append(ref, n);
    let error = '';
    function pintar() {
      const x = salidas(), e = MidiSalida.elegida();
      b.hidden = !!x.length; l.hidden = p.hidden = !x.length;
      s.textContent = '';
      [{ id: '', nombre: '—' }].concat(x).forEach(o => { const q = document.createElement('option'); q.value = o.id; q.textContent = o.nombre; q.selected = !!e && e.id === o.id; s.append(q); });
      p.disabled = !(e && e.conectada);
      n.textContent = error || (midi && !x.length ? tr('No hay ningún aparato MIDI conectado.') : '');
      n.hidden = !n.textContent;
    }
    b.onclick = async () => {
      error = '';
      try { const x = await conectar(); if (x.length === 1 && !guardada) elegir(x[0].id); } catch (e) { error = (e && e.message) || String(e); }
      pintar();
    };
    s.onchange = () => elegir(s.value);
    p.onclick = () => programa({ p: 1 });
    oyentes.push(pintar);
    pintar();
  }

  const textos = !window.I18N || I18N.lang === 'es' ? Promise.resolve() : new Promise(ok => {
    const s = document.createElement('script');
    s.charset = 'utf-8'; s.src = DIR + 'midi-i18n/' + I18N.lang + '.js';
    s.onload = s.onerror = () => ok();
    document.head.appendChild(s);
  });
  async function volver() {      // lo elegido otro día, sin volver a preguntar
    if (!puede || !guardada || !navigator.permissions) return;
    try { if ((await navigator.permissions.query({ name: 'midi' })).state === 'granted') await conectar(); } catch (e) {}
  }

  window.MidiSalida = { puede, conectar, salidas, elegir, enviar, programa, ajustes,
    elegida: () => { const o = salida(); return guardada && { id: o ? o.id : guardada.id, nombre: guardada.nombre, conectada: !!o }; },
    on: f => { oyentes.push(f); },
    listo: Promise.all([textos, volver()]) };
})();
