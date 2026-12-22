/* Motor de compás con planificación anticipada en el reloj de Web Audio.
   API: window.FlamencoMotor
     configurar({palo, marcaje, bpm})  cambia en caliente; se aplica al empezar el siguiente compás
     start(), stop(), estado() -> {sonando, palo, marcaje, bpm, compas}
     on('compas', fn(n, tiempoAudio))  al empezar cada compás (n desde 0); se puede llamar a configurar() dentro
     on('paso', fn({paso, pulso, compas}))  sincronizado con lo que suena, para la parte visual
     on('stop', fn)
     ctx  AudioContext (se crea en el primer start o con preparar())
     salida  GainNode por el que pasa todo lo que suena, antes de los altavoces (para grabar)
     preparar()  crea y reanuda el audio sin empezar (dentro de un toque)
     jaleos  true/false, humano  0..1 (variación de tiempo y fuerza)
     silencios  0..1: probabilidad de que un compás suene en silencio (silencios.js). Nunca los dos primeros; tras un
                silencio suena al menos otro tanto. En ellos no suena ni se ilumina nada ('paso' no llega y sí 'callado')
                y los de 'programado' llevan callado:true
     on('programado', fn({t, paso, dura, parte, …}))  al programar cada paso: t en el reloj de audio, dura en segundos y
                parte = qué fracción de un tiempo de metrónomo es (lo usa reloj-midi.js)
     avisar(texto)  voz de aviso inmediata (si avisos es true)
     cuentaEntrada  0 | 'mitad' | 1: antes del primer compás suena MusicaApp.cuenta (nudillos, clave…) en los últimos pulsos
                    (medio compás o uno entero); esos pasos llegan a 'paso' con entrada:true y compas -1
     retrasoLuz  segundos que la parte visual se retrasa (auriculares Bluetooth)
     on('start', fn)  al arrancar */
(function () {
  'use strict';
  const ADELANTO = 0.3;    // segundos que se programan por delante (margen ante parones del ordenador)
  // Con la pantalla bloqueada o la pestaña oculta el navegador despierta el reloj con menos frecuencia:
  // se programa más por delante para que no se pierda ningún golpe.
  const ADELANTO_FONDO = 2.5;
  const adelanto = () => (document.hidden ? ADELANTO_FONDO : ADELANTO);
  const TICK_MS = 25;

  const oyentes = { compas: [], paso: [], stop: [], programado: [], start: [], callado: [] };
  const emitir = (ev, ...a) => oyentes[ev].forEach(fn => { try { fn(...a); } catch (e) { console.error(e); } });

  let ctx = null, reloj = null;
  let sonando = false, paso = 0, compas = 0, siguiente = 0;
  let entrada = false;   // sonando la cuenta de entrada (antes del primer compás)
  const App = window.MusicaApp || {};
  const actual = { palo: (App.inicio && App.inicio.palo) || 'tangos', marcaje: null, bpm: 100 };
  let pendiente = null;
  const cola = [];
  let callado = false, resto = 0, largo = 0;   // silencios al azar: si este compás calla y cuántos más quedan así
  let jaleoTx = null;   // texto del jaleo programado en este paso (la parte visual lo muestra al sonar)
  // Jaleos esporádicos y propios de cada palo (lo decide marcajes.js)
  const jalear = window.FlamencoMarcajes && window.FlamencoMarcajes.crearJaleador
    ? window.FlamencoMarcajes.crearJaleador() : null;

  function marcajeActual() {
    // El editor de marcajes suena con un borrador que se puede cambiar en caliente
    if (actual.marcaje === '__editor' && Motor.borrador) return Motor.borrador;
    const lista = (window.FlamencoMarcajes || {})[actual.palo] || [];
    return lista.find(m => m.id === actual.marcaje) || lista[0];
  }

  // bpm = tiempos de metrónomo; en rumba (blancas) o tanguillos (negra con puntillo) un tiempo abarca
  // varios pulsos de la rejilla. Un marcaje propio puede traer el suyo.
  function porTiempo(m) {
    if (m && m.pulsosPorTiempo) return m.pulsosPorTiempo;
    const M = window.FlamencoMarcajes;
    return (M && M.pulsosPorTiempo) ? M.pulsosPorTiempo(actual.palo) : 1;
  }

  function crearReloj() {
    // Un Worker mantiene el ritmo aunque la pestaña pase a segundo plano.
    try {
      const src = `let id=null;onmessage=e=>{if(e.data==='on'){clearInterval(id);id=setInterval(()=>postMessage(0),${TICK_MS})}else{clearInterval(id);id=null}}`;
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = programar;
      return { on: () => w.postMessage('on'), off: () => w.postMessage('off') };
    } catch (e) {
      let id = null;
      return { on: () => { clearInterval(id); id = setInterval(programar, TICK_MS); }, off: () => clearInterval(id) };
    }
  }

  function sortearSilencio() {
    if (!Motor.silencios || compas < 2) { callado = false; resto = 0; return; }
    if (callado) { if (--resto > 0) return; callado = false; resto = largo - 1; return; }   // vuelve, y suena al menos otro tanto
    if (resto > 0) { resto--; return; }
    if (Math.random() < Motor.silencios) { callado = true; largo = resto = Motor.silencios > 0.4 && Math.random() < 0.4 ? 2 : 1; }
  }

  function programar() {
    if (!sonando) return;
    const S = window.FlamencoSonidos;
    // Si el ordenador se ha parado más que el margen (otro programa abriéndose, pestaña ocupada…),
    // los golpes que ya no llegan a tiempo se saltan en silencio, pero el pulso NO se mueve:
    // se sigue contando sobre la misma rejilla, así que al volver el compás sigue en su sitio.
    const margen = adelanto();
    while (siguiente < ctx.currentTime + margen) {
      const perdido = siguiente < ctx.currentTime + 0.005;
      if (paso === 0 && !entrada) {
        // Entra lo que se pidió ANTES de este compás, y luego se avisa: lo que se pida dentro de
        // on('compas') queda para el compás siguiente (así la secuencia cambia justo cuando dice).
        if (pendiente) {
          if (jalear && (pendiente.marcaje || pendiente.palo)) jalear.reiniciar();
          Object.assign(actual, pendiente); pendiente = null;
        }
        emitir('compas', compas, siguiente);
        sortearSilencio();
      }
      const m = marcajeActual();
      if (!m) return;
      const sub = m.subdivision, total = m.pulsosPorCompas * sub;
      const h = Motor.humano || 0;
      if (entrada) {
        // Cuenta de entrada: un golpe (App.cuenta) en cada pulso, más fuerte en el último antes del 1
        if (!perdido && paso % sub === 0) S.play(App.cuenta || 'nudillo', siguiente, { vel: paso / sub === m.pulsosPorCompas - 1 ? 0.95 : 0.6 });
      } else if (!perdido && !callado) for (const inst in m.pistas) {
        const vel = m.pistas[inst][paso] || 0;
        if (vel <= 0) continue;
        const desv = h ? (Math.random() - 0.5) * 0.012 * h : 0;
        const fuerza = h ? vel * (1 - Math.random() * 0.18 * h) : vel;
        S.play(inst, Math.max(ctx.currentTime, siguiente + desv), { vel: fuerza, humano: h });
      }
      if (Motor.jaleos && jalear && !perdido && !entrada && !callado) {
        const tx = jalear(actual.palo, m, paso, compas);
        if (tx) { S.play('jaleo', siguiente, { vel: 0.9, texto: tx, humano: h }); jaleoTx = tx; }
      }
      const item = { t: siguiente, paso, pulso: Math.floor(paso / sub), compas: entrada ? -1 : compas, palo: actual.palo, marcaje: m.id, jaleo: jaleoTx };
      if (entrada) item.entrada = true;
      else if (callado) item.callado = true;
      if (!perdido) cola.push(item);   // lo que ya pasó no hace falta pintarlo
      jaleoTx = null;
      const dura = 60 / (actual.bpm * porTiempo(m)) / sub;
      item.dura = dura; item.parte = 1 / (porTiempo(m) * sub);
      if (oyentes.programado.length) emitir('programado', item);
      siguiente += dura;
      paso++;
      if (paso >= total) { paso = 0; if (entrada) entrada = false; else compas++; }
    }
  }

  // Momento del reloj de audio que está sonando ahora mismo. getOutputTimestamp lo da exacto
  // (incluye la latencia real de la salida y no se desfasa con el tiempo); si no existe, se estima.
  // Se toma la mayor de las dos estimaciones del navegador: en algunos móviles getOutputTimestamp
  // no cuenta todo el retraso del altavoz y outputLatency sí (o al revés). Lo que falte se ajusta con
  // «Retraso de la luz» (botón «Ajustar con toques»).
  function tiempoOido() {
    const ahora = ctx.currentTime;
    let lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    if (ctx.getOutputTimestamp) {
      const ts = ctx.getOutputTimestamp();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
        lat = Math.max(lat, ahora - (ts.contextTime + Math.max(0, performance.now() - ts.performanceTime) / 1000));
      }
    }
    return ahora - Math.min(0.5, Math.max(0, lat));
  }


  function dibujar() {
    if (!sonando) return;
    // Lo que se ve debe coincidir con lo que se oye en ese instante por los altavoces
    const ahora = tiempoOido() - (Motor.retrasoLuz || 0);
    let ultimo = null;
    while (cola.length && cola[0].t <= ahora) ultimo = cola.shift();
    if (ultimo) emitir(ultimo.callado ? 'callado' : 'paso', ultimo);
    requestAnimationFrame(dibujar);
  }

  const Motor = {
    ctx: null,
    jaleos: false,
    humano: 0.4,
    cuentaEntrada: 0,
    silencios: 0,
    retrasoLuz: 0,
    // Segundos de retraso de salida que el navegador declara (y que la luz ya descuenta)
    latencia() { return ctx ? ctx.currentTime - tiempoOido() : 0; },
    on(ev, fn) { if (oyentes[ev]) oyentes[ev].push(fn); return Motor; },
    // opciones.ya: la velocidad cambia desde el próximo golpe sin esperar al compás siguiente
    // (deslizador, ± y Tap). Palo y marcaje siempre esperan al compás siguiente.
    configurar(cfg, opciones) {
      const limpio = {};
      ['palo', 'marcaje', 'bpm'].forEach(k => { if (cfg && cfg[k] != null) limpio[k] = cfg[k]; });
      if (limpio.bpm != null) limpio.bpm = Math.max(20, Math.min(400, +limpio.bpm));
      if (sonando && opciones && opciones.ya && limpio.bpm != null) {
        actual.bpm = limpio.bpm; delete limpio.bpm;
        if (pendiente) delete pendiente.bpm;
      }
      if (!Object.keys(limpio).length) return Motor;
      if (sonando) pendiente = Object.assign(pendiente || {}, limpio);
      else Object.assign(actual, limpio);
      return Motor;
    },
    // Crea y reanuda el audio (llamar dentro de un toque). Todo lo que suena pasa por Motor.salida
    // antes de los altavoces: de ahí se engancha la grabación (grabar.js).
    preparar() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
        Motor.ctx = ctx;
        Motor.salida = ctx.createGain();
        Motor.salida.connect(ctx.destination);
        window.FlamencoSonidos.init(ctx, Motor.salida);
        if (Motor.alIniciarAudio) Motor.alIniciarAudio(ctx);
        reloj = crearReloj();
      }
      return ctx.state !== 'running' ? ctx.resume() : Promise.resolve();
    },
    async start(opciones) {
      opciones = opciones || {};
      if (sonando) return;
      await Motor.preparar();
      if (pendiente) { Object.assign(actual, pendiente); pendiente = null; }
      sonando = true; paso = 0; compas = 0; cola.length = 0; callado = false; resto = 0;
      if (jalear) jalear.reiniciar();
      siguiente = ctx.currentTime + 0.08;
      // Cuenta de entrada: se empieza en el pulso que toque para que el último nudillo caiga justo antes del 1
      const me = marcajeActual(), ce = Motor.cuentaEntrada;
      entrada = false;
      if (ce && me && !opciones.sinEntrada) {
        const n = me.pulsosPorCompas, cuantos = ce === 'mitad' ? Math.ceil(n / 2) : n;
        entrada = true; paso = (n - cuantos) * me.subdivision;
      }
      emitir('start');
      reloj.on();
      programar();
      requestAnimationFrame(dibujar);
    },
    stop() {
      if (!sonando) return;
      sonando = false; reloj.off(); cola.length = 0;
      if (pendiente) { Object.assign(actual, pendiente); pendiente = null; }
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      entrada = false;
      emitir('stop');
    },
    estado() {
      const e = Object.assign({ sonando, compas, entrada }, actual, pendiente || {});
      if (!e.marcaje) { const m = marcajeActual(); e.marcaje = m && m.id; }
      return e;
    },
    // Aviso hablado (lo usa la secuencia un compás antes de cada cambio)
    avisos: true,
    avisar(texto) {
      if (!sonando || !Motor.avisos) return;
      const frase = texto === 'cambio' ? '¡Cambio!' : texto;
      window.FlamencoSonidos.play('jaleo', ctx.currentTime, { vel: 1, texto: frase, voz: true });
    },
    marcaje: marcajeActual
  };

  window.FlamencoMotor = Motor;
})();
