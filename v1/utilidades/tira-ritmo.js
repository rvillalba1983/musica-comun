/*
 * tira-ritmo.js — Tira de ritmo (nivel 2b; necesita nucleo.js y tira-ritmo.css): un compás dibujado en casillas
 * iguales, con acentos, flechas o números, que se ilumina mientras suena.
 *
 * TiraRitmo.crear(caja, {filas, linea, etiqueta, alPulsar}) -> {ahora(i), poner(o), el}
 *     filas: [{nombre, celdas: [texto…], clases: ['acento' | 'grave' | 'aviso' | '' …]}…]  una por voz (agudos, pulgar…)
 *     linea: casillas por renglón (si no, todas en uno). etiqueta: lo que lee el lector de pantalla.
 *     alPulsar(i): las casillas son botones (para mover acentos).
 *     ahora(i): ilumina la casilla i en todas las filas; ahora(-1) apaga.
 * TiraRitmo.tocar({n, paso, vueltas, golpe(i, t, vuelta, paso), casilla(i, vuelta), fin()}) -> {parar()}
 *     Recorre n casillas a tiempo: golpe programa el sonido en el instante t (reloj de Musica.ctx());
 *     casilla avisa cuando suena, para pintar. paso: segundos por casilla, o función (se puede cambiar en marcha).
 *     Sin vueltas, sigue hasta parar(). Solo suena una tira a la vez: empezar otra para la anterior.
 * TiraRitmo.parar()                          calla la que suene
 * TiraRitmo.seco(t, {vol, frec, dur})        golpe seco sin nota: el pulso, la palma o el chasquido -> {parar()}
 * Los nombres y etiquetas los traduce la página, como el resto de sus textos.
 */
window.TiraRitmo = (function () {
  'use strict';
  const M = window.Musica;
  const ADELANTO = 0.2;                       // segundos que se programan por delante
  let sonando = null, ruido = null;

  // ---------- dibujo ----------
  function crear(caja, o) {
    const el = document.createElement('div');
    el.className = 'tira-r';
    caja.appendChild(el);
    let casillas = [], luz = -1;

    function poner(d) {
      const filas = d.filas, n = filas[0].celdas.length, linea = d.linea || n;
      el.textContent = '';
      casillas = Array.from({ length: n }, () => []);
      luz = -1;
      el.style.setProperty('--casillas', linea);
      el.classList.toggle('tira-r-juntas', linea > 12);
      if (d.alPulsar) { el.setAttribute('role', 'group'); } else { el.setAttribute('role', 'img'); }
      if (d.etiqueta) el.setAttribute('aria-label', d.etiqueta); else el.removeAttribute('aria-label');
      for (let ini = 0; ini < n; ini += linea) {
        const bloque = document.createElement('div');
        bloque.className = 'tira-r-linea';
        filas.forEach(f => {
          if (f.nombre && ini === 0) {
            const s = document.createElement('span');
            s.className = 'tira-r-nombre'; s.textContent = f.nombre;
            bloque.appendChild(s);
          }
          const fila = document.createElement('div');
          fila.className = 'tira-r-fila';
          fila.setAttribute('translate', 'no');
          for (let i = ini; i < Math.min(n, ini + linea); i++) {
            const clase = (f.clases && f.clases[i]) || '';
            const c = document.createElement(d.alPulsar ? 'button' : 'i');
            c.className = 'tira-r-c' + (clase ? ' tira-r-' + clase : '');
            c.textContent = f.celdas[i] == null ? '' : f.celdas[i];
            if (d.alPulsar) {
              c.type = 'button';
              c.setAttribute('aria-label', String(i + 1));
              c.setAttribute('aria-pressed', String(!!clase));
              c.addEventListener('click', () => d.alPulsar(i));
            }
            casillas[i].push(c);
            fila.appendChild(c);
          }
          bloque.appendChild(fila);
        });
        el.appendChild(bloque);
      }
    }
    function ahora(i) {
      if (casillas[luz]) casillas[luz].forEach(c => c.classList.remove('ahora'));
      luz = i;
      if (casillas[i]) casillas[i].forEach(c => c.classList.add('ahora'));
    }
    poner(o);
    return { el, poner, ahora };
  }

  // ---------- reloj ----------
  function tocar(o) {
    parar();
    const ctx = M.ctx();
    const paso = () => typeof o.paso === 'function' ? o.paso() : o.paso;
    const luces = new Set();
    let vivo = true, k = 0, sig = ctx.currentTime + 0.1, id = 0;

    const yo = {
      parar() {
        if (!vivo) return;
        vivo = false;
        clearTimeout(id);
        luces.forEach(clearTimeout);
        if (sonando === yo) sonando = null;
        M.despierto(false);
        if (o.casilla) o.casilla(-1, 0);
        if (o.fin) o.fin();
      }
    };
    function programar() {
      while (vivo && sig < ctx.currentTime + ADELANTO) {
        if (o.vueltas && k >= o.n * o.vueltas) {
          id = setTimeout(yo.parar, Math.max(0, (sig - ctx.currentTime) * 1000));
          return;
        }
        const i = k % o.n, vuelta = Math.floor(k / o.n), d = paso();
        // si el navegador se quedó parado, se salta lo perdido en vez de soltarlo todo de golpe
        if (sig > ctx.currentTime - 0.05) {
          o.golpe(i, Math.max(sig, ctx.currentTime), vuelta, d);
          if (o.casilla) {
            const l = setTimeout(() => { luces.delete(l); o.casilla(i, vuelta); }, Math.max(0, (sig - ctx.currentTime + (ctx.outputLatency || 0)) * 1000));
            luces.add(l);
          }
        }
        sig += d;
        k++;
      }
      if (vivo) id = setTimeout(programar, 50);
    }
    sonando = yo;
    M.despierto(true);
    programar();
    return yo;
  }
  function parar() { if (sonando) sonando.parar(); }
  M.on('oculta', parar);

  // ---------- golpe sin nota ----------
  function seco(t, o) {
    o = o || {};
    const ctx = M.ctx(), dur = o.dur || 0.07;
    if (!ruido) {
      ruido = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
      const d = ruido.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const f = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
    f.buffer = ruido;
    q.type = 'bandpass'; q.frequency.value = o.frec || 1400; q.Q.value = 0.9;
    g.gain.setValueAtTime(o.vol == null ? 0.5 : o.vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    f.connect(q); q.connect(g); g.connect(M.salida);
    f.start(t); f.stop(t + dur + 0.02);
    return { parar() { f.stop(); } };                  // para callar uno que aún no ha sonado
  }

  return { crear, tocar, parar, seco };
})();
