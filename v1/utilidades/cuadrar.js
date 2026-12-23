/*
 * cuadrar.js — Nivel 2 «utilidades»: lleva a compás las notas de una melodía grabada con metrónomo. Solo cálculo.
 *
 * Compás: {tipo: '2/4' | '3/4' | '4/4' | '6/8', bpm (pulsos: en 6/8, la negra con puntillo), uno: segundo de un «1»}
 * Cuadrar.medidas(compas) -> {pulsos (por compás), pulso, compas, unidad (la nota más corta), partes (unidades por pulso)} en segundos
 * Cuadrar.fase(notas, compas) -> segundos que va desplazada la voz respecto al metrónomo (lo que falta por contar del retraso)
 * Cuadrar.notas(notas, compas) -> copias con t y d en la rejilla; r: [t, d] de antes, para poder volver
 *   Si ya venían cuadradas (con r), se parte de lo cantado. Todas las notas a la vez: nunca dos en el mismo sitio ni cambian de orden.
 */
window.Cuadrar = (function () {
  'use strict';
  function medidas(c) {
    const tres = c.tipo === '6/8', pulsos = tres ? 2 : +c.tipo.split('/')[0], pulso = 60 / c.bpm, partes = tres ? 6 : 4;
    return { pulsos, pulso, compas: pulsos * pulso, partes, unidad: pulso / partes };
  }
  // lo raro que es empezar una nota ahí: en el pulso, en la mitad (o el tercio) o en el hueco más pequeño
  function rareza(k, partes) {
    const p = ((k % partes) + partes) % partes;
    return !p ? 0 : partes === 6 ? (p % 2 ? 0.6 : 0.08) : p === 2 ? 0.08 : 0.35;
  }
  const real = n => n.r || [n.t, n.d];

  function fase(notas, c) {
    // Se busca más hacia tarde que hacia pronto: lo que falta por contar es casi siempre retraso del móvil. Los pulsos
    // mandan más que las mitades, para no confundir un retraso largo con cantar a contratiempo.
    const { unidad, pulso } = medidas(c), u = unidad * 2;
    let mejor = 0, min = Infinity;
    for (let x = -Math.min(0.1, u * 0.45); x <= Math.min(0.28, pulso * 0.45); x += 0.004) {
      let s = 0;
      notas.forEach(n => {
        const y = real(n)[0] - c.uno - x, lejos = l => Math.min(0.3, Math.abs(y / l - Math.round(y / l)));
        s += lejos(u) + lejos(pulso) * 0.7;
      });
      s = s / notas.length + Math.abs(x) * 0.25;
      if (s < min - 1e-9) { min = s; mejor = x; }
    }
    return mejor;
  }

  function notas(lista, c) {
    if (!lista.length) return [];
    const { unidad: u, partes } = medidas(c), filas = [];
    lista.forEach((n, i) => {
      const y = (real(n)[0] - c.uno) / u, k0 = Math.round(y), antes = filas[i - 1];
      const aqui = [];
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        let v = 0, de = -1;
        if (antes) { v = Infinity; antes.forEach((a, j) => { if (a.k < k && a.v < v) { v = a.v; de = j; } }); }
        if (v < Infinity) aqui.push({ k, v: v + Math.abs(y - k) ** 1.5 + rareza(k, partes), de });
      }
      // más notas seguidas que huecos: la siguiente va justo detrás
      if (!aqui.length) { const j = antes.reduce((m, a, q) => (a.v < antes[m].v ? q : m), 0); aqui.push({ k: antes[j].k + 1, v: antes[j].v + 3, de: j }); }
      filas.push(aqui);
    });
    const k = [];
    let j = filas[filas.length - 1].reduce((m, a, q, l) => (a.v < l[m].v ? q : m), 0);
    for (let i = filas.length - 1; i >= 0; i--) { k[i] = filas[i][j].k; j = filas[i][j].de; }
    return lista.map((n, i) => {
      const [t, d] = real(n), sig = i < k.length - 1 ? k[i + 1] : Infinity;
      let fin = Math.max(k[i] + 1, Math.round((t + d - c.uno) / u));
      if (sig - fin <= 1) fin = sig;                    // un respiro pequeño no es un silencio
      return Object.assign({}, n, { t: c.uno + k[i] * u, d: (Math.min(fin, sig) - k[i]) * u, r: [t, d] });
    });
  }
  return { medidas, fase, notas };
})();
