/*
 * reloj-midi.js — «Reloj MIDI» (nivel 2: los cuatro metrónomos; lo carga grabar.js). Manda el tempo a una caja de ritmos,
 * un teclado o un pedal de eco conectado: 24 pulsos MIDI por tiempo de metrónomo, empezar en el 1 del primer compás
 * y parar al parar. Usa v1/base/midi.js. Sin MIDI en el navegador (iPhone, Safari) el botón no sale.
 *
 * - Va con lo que se OYE: descuenta el retraso de la salida de audio y el «Retraso de la luz» (auriculares Bluetooth).
 * - En la cuenta de entrada ya van pulsos, para que el aparato coja el tempo, y el «empezar» sale en el 1.
 * - Un «tiempo» es lo que marca el número de BPM de la app: el aparato enseña el mismo.
 * - El botón pasa por apagado → cada aparato conectado → apagado. No se queda encendido al volver a abrir la app.
 */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor;
  if (!Motor || !navigator.requestMIDIAccess || document.getElementById('relojMidi')) return;
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/reloj-midi.js')).replace(/[^/]*$/, '');
  const POR_TIEMPO = 24, PULSO = 0xF8, EMPEZAR = 0xFA, PARAR = 0xFC;
  // Se manda con poca antelación para que al parar no queden pulsos en camino; con la pantalla apagada el navegador
  // despierta poco y hay que mandarlo todo
  const antes = () => (document.hidden ? 4000 : 120);

  let S = null, encendido = false, armado = false, enMarcha = false;
  let tiempos = 0, dif = null, ultimo = 0, cola = [], reloj = 0;

  // reloj de audio (s) → performance.now() (ms), suavizado: la medida del navegador baila unos milisegundos
  function cuando(t) {
    const ahora = performance.now() + (t - Motor.ctx.currentTime + Motor.latencia() + (Motor.retrasoLuz || 0)) * 1000, d = ahora - t * 1000;
    dif = dif == null || Math.abs(d - dif) > 40 ? d : dif + (d - dif) * 0.08;
    return t * 1000 + dif;
  }
  function vaciar() {
    const hasta = performance.now() + antes();
    while (cola.length && cola[0][1] <= hasta) { const [b, t] = cola.shift(); S.enviar([b], Math.max(t, performance.now())); }
  }
  function paso(o) {
    if (!encendido || !o.dura) return;
    const t = cuando(o.t);
    if (armado && o.paso === 0 && !o.entrada) {
      armado = false; enMarcha = true; tiempos = 0;
      ultimo = Math.max(ultimo, t - 1);
      cola.push([EMPEZAR, ultimo]);
    }
    const fin = tiempos + o.parte;
    for (let n = Math.ceil(tiempos * POR_TIEMPO - 1e-6); n / POR_TIEMPO < fin - 1e-9; n++) {
      ultimo = Math.max(ultimo, t + (n / POR_TIEMPO - tiempos) / o.parte * o.dura * 1000);
      cola.push([PULSO, ultimo]);
    }
    tiempos = fin;
    vaciar();
  }
  function empezar() { armado = true; enMarcha = false; tiempos = 0; dif = null; ultimo = 0; cola = []; clearInterval(reloj); if (encendido) reloj = setInterval(vaciar, 25); }
  function parar() {
    clearInterval(reloj); cola = [];
    if (enMarcha && S) S.enviar([PARAR]);
    enMarcha = armado = false;
  }

  function montar() {
    const ref = document.getElementById('silencios') || document.getElementById('contarVoz');
    if (!ref) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'relojMidi'; b.style.whiteSpace = 'normal';
    b.title = tr('Tu caja de ritmos, teclado o pedal de eco sigue el tempo del metrónomo por MIDI. Ponlo en reloj externo.');
    const pintar = () => {
      const e = S.elegida();
      b.textContent = '🎛️ ' + tr('Reloj MIDI') + (encendido && e ? ': ' + e.nombre : '');
      b.setAttribute('aria-pressed', encendido);
    };
    const avisar = t => { if (window.Enlaces) Enlaces.aviso(t, 6000); };
    function poner(id) {
      parar(); encendido = false;
      if (id) { S.elegir(id); encendido = true; if (Motor.estado().sonando) empezar(); }
      pintar();
    }
    b.onclick = async () => {
      let l;
      try { l = await S.conectar(); } catch (e) { avisar((e && e.message) || String(e)); return; }
      if (!l.length) { poner(''); avisar(tr('No hay ningún aparato MIDI conectado.')); return; }
      const e = S.elegida();
      if (!encendido) {
        poner(e && e.conectada ? e.id : l[0].id);
        avisar(b.title);
        try { if (window.Metricas) Metricas.uso('reloj-midi'); } catch (x) {}
        return;
      }
      vistos.add(e.id);
      const sig = l.find(o => !vistos.has(o.id));
      if (sig) poner(sig.id); else { vistos.clear(); poner(''); }
    };
    const vistos = new Set();       // por los que ya se ha pasado en esta vuelta
    S.on(() => {
      const e = S.elegida();
      if (encendido && !(e && e.conectada)) { encendido = false; parar(); avisar(tr('No hay ningún aparato MIDI conectado.')); }
      pintar();
    });
    pintar();
    ref.after(b);
    Motor.on('start', () => { if (encendido) empezar(); }).on('programado', paso).on('stop', parar);
  }

  const s = document.createElement('script');
  s.charset = 'utf-8'; s.src = BASE + '../base/midi.js';
  s.onload = () => { S = window.MidiSalida; if (S) S.listo.then(montar); };
  document.head.appendChild(s);
})();
