/*
 * ejercicios.js — Nivel 2 «utilidades» (necesita nucleo.js, tono.js y sintes.js). Ejercicios de calentamiento
 * y de afinación con puntos, racha de días, reto del día, récords y logros (todo guardado en el aparato).
 *
 * Con micrófono:  dedos (cromático 1-2-3-4 por cuerdas), escala (sube y baja), clava (toca o canta la nota y aguántala)
 * Sin micrófono:  oido (¿más alta o más baja?, cada acierto más difícil), oreja (mueve la rueda hasta que no baten)
 *
 * Usa el instrumento y la afinación del afinador si la web lo tiene (Musica.afinador.actual()); si no, una nota de partida.
 * Musica.puntos: sumar(n, ejercicio), estado(), logro(id). Escucha 'afinador:completo' para premiar afinar el instrumento.
 * Los textos están en español y los traduce el diccionario de cada web (I18N).
 */
(function () {
  'use strict';
  const M = window.Musica, N = M.notas, aj = M.ajustes;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- progreso: puntos, nivel, racha, reto del día, récords y logros ----------
  const NIVELES = [
    [0, 'Aprendiz'], [300, 'Oficial'], [1000, 'Buen oído'], [2500, 'Oído fino'], [5000, 'Maestro afinador'], [10000, 'Oído de oro']
  ];
  const LOGROS = {
    primera: 'Primer ejercicio terminado',
    racha3: 'Tres días seguidos',
    racha7: 'Una semana seguida',
    perfecto: 'Sin un solo fallo',
    clava10: 'Diez notas clavadas de diez',
    oido10: 'Oyes 10 cents de diferencia',
    oido5: 'Oyes 5 cents de diferencia',
    oreja: 'Afinas de oído a menos de 2 cents',
    rapido: 'Instrumento afinado en menos de un minuto',
    mil: 'Mil puntos'
  };
  function hoy(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ayer() { const d = new Date(); d.setDate(d.getDate() - 1); return hoy(d); }
  function leer() {
    const p = aj.get('progreso', null) || {};
    return Object.assign({ puntos: 0, racha: 0, mejorRacha: 0, dia: '', retoHecho: '', records: {}, logros: [], partidas: 0, afinadosHoy: 0 }, p);
  }
  const P = M.puntos = {
    estado: leer,
    nivel(pts) {
      let i = 0;
      while (i + 1 < NIVELES.length && pts >= NIVELES[i + 1][0]) i++;
      const sig = NIVELES[i + 1];
      return { n: i + 1, nombre: NIVELES[i][1], desde: NIVELES[i][0], hasta: sig ? sig[0] : null };
    },
    // reto del día: un ejercicio distinto cada día, el primero que se termina da puntos dobles
    reto() {
      const ids = EJ.map(e => e.id), d = hoy();
      let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
      return ids[h % ids.length];
    },
    sumar(n, id) {
      const p = leer(), d = hoy();
      let doble = false;
      if (id && id === P.reto() && p.retoHecho !== d) { n *= 2; doble = true; p.retoHecho = d; }
      if (p.dia !== d) { p.racha = p.dia === ayer() ? p.racha + 1 : 1; p.dia = d; p.afinadosHoy = 0; }
      p.mejorRacha = Math.max(p.mejorRacha, p.racha);
      const antes = P.nivel(p.puntos);
      p.puntos += Math.max(0, Math.round(n));
      if (id) p.partidas++;
      aj.set('progreso', p);
      const ahora = P.nivel(p.puntos);
      if (p.racha >= 3) P.logro('racha3');
      if (p.racha >= 7) P.logro('racha7');
      if (p.puntos >= 1000) P.logro('mil');
      if (id) P.logro('primera');
      if (ahora.n > antes.n) setTimeout(() => M.aviso('Nuevo nivel: ' + ahora.nombre, 3500), 1200);
      M.emitir('puntos', p);
      return { puntos: Math.round(n), doble };
    },
    // guarda el récord si es mejor; devuelve true si lo es
    record(clave, valor, menorEsMejor) {
      const p = leer(), r = p.records[clave];
      const mejor = r == null || (menorEsMejor ? valor < r : valor > r);
      if (mejor) { p.records[clave] = valor; aj.set('progreso', p); }
      return mejor && r != null;
    },
    logro(id) {
      const p = leer();
      if (!LOGROS[id] || p.logros.indexOf(id) >= 0) return false;
      p.logros.push(id); aj.set('progreso', p);
      setTimeout(() => M.aviso('Logro: ' + LOGROS[id], 3500), 600);
      M.emitir('puntos', p);
      return true;
    }
  };

  // afinar el instrumento entero también cuenta (hasta 5 veces al día)
  M.on('afinador:completo', d => {
    const p = leer();
    if (p.dia === hoy() && p.afinadosHoy >= 5) return;
    P.sumar(20);
    const q = leer(); q.afinadosHoy = (q.dia === hoy() ? q.afinadosHoy : 0) + 1; aj.set('progreso', q);
    if (d && d.segundos < 60 && d.cuerdas >= 4) P.logro('rapido');
  });

  // ---------- los ejercicios ----------
  const ESCALAS = [
    { id: 'mayor', nombre: 'Mayor', p: [0, 2, 4, 5, 7, 9, 11, 12] },
    { id: 'menor', nombre: 'Menor', p: [0, 2, 3, 5, 7, 8, 10, 12] },
    { id: 'frigia', nombre: 'Frigia flamenca', p: [0, 1, 3, 4, 5, 7, 8, 10, 12] },
    { id: 'penta', nombre: 'Pentatónica menor', p: [0, 3, 5, 7, 10, 12] },
    { id: 'cromatica', nombre: 'Cromática', p: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }
  ];
  const EJ = [
    { id: 'dedos', mic: true, titulo: 'Calentamiento de dedos', icono: '✋',
      desc: 'Cuatro notas seguidas en cada cuerda, de la grave a la aguda y vuelta. Toca cada nota cuando la veas: cuenta la precisión y la soltura.' },
    { id: 'escala', mic: true, titulo: 'Escalas', icono: '🎼',
      desc: 'Sube y baja la escala que elijas, nota a nota y afinado.' },
    { id: 'clava', mic: true, titulo: 'Clava la nota', icono: '🎯',
      desc: 'Te digo una nota (o te la hago oír) y la tocas o la cantas afinada hasta llenar el círculo. Diez rondas.' },
    { id: 'oido', mic: false, titulo: 'Oído fino', icono: '👂',
      desc: 'Dos notas casi iguales: ¿la segunda está más alta o más baja? Cada acierto lo pone más difícil.' },
    { id: 'oreja', mic: false, titulo: 'Afina de oído', icono: '🎚️',
      desc: 'Suenan dos notas a la vez: mueve el deslizador hasta que dejen de batir. Sin mirar ninguna aguja.' }
  ];

  M.registrar({
    id: 'ejercicios',
    titulo: 'Ejercicios',
    icono: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" fill="none" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    resumen: 'Calentamiento y afinación con puntos, racha de días y récords.',
    crear
  });

  function crear(sec) {
    sec.innerHTML = `
      <div class="ej">
        <div class="ej-marcador">
          <div class="ej-dato"><small>Puntos</small><b class="ej-pts">0</b></div>
          <div class="ej-dato ej-dato-nivel"><small>Nivel <span class="ej-niv-n"></span></small><b class="ej-niv"></b>
            <span class="ej-barra"><i></i></span><small class="ej-falta"></small></div>
          <div class="ej-dato"><small>Racha</small><b class="ej-racha"></b></div>
        </div>
        <p class="ej-reto"></p>
        <div class="ej-lista"></div>
        <div class="ej-escena" hidden></div>
        <details class="ej-logros"><summary>Logros <span class="cuenta"></span></summary><ul class="ej-logros-l"></ul></details>
        <p class="nota">Todo se guarda en este aparato. Para los ejercicios con micrófono, mejor en un sitio tranquilo; con auriculares si suena la nota de referencia.</p>
      </div>`;
    const $ = s => sec.querySelector(s);
    const lista = $('.ej-lista'), escena = $('.ej-escena');

    function pintarMarcador() {
      const p = leer(), nv = P.nivel(p.puntos);
      $('.ej-pts').textContent = p.puntos;
      $('.ej-niv').textContent = nv.nombre;
      $('.ej-niv-n').textContent = nv.n;
      const pct = nv.hasta ? (p.puntos - nv.desde) / (nv.hasta - nv.desde) : 1;
      $('.ej-barra i').style.width = Math.round(100 * Math.min(1, pct)) + '%';
      $('.ej-falta').textContent = nv.hasta ? 'Faltan ' + (nv.hasta - p.puntos) + ' puntos' : 'Nivel máximo';
      const viva = p.dia === hoy() || p.dia === ayer();
      $('.ej-racha').textContent = viva && p.racha ? '🔥 ' + p.racha + (p.racha === 1 ? ' día' : ' días') : 'Empieza hoy';
      const r = EJ.find(e => e.id === P.reto());
      $('.ej-reto').innerHTML = p.retoHecho === hoy()
        ? '<b>Reto de hoy hecho.</b> <span>Mañana, otro.</span>'
        : '<b>Reto de hoy:</b> <span>' + esc(r.titulo) + '</span> <em>· puntos dobles</em>';
      const l = $('.ej-logros-l');
      l.innerHTML = '';
      Object.keys(LOGROS).forEach(id => {
        const si = p.logros.indexOf(id) >= 0;
        l.insertAdjacentHTML('beforeend', `<li class="${si ? 'si' : ''}"><span aria-hidden="true">${si ? '🏅' : '○'}</span> ${esc(LOGROS[id])}</li>`);
      });
      $('.ej-logros .cuenta').textContent = '(' + p.logros.length + ' de ' + Object.keys(LOGROS).length + ')';
    }

    function textoRecord(id) {
      const r = leer().records;
      if (id === 'oido' && r['oido-umbral'] != null) return 'Récord: ' + r[id] + ' puntos · oyes ' + r['oido-umbral'] + ' cents';
      return r[id] != null ? 'Récord: ' + r[id] + ' puntos' : 'Sin récord aún';
    }

    function pintarLista() {
      lista.innerHTML = '';
      const reto = P.reto(), hecho = leer().retoHecho === hoy();
      EJ.forEach(e => {
        const t = M.el(`<article class="ej-tarjeta${e.id === reto && !hecho ? ' reto' : ''}">
          <div class="ej-t-cab"><span class="ej-t-ico" aria-hidden="true">${e.icono}</span><h3></h3>${e.mic ? '<span class="ej-mic">Micrófono</span>' : '<span class="ej-mic sin">Solo oído</span>'}</div>
          <p class="ej-t-desc"></p><p class="ej-t-rec"></p>
          <button type="button" class="btn principal">Empezar</button></article>`);
        t.querySelector('h3').textContent = e.titulo;
        t.querySelector('.ej-t-desc').textContent = e.desc;
        t.querySelector('.ej-t-rec').textContent = textoRecord(e.id);
        t.querySelector('button').addEventListener('click', () => abrir(e));
        lista.appendChild(t);
      });
    }

    M.on('puntos', () => { pintarMarcador(); });
    pintarMarcador(); pintarLista();

    // ---------- escena de un ejercicio ----------
    let actual = null;      // {parar()}
    function abrir(e) {
      cerrar(true);
      lista.hidden = true; escena.hidden = false;
      escena.innerHTML = `<div class="ej-esc-cab"><h3><span aria-hidden="true"></span> <span></span></h3><button type="button" class="btn peque ej-salir">✕ Salir</button></div><div class="ej-esc-cuerpo"></div>`;
      const h3 = escena.querySelectorAll('h3 span');
      h3[0].textContent = e.icono; h3[1].textContent = e.titulo;
      escena.querySelector('.ej-salir').addEventListener('click', () => cerrar());
      const cuerpo = escena.querySelector('.ej-esc-cuerpo');
      actual = JUEGOS[e.id](cuerpo, fin => terminar(e, fin));
      escena.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function cerrar(sinVolver) {
      if (actual && actual.parar) actual.parar();
      actual = null;
      if (sinVolver) return;
      escena.hidden = true; escena.innerHTML = ''; lista.hidden = false;
      pintarLista();
    }
    function terminar(e, r) {
      // r: {puntos, lineas: [texto], record: clave/valor extra, perfecto}
      if (actual && actual.parar) actual.parar();
      actual = null;
      const g = P.sumar(r.puntos, e.id);
      const nuevo = P.record(e.id, g.puntos);
      if (r.extra) r.extra.forEach(x => { if (P.record(x[0], x[1], x[2])) r.lineas.push('¡Nuevo récord!'); });
      (r.logros || []).forEach(id => P.logro(id));
      const cuerpo = escena.querySelector('.ej-esc-cuerpo');
      cuerpo.innerHTML = `<div class="ej-fin">
        <p class="ej-fin-pts"><b>${g.puntos}</b> <span>puntos</span></p>
        ${g.doble ? '<p class="ej-fin-doble">Reto del día: puntos dobles</p>' : ''}
        ${nuevo ? '<p class="ej-fin-rec">¡Nuevo récord!</p>' : ''}
        <ul class="ej-fin-l"></ul>
        <div class="ej-fin-bot"><button type="button" class="btn principal ej-otra">Otra vez</button><button type="button" class="btn ej-volver">Otros ejercicios</button></div></div>`;
      const ul = cuerpo.querySelector('.ej-fin-l');
      r.lineas.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
      cuerpo.querySelector('.ej-otra').addEventListener('click', () => abrir(e));
      cuerpo.querySelector('.ej-volver').addEventListener('click', () => cerrar());
      pintarMarcador();
    }
    M.on('oculta', () => { if (actual && actual.pausar) actual.pausar(); });
    M.on('seccion', d => { if (d.antes === 'ejercicios' && actual && actual.pausar) actual.pausar(); });
  }

  // ---------- ayudas ----------
  function instrumento() {
    const a = M.afinador && M.afinador.actual ? M.afinador.actual() : null;
    const ins = M.afinador && M.afinador.instrumento ? M.afinador.instrumento() : null;
    return { notas: a && a.notas ? a.notas.slice() : [], transpone: (a && a.transpone) || 0, nombre: ins ? ins.nombre : '', afinacion: a ? a.nombre : '' };
  }
  const frecDe = m => (M.afinador && M.afinador.frecDe ? M.afinador.frecDe(m) : N.frec(m));
  const nombre = (m, tr) => N.nombre(m + (tr || 0));

  // Escucha el micro y da notas estables: cada({midi, cents, frec}) o cada(null) si hay silencio.
  async function oir(cada, o) {
    o = o || {};
    const ctx = M.ctx();
    const s = await M.microfono.pedir('ejercicios');
    const fuente = ctx.createMediaStreamSource(s);
    const ult = [];
    let silencio = 0;
    const parar = Tono.escuchar(fuente, ctx, r => {
      if (r.frec > 0 && r.claridad > 0.86) {
        silencio = 0;
        const m = N.midiDe(r.frec);
        ult.push(m); if (ult.length > 3) ult.shift();
        const red = Math.round(m);
        if (ult.length === 3 && ult.every(x => Math.abs(x - red) < 0.62)) {
          const sorted = ult.slice().sort((a, b) => a - b);
          const med = sorted[1];
          // cents contra la nota con el La y el temperamento elegidos
          cada({ midi: red, cents: 1200 * Math.log2(N.frec(med) / frecDe(red)), frec: N.frec(med), nivel: r.nivel });
        }
      } else if (++silencio > 3) { ult.length = 0; cada(null); }
    }, { min: Math.max(25, o.min || 50), max: 2200 });
    M.despierto(true);
    return function () {
      parar();
      try { fuente.disconnect(); } catch (e) {}
      M.microfono.soltar('ejercicios');
      M.despierto(false);
    };
  }

  // Botón de arranque con micro: devuelve una promesa que se cumple al pulsar
  function botonEmpezar(cont, texto) {
    return new Promise(ok => {
      const b = M.el(`<button type="button" class="btn principal ej-go"><span class="pto"></span><span class="txt"></span></button>`);
      b.querySelector('.txt').textContent = texto || 'Empezar';
      cont.appendChild(b);
      b.addEventListener('click', () => { b.remove(); ok(); }, { once: true });
    });
  }

  // Nota de partida para lo que no tiene cuerdas (o la voz); se guarda
  function selectorPartida(cont, def, alCambiar) {
    let m = aj.get('ej-partida', def);
    const c = M.el(`<div class="campo">Empieza en <div class="paso"><button type="button" data-d="-1" aria-label="Medio tono abajo">−</button><output translate="no"></output><button type="button" data-d="1" aria-label="Medio tono arriba">+</button></div></div>`);
    const out = c.querySelector('output');
    const pintar = () => { out.textContent = N.nombre(m); };
    c.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      m = Math.max(24, Math.min(96, m + +b.dataset.d)); aj.set('ej-partida', m); pintar();
      Sintes.pulsar(frecDe(m), { vol: 0.5, dur: 1.2 }); alCambiar && alCambiar(m);
    }));
    pintar(); cont.appendChild(c);
    return () => m;
  }

  // ---------- seguir notas (dedos y escala) ----------
  function seguirNotas(cuerpo, fin, preparar) {
    const ins = instrumento();
    cuerpo.innerHTML = `<div class="ej-ajustes fila-campos"></div>
      <p class="ej-con"></p>
      <div class="ej-cinta" hidden>
        <div class="ej-ahora"><small class="ej-pos"></small><b class="ej-nota" translate="no">—</b><small class="ej-donde"></small></div>
        <div class="ej-siguen" translate="no"></div>
      </div>
      <div class="ej-estado" hidden>
        <div class="ej-dato"><small>Puntos</small><b class="ej-p">0</b></div>
        <div class="ej-dato"><small>Combo</small><b class="ej-combo">×1</b></div>
        <div class="ej-dato"><small>Fallos</small><b class="ej-f">0</b></div>
        <div class="ej-dato"><small>Oigo</small><b class="ej-oigo" translate="no">—</b></div>
      </div>
      <div class="ej-arranque"></div>`;
    const $ = s => cuerpo.querySelector(s);
    const conf = preparar($('.ej-ajustes'), ins);
    $('.ej-con').innerHTML = ins.notas.length ? '<span></span> <small>Cámbialo en el Afinador.</small>' : '';
    if (ins.notas.length) $('.ej-con span').textContent = 'Con: ' + ins.nombre + ' · ' + ins.afinacion;
    $('.ej-con').hidden = !ins.notas.length;
    let pararMic = null, vivo = true;
    const juego = { parar() { vivo = false; if (pararMic) pararMic(); pararMic = null; }, pausar() { juego.parar(); } };

    botonEmpezar($('.ej-arranque'), 'Empezar a tocar').then(async () => {
      if (!vivo) return;
      const seq = conf.secuencia();
      $('.ej-ajustes').hidden = true;
      $('.ej-cinta').hidden = false; $('.ej-estado').hidden = false;
      let idx = 0, puntos = 0, combo = 0, maxCombo = 0, fallos = 0, t0 = 0, falloEn = -1, malaN = 0, mala = null;
      const errores = [];
      function pintar() {
        const m = seq[idx];
        $('.ej-nota').textContent = nombre(m, ins.transpone);
        $('.ej-pos').textContent = (idx + 1) + ' / ' + seq.length;
        $('.ej-donde').textContent = conf.donde ? conf.donde(idx) : '';
        $('.ej-siguen').innerHTML = seq.slice(idx + 1, idx + 7).map(x => '<span>' + esc(nombre(x, ins.transpone)) + '</span>').join('');
        $('.ej-p').textContent = puntos;
        $('.ej-combo').textContent = '×' + mult();
        $('.ej-f').textContent = fallos;
      }
      const mult = () => 1 + Math.min(2, Math.floor(combo / 5) * 0.5);
      function pulso(clase) { const a = $('.ej-ahora'); a.classList.remove('bien', 'mal'); void a.offsetWidth; a.classList.add(clase); }
      pintar();
      try {
        pararMic = await oir(n => {
          if (!vivo) return;
          if (!n) { $('.ej-oigo').textContent = '—'; malaN = 0; return; }
          $('.ej-oigo').textContent = nombre(n.midi, ins.transpone) + ' ' + (n.cents >= 0 ? '+' : '−') + Math.abs(n.cents).toFixed(0);
          const obj = seq[idx];
          const ok = n.midi === obj || Math.abs(n.midi - obj) === 12;
          if (ok) {
            if (!t0) t0 = performance.now();
            const acc = Math.abs(n.cents);
            errores.push(acc);
            puntos += Math.round((10 + Math.max(0, 10 - acc / 2.5)) * mult());
            combo++; maxCombo = Math.max(maxCombo, combo); malaN = 0;
            pulso('bien');
            idx++;
            if (idx >= seq.length) return acabar();
            pintar();
          } else {
            // la nota anterior aún suena: no es fallo
            if (idx > 0 && (n.midi === seq[idx - 1] || (idx > 1 && n.midi === seq[idx - 2]))) return;
            if (mala === n.midi) malaN++; else { mala = n.midi; malaN = 1; }
            if (malaN === 4 && falloEn !== idx + ':' + n.midi) {
              falloEn = idx + ':' + n.midi; fallos++; combo = 0; pulso('mal'); pintar();
            }
          }
        }, { min: N.frec(Math.min.apply(null, seq)) * 0.6 });
      } catch (e) { $('.ej-arranque').innerHTML = '<p class="nota"></p>'; $('.ej-arranque p').textContent = e.message || String(e); return; }
      function acabar() {
        const seg = Math.max(1, (performance.now() - t0) / 1000);
        juego.parar();
        const media = errores.reduce((a, b) => a + b, 0) / Math.max(1, errores.length);
        const extra = Math.max(0, Math.round((seq.length * 1.5 - seg) * 3));
        const lineas = [
          seq.length + ' notas en ' + M.tiempoCorto(seg),
          'Precisión media: ' + media.toFixed(0) + ' cents',
          'Fallos: ' + fallos + ' · mejor combo: ' + maxCombo,
          'Soltura: +' + extra + ' puntos'
        ];
        fin({ puntos: puntos + extra, lineas, logros: fallos === 0 && seq.length >= 8 ? ['perfecto'] : [] });
      }
    });
    return juego;
  }

  const JUEGOS = {
    dedos(cuerpo, fin) {
      return seguirNotas(cuerpo, fin, (aj2, ins) => {
        let partida = () => 48;
        if (ins.notas.length > 8) ins.notas = [];
        if (!ins.notas.length) {
          partida = selectorPartida(aj2, 48);
          aj2.insertAdjacentHTML('beforeend', '<p class="nota">Sin cuerdas: una octava cromática, subiendo y bajando. Elige instrumento en el Afinador para tocarlo por cuerdas.</p>');
        }
        let donde = [];
        return {
          secuencia() {
            const s = [];
            donde = [];
            if (ins.notas.length) {
              const cuerdas = ins.notas.map((n, i) => ({ n, i })).sort((a, b) => a.n - b.n);
              cuerdas.forEach(c => { for (let t = 1; t <= 4; t++) { s.push(c.n + t); donde.push([ins.notas.length - c.i, t]); } });
            } else {
              const p = partida();
              for (let t = 0; t <= 12; t++) { s.push(p + t); donde.push(null); }
            }
            const ida = s.slice(), d1 = donde.slice();
            for (let i = ida.length - 2; i >= 0; i--) { s.push(ida[i]); donde.push(d1[i]); }
            // sin notas repetidas seguidas
            for (let i = s.length - 1; i > 0; i--) if (s[i] === s[i - 1]) { s.splice(i, 1); donde.splice(i, 1); }
            return s;
          },
          donde(i) { const d = donde[i]; return d ? 'Cuerda ' + d[0] + ' · traste ' + d[1] : ''; }
        };
      });
    },

    escala(cuerpo, fin) {
      return seguirNotas(cuerpo, fin, (aj2, ins) => {
        const sel = M.el('<label class="campo">Escala <select></select></label>');
        ESCALAS.forEach(e => sel.querySelector('select').insertAdjacentHTML('beforeend', `<option value="${e.id}">${esc(e.nombre)}</option>`));
        sel.querySelector('select').value = aj.get('ej-escala', 'mayor');
        sel.querySelector('select').addEventListener('change', ev => aj.set('ej-escala', ev.target.value));
        aj2.appendChild(sel);
        const def = ins.notas.length ? Math.min.apply(null, ins.notas) : 48;
        const partida = selectorPartida(aj2, def);
        const oct = M.el('<label class="campo">Octavas <select><option value="1">1</option><option value="2">2</option></select></label>');
        oct.querySelector('select').value = aj.get('ej-octavas', 1);
        oct.querySelector('select').addEventListener('change', ev => aj.set('ej-octavas', +ev.target.value));
        aj2.appendChild(oct);
        aj2.insertAdjacentHTML('beforeend', '<p class="nota">La escala empieza en la nota que elijas, que es su tónica.</p>');
        return {
          secuencia() {
            const e = ESCALAS.find(x => x.id === sel.querySelector('select').value) || ESCALAS[0];
            const p = partida(), o = +oct.querySelector('select').value;
            let up = [];
            for (let k = 0; k < o; k++) e.p.forEach((x, i) => { if (k === 0 || i > 0) up.push(p + 12 * k + x); });
            const s = up.concat(up.slice(0, -1).reverse());
            return s;
          }
        };
      });
    },

    clava(cuerpo, fin) {
      const ins = instrumento();
      cuerpo.innerHTML = `<div class="ej-ajustes fila-campos"></div>
        <div class="ej-diana" hidden>
          <p class="ej-ronda"></p>
          <div class="ej-circulo"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="fondo"/><circle cx="60" cy="60" r="52" class="lleno"/></svg>
            <b class="ej-nota" translate="no">—</b></div>
          <div class="ej-barra-c"><i class="ej-aguja"></i><span class="ej-zona"></span></div>
          <p class="ej-pista" aria-live="polite"></p>
          <div class="ej-estado"><div class="ej-dato"><small>Puntos</small><b class="ej-p">0</b></div><div class="ej-dato"><small>Clavadas</small><b class="ej-ok">0</b></div><div class="ej-dato"><small>Tiempo</small><b class="ej-t">12</b></div></div>
          <button type="button" class="btn peque ej-repite">▶ Oírla otra vez</button>
        </div>
        <div class="ej-arranque"></div>`;
      const $ = s => cuerpo.querySelector(s);
      const conRef = M.el('<button type="button" class="conmutar" aria-pressed="true">La oigo antes</button>');
      conRef.setAttribute('aria-pressed', aj.get('ej-clava-ref', true) ? 'true' : 'false');
      conRef.addEventListener('click', () => { const v = conRef.getAttribute('aria-pressed') !== 'true'; conRef.setAttribute('aria-pressed', v); aj.set('ej-clava-ref', v); });
      const aj2 = $('.ej-ajustes');
      let partida = null;
      if (!ins.notas.length) partida = selectorPartida(aj2, 52);
      aj2.appendChild(conRef);
      aj2.insertAdjacentHTML('beforeend', '<p class="nota">Vale cualquier octava, así que sirve para cantar. Llena el círculo manteniendo la nota a menos de 15 cents.</p>');
      let vivo = true, pararMic = null, reloj = 0;
      const juego = { parar() { vivo = false; clearInterval(reloj); if (pararMic) pararMic(); pararMic = null; }, pausar() { juego.parar(); } };
      botonEmpezar($('.ej-arranque'), 'Empezar').then(async () => {
        if (!vivo) return;
        aj2.hidden = true; $('.ej-diana').hidden = false;
        const ref = conRef.getAttribute('aria-pressed') === 'true';
        const lo = ins.notas.length ? Math.min.apply(null, ins.notas) : partida();
        const hi = ins.notas.length ? Math.max.apply(null, ins.notas) + 5 : lo + 12;
        const RONDAS = 10, TIEMPO = 12, LLENAR = 1.0;
        let ronda = 0, obj = 0, puntos = 0, clavadas = 0, sordoHasta = 0, lleno = 0, tRonda = 0, tUlt = 0, suma = 0, cuenta = 0, previa = -1;
        const lleno$ = $('.lleno'), C = 2 * Math.PI * 52;
        lleno$.style.strokeDasharray = C; lleno$.style.strokeDashoffset = C;
        function oirla() {
          Sintes.pulsar(frecDe(obj), { vol: 0.6, dur: 1.1 });
          sordoHasta = performance.now() + 1250;     // que el micro no se oiga a sí mismo
        }
        $('.ej-repite').addEventListener('click', oirla);
        $('.ej-repite').hidden = !ref;
        function nueva() {
          ronda++;
          if (ronda > RONDAS) return acabar();
          do { obj = lo + Math.floor(Math.random() * (hi - lo + 1)); } while (obj === previa && hi > lo);
          previa = obj;
          lleno = 0; suma = 0; cuenta = 0; tRonda = performance.now(); tUlt = 0;
          lleno$.style.strokeDashoffset = C;
          $('.ej-ronda').textContent = 'Ronda ' + ronda + ' de ' + RONDAS;
          $('.ej-nota').textContent = N.nombre(obj + ins.transpone, { octava: false });
          $('.ej-pista').textContent = ref ? 'Escucha y repítela' : 'Búscala y tócala';
          $('.ej-diana').classList.remove('bien', 'mal');
          if (ref) oirla(); else sordoHasta = 0;
        }
        function cerrarRonda(ok) {
          const seg = (performance.now() - tRonda) / 1000;
          if (ok) {
            clavadas++;
            const media = suma / Math.max(1, cuenta);
            puntos += Math.round(20 + 30 * Math.max(0, 1 - media / 15) + Math.max(0, 20 - seg * 2));
            $('.ej-pista').textContent = '¡Clavada!';
            $('.ej-diana').classList.add('bien');
          } else { $('.ej-pista').textContent = 'Se acabó el tiempo'; $('.ej-diana').classList.add('mal'); }
          $('.ej-p').textContent = puntos; $('.ej-ok').textContent = clavadas;
          tRonda = 0;
          setTimeout(() => { if (vivo) nueva(); }, 1100);
        }
        function acabar() {
          juego.parar();
          fin({ puntos, lineas: ['Clavadas: ' + clavadas + ' de ' + RONDAS, ref ? 'Con la nota de referencia' : 'Sin referencia'], logros: clavadas === RONDAS ? ['clava10'] : [] });
        }
        reloj = setInterval(() => {
          if (!tRonda) return;
          const q = TIEMPO - (performance.now() - tRonda) / 1000;
          $('.ej-t').textContent = Math.max(0, Math.ceil(q));
          if (q <= 0) cerrarRonda(false);
        }, 200);
        try {
          pararMic = await oir(n => {
            const ahora = performance.now();
            if (!vivo || !tRonda || ahora < sordoHasta) return;
            const ag = $('.ej-aguja');
            if (!n) { ag.style.opacity = .25; tUlt = 0; return; }
            // distancia a la nota sin contar la octava, en cents
            let c = 1200 * Math.log2(n.frec / frecDe(obj));
            c = ((c % 1200) + 1800) % 1200 - 600;
            ag.style.opacity = 1;
            ag.style.left = (50 + Math.max(-50, Math.min(50, c / 2))) + '%';
            const dentro = Math.abs(c) < 15;
            ag.classList.toggle('ok', dentro);
            $('.ej-pista').textContent = dentro ? 'Así, aguanta…' : Math.abs(c) > 100 ? 'Esa no es: busca la nota' : c < 0 ? 'Un poco baja' : 'Un poco alta';
            const dt = tUlt ? Math.min(0.2, (ahora - tUlt) / 1000) : 0; tUlt = ahora;
            if (dentro) { lleno += dt; suma += Math.abs(c); cuenta++; }
            else lleno = Math.max(0, lleno - dt * 0.5);
            lleno$.style.strokeDashoffset = C * (1 - Math.min(1, lleno / LLENAR));
            if (lleno >= LLENAR) cerrarRonda(true);
          }, { min: N.frec(lo) * 0.6 });
        } catch (e) { $('.ej-pista').textContent = e.message || String(e); return; }
        nueva();
      });
      return juego;
    },

    oido(cuerpo, fin) {
      cuerpo.innerHTML = `<div class="ej-oido">
          <p class="ej-ronda"></p>
          <p class="ej-dif">Diferencia: <b class="ej-cents" translate="no"></b></p>
          <div class="ej-botones"><button type="button" class="btn grande" data-r="-1">↓ Más baja</button><button type="button" class="btn grande" data-r="1">↑ Más alta</button></div>
          <button type="button" class="btn peque ej-repite">▶ Repetir</button>
          <p class="ej-pista" aria-live="polite"></p>
          <div class="ej-estado"><div class="ej-dato"><small>Puntos</small><b class="ej-p">0</b></div><div class="ej-dato"><small>Aciertos</small><b class="ej-ok">0</b></div></div>
        </div><div class="ej-arranque"></div>`;
      const $ = s => cuerpo.querySelector(s);
      $('.ej-oido').hidden = true;
      let vivo = true, timers = [];
      const juego = { parar() { vivo = false; timers.forEach(clearTimeout); } };
      botonEmpezar($('.ej-arranque'), 'Empezar').then(() => {
        if (!vivo) return;
        $('.ej-oido').hidden = false;
        const RONDAS = 15;
        let ronda = 0, d = 40, base = 0, signo = 1, puntos = 0, aciertos = 0, espera = false;
        const ds = [];
        function sonar() {
          timers.forEach(clearTimeout); timers = [];
          const f = N.frec(base);
          Sintes.pulsar(f, { vol: 0.6, dur: 1.0 });
          timers.push(setTimeout(() => { if (vivo) Sintes.pulsar(f * Math.pow(2, signo * d / 1200), { vol: 0.6, dur: 1.0 }); }, 1050));
        }
        function nueva() {
          ronda++;
          if (ronda > RONDAS) return acabar();
          base = 52 + Math.floor(Math.random() * 18);
          signo = Math.random() < 0.5 ? -1 : 1;
          $('.ej-ronda').textContent = 'Ronda ' + ronda + ' de ' + RONDAS;
          $('.ej-cents').textContent = (d < 10 ? d.toFixed(1) : Math.round(d)) + ' cents';
          $('.ej-pista').textContent = '¿La segunda nota está más alta o más baja?';
          $('.ej-oido').classList.remove('bien', 'mal');
          espera = true;
          sonar();
        }
        $('.ej-repite').addEventListener('click', sonar);
        cuerpo.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
          if (!espera) return;
          espera = false;
          const ok = +b.dataset.r === signo;
          ds.push(d);
          if (ok) {
            aciertos++;
            puntos += Math.round(10 + 60 / d);
            $('.ej-pista').textContent = '¡Bien!';
            d = Math.max(1, d * 0.7);
          } else {
            $('.ej-pista').textContent = signo > 0 ? 'Era más alta' : 'Era más baja';
            d = Math.min(100, d * 1.6);
          }
          $('.ej-oido').classList.add(ok ? 'bien' : 'mal');
          $('.ej-p').textContent = puntos; $('.ej-ok').textContent = aciertos;
          timers.push(setTimeout(() => { if (vivo) nueva(); }, 900));
        }));
        function acabar() {
          juego.parar();
          const fin6 = ds.slice(-6);
          const umbral = Math.max(1, Math.round(fin6.reduce((a, b) => a + b, 0) / fin6.length));
          const logros = [];
          if (umbral <= 10) logros.push('oido10');
          if (umbral <= 5) logros.push('oido5');
          fin({ puntos, lineas: ['Aciertos: ' + aciertos + ' de ' + RONDAS, 'Tu oído distingue unos ' + umbral + ' cents'], extra: [['oido-umbral', umbral, true]], logros });
        }
        nueva();
      });
      return juego;
    },

    oreja(cuerpo, fin) {
      cuerpo.innerHTML = `<div class="ej-oreja">
          <p class="ej-ronda"></p>
          <label class="campo ej-rueda">Tu nota <input type="range" min="-100" max="100" step="0.5" value="0"></label>
          <div class="ej-botones"><button type="button" class="btn principal grande ej-ya">Ya suenan iguales</button></div>
          <p class="ej-pista" aria-live="polite"></p>
          <div class="ej-estado"><div class="ej-dato"><small>Puntos</small><b class="ej-p">0</b></div></div>
        </div><div class="ej-arranque"></div>`;
      const $ = s => cuerpo.querySelector(s);
      $('.ej-oreja').hidden = true;
      $('.ej-arranque').insertAdjacentHTML('afterbegin', '<p class="nota">Cuando dos notas casi iguales suenan juntas se oye un «guau-guau» (batido). Cuanto más lento, más cerca estás: afinado, desaparece.</p>');
      let vivo = true, a = null, b = null, t = 0;
      const juego = {
        parar() { vivo = false; clearTimeout(t); if (a) a.parar(); if (b) b.parar(); a = b = null; },
        pausar() { if (a) a.parar(); if (b) b.parar(); a = b = null; }
      };
      botonEmpezar($('.ej-arranque'), 'Empezar').then(() => {
        if (!vivo) return;
        $('.ej-arranque').hidden = true; $('.ej-oreja').hidden = false;
        const RONDAS = 6, rueda = $('.ej-rueda input');
        let ronda = 0, desvio = 0, f = 0, puntos = 0;
        const errores = [];
        function suena() { if (b) b.frec(f * Math.pow(2, (desvio + +rueda.value) / 1200)); }
        rueda.addEventListener('input', suena);
        function nueva() {
          ronda++;
          if (ronda > RONDAS) return acabar();
          if (a) a.parar(); if (b) b.parar();
          const m = 57 + Math.floor(Math.random() * 12);
          f = N.frec(m);
          desvio = (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 45);
          rueda.value = 0;
          a = Sintes.sostener(f, { tipo: 'puro', vol: 0.32 });
          b = Sintes.sostener(f * Math.pow(2, desvio / 1200), { tipo: 'puro', vol: 0.32 });
          $('.ej-ronda').textContent = 'Ronda ' + ronda + ' de ' + RONDAS;
          $('.ej-pista').textContent = 'Mueve el deslizador hasta que no batan';
          $('.ej-ya').disabled = false;
        }
        $('.ej-ya').addEventListener('click', () => {
          if (!b) return;
          const e = Math.abs(desvio + +rueda.value);
          errores.push(e);
          const p = Math.max(5, Math.round(100 - 5 * e));
          puntos += p;
          $('.ej-pista').textContent = e < 1 ? '¡Perfecto! Te has quedado a menos de 1 cent' : 'Te has quedado a ' + e.toFixed(1) + ' cents';
          $('.ej-p').textContent = puntos;
          $('.ej-ya').disabled = true;
          if (a) a.parar(); if (b) b.parar(); a = b = null;
          t = setTimeout(() => { if (vivo) nueva(); }, 1400);
        });
        function acabar() {
          juego.parar();
          const media = errores.reduce((x, y) => x + y, 0) / errores.length;
          fin({ puntos, lineas: ['Error medio: ' + media.toFixed(1) + ' cents'], logros: media < 2 ? ['oreja'] : [] });
        }
        nueva();
      });
      return juego;
    }
  };

  M.tiempoCorto = M.tiempoCorto || (s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); });
})();
