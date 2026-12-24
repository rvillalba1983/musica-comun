/*
 * marcajes-propios.js — Marcajes creados por el usuario en el editor.
 * Se mezclan en window.FlamencoMarcajes[palo] con propio: true y origen 'navegador' | 'web'.
 *   - 'navegador': guardados en este navegador (localStorage), para cualquiera.
 *   - 'web': guardados en Supabase por el autor (supabase/marcajes.sql); los ve todo el mundo.
 * Cada cambio lanza el evento 'flamenco:marcajes' en window para que la interfaz y las secuencias se repinten.
 *
 * window.MarcajesPropios = { lista(origen?), guardarLocal(d), borrarLocal(id), ponerWeb(lista), buscar(id) }
 * d = { id, palo, nombre, uso, nivel, descripcion, pulsosPorCompas, subdivision, etiquetas?, acentos, pistas, jaleos? }
 */
(function () {
  'use strict';
  const CLAVE = ((window.MusicaApp || {}).prefijo || 'metronomo-flamenco') + ':marcajes-propios';
  const M = window.FlamencoMarcajes;
  if (!M) return;

  const leerLocal = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '[]'); } catch (e) { return []; } };
  const escribirLocal = l => localStorage.setItem(CLAVE, JSON.stringify(l));

  // Deja solo los campos conocidos y comprueba que las pistas miden lo que deben
  function limpio(d) {
    if (!d || !d.id || !Object.prototype.hasOwnProperty.call(M, d.palo) || !Array.isArray(M[d.palo])) return null;
    const n = +d.pulsosPorCompas, s = +d.subdivision, largo = n * s;
    if (!(n > 0 && s > 0)) return null;
    const pistas = {};
    Object.keys(d.pistas || {}).forEach(k => {
      if (!/^[\w-]{1,40}$/.test(k)) return;      // el nombre acaba en el HTML del visor y esto puede venir de un enlace o de otra persona
      const p = d.pistas[k];
      if (Array.isArray(p) && p.length === largo && p.some(v => v > 0)) pistas[k] = p.map(v => Math.max(0, Math.min(1, +v || 0)));
    });
    const r = {
      id: String(d.id), palo: d.palo, nombre: String(d.nombre || 'Mi marcaje').slice(0, 80),
      uso: ['estudio', 'cante', 'baile'].includes(d.uso) ? d.uso : 'estudio',
      nivel: +d.nivel || 1, descripcion: String(d.descripcion || '').slice(0, 300),
      pulsosPorCompas: n, subdivision: s, acentos: Array.isArray(d.acentos) ? d.acentos.map(Number) : [], pistas,
    };
    if (Array.isArray(d.etiquetas) && d.etiquetas.length === n) r.etiquetas = d.etiquetas.map(Number);
    if (d.autor) r.autor = String(d.autor);
    if (d.autorNombre) r.autorNombre = String(d.autorNombre).slice(0, 80);
    if (d.oficial) r.oficial = true;
    if (d.jaleos && Array.isArray(d.jaleos.pasos)) r.jaleos = { pasos: d.jaleos.pasos.map(Number), probabilidad: +d.jaleos.probabilidad || 0.12 };
    return r;
  }

  function quitar(origen) {
    Object.keys(M).forEach(p => {
      const l = M[p];
      for (let i = l.length - 1; i >= 0; i--) if (l[i].propio && l[i].origen === origen) l.splice(i, 1);
    });
  }
  function meter(lista, origen) {
    lista.map(limpio).filter(Boolean).forEach(d => M[d.palo].push(Object.assign(d, { propio: true, origen })));
  }
  const avisar = () => window.dispatchEvent(new CustomEvent('flamenco:marcajes'));

  meter(leerLocal(), 'navegador');

  window.MarcajesPropios = {
    limpio,
    lista(origen) {
      const out = [];
      Object.keys(M).forEach(p => M[p].forEach(m => { if (m.propio && (!origen || m.origen === origen)) out.push(m); }));
      return out;
    },
    yo: null,          // {id, nombre, admin} de la sesión (lo pone el editor)
    // ¿puede borrarlo quien ha entrado? los del navegador siempre; los de la web, su dueño o el autor
    puedoBorrar(m) { return !!m && (m.origen !== 'web' || (!!this.yo && (this.yo.admin || m.autor === this.yo.id))); },
    esMio(m) { return !!m && (m.origen !== 'web' || (!!this.yo && m.autor === this.yo.id)); },
    buscar(id) { return this.lista().find(m => m.id === id) || null; },
    guardarLocal(d) {
      const x = limpio(d); if (!x) throw new Error('Marcaje no válido');
      const l = leerLocal().filter(m => m.id !== x.id); l.push(x); escribirLocal(l);
      quitar('navegador'); meter(l, 'navegador'); avisar();
      return x;
    },
    borrarLocal(id) {
      const l = leerLocal().filter(m => m.id !== id); escribirLocal(l);
      quitar('navegador'); meter(l, 'navegador'); avisar();
    },
    ponerWeb(lista) { quitar('web'); meter(lista || [], 'web'); avisar(); },
  };
})();
