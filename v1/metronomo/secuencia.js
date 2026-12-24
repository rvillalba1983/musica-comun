/*
 * Modo secuencia de los metrónomos (común: palo por defecto, claves y palabras salen de window.MusicaApp).
 *
 * Una secuencia es una lista de tramos. Cada tramo dice qué palo, qué marcaje
 * y a qué velocidad suena, y cuánto dura (minutos, segundos o compases).
 * El cambio de un tramo al siguiente se hace siempre al empezar un compás,
 * para no romper el compás a mitad.
 *
 * El módulo no hace sonido: habla con el motor del metrónomo por esta API
 * (adaptable en crearSecuenciador):
 *   motor.configurar({ palo, marcaje, bpm })   cambia en caliente
 *   motor.start() / motor.stop()
 *   motor.onCompas(fn)                         fn(numeroCompas) al empezar cada compás
 *   motor.avisar?(texto)                        opcional: jaleo/voz de aviso antes del cambio
 */
(function (global) {
  'use strict';

  const UNIDADES = { min: 60, seg: 1 };
  const INICIO = (window.MusicaApp && window.MusicaApp.inicio) || {};

  /** Tramo con valores por defecto. */
  function tramo(datos) {
    const t = Object.assign({
      nombre: '',
      palo: INICIO.palo || 'tangos',
      marcaje: INICIO.marcaje || 'tangos-tradicional',
      bpm: 90,
      bpmFinal: null,          // si se pone, la velocidad sube/baja poco a poco durante el tramo
      duracion: 2,
      unidad: 'min',           // 'min' | 'seg' | 'compases'
    }, datos);
    // Puede venir de un enlace o de otra persona, y acaba en el HTML: los números, números; los textos, textos
    const num = (v, def) => { v = Number(v); return v > 0 && isFinite(v) ? v : def; };
    t.bpm = num(t.bpm, 90); t.bpmFinal = num(t.bpmFinal, null); t.duracion = num(t.duracion, 2);
    if (t.unidad !== 'seg' && t.unidad !== 'compases') t.unidad = 'min';
    ['nombre', 'palo', 'marcaje'].forEach(f => { t[f] = t[f] == null ? '' : String(t[f]); });
    return t;
  }

  /** Duración del tramo en segundos (aprox. si va en compases). */
  function segundosDe(t, tiemposPorCompas) {
    if (t.unidad === 'compases') {
      const bpmMedio = t.bpmFinal ? (t.bpm + t.bpmFinal) / 2 : t.bpm;
      return t.duracion * (tiemposPorCompas || 4) * 60 / bpmMedio;
    }
    return t.duracion * UNIDADES[t.unidad];
  }

  function formatoTiempo(seg) {
    seg = Math.max(0, Math.round(seg));
    const m = Math.floor(seg / 60), s = seg % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  /**
   * Crea el secuenciador.
   * opciones:
   *   tiemposPorCompas(palo) -> número (por defecto 4, tangos)
   *   avisoCompases: compases antes del cambio en que se avisa (0 = sin aviso)
   *   repetir: al acabar vuelve al primer tramo
   *   onCambio(indice, tramo), onProgreso(estado), onFin()
   */
  function crearSecuenciador(motor, opciones) {
    const op = Object.assign({
      tiemposPorCompas: () => 4,
      avisoCompases: 0,          // sin jaleo de aviso: Lito quiere jaleos solo esporádicos y propios de cada palo
      repetir: false,
      onCambio: () => {}, onProgreso: () => {}, onFin: () => {},
    }, opciones);

    let tramos = [];
    let i = -1, inicioTramo = 0, compasesTramo = 0, activo = false, avisado = false, reloj = null;
    let pausa = null;       // {i, enTramo, compasesTramo} si está en pausa: se puede seguir desde ahí
    let terminada = false;  // llegó al final (se queda en el visor hasta cerrarla)
    let pendiente = null;   // tramo ya pedido al motor, que entra en el compás siguiente
    let seguirDesde = null; // al reanudar: segundos que llevaba el tramo (la cuenta de entrada no cuenta)

    function actual() { return tramos[i]; }
    function ahora() { return performance.now() / 1000; }

    function bpmEn(t, fraccion) {
      if (!t.bpmFinal) return t.bpm;
      return Math.round(t.bpm + (t.bpmFinal - t.bpm) * Math.min(1, Math.max(0, fraccion)));
    }

    function fraccionTramo() {
      const t = actual();
      if (!t) return 0;
      if (t.unidad === 'compases') return compasesTramo / t.duracion;
      return (ahora() - inicioTramo) / segundosDe(t);
    }

    function pedir(t, bpm) { motor.configurar({ palo: t.palo, marcaje: t.marcaje, bpm: bpm || t.bpm }); }

    function entrarEn(n, yaPedido) {
      i = n; inicioTramo = ahora(); compasesTramo = 0; avisado = false; pendiente = null;
      if (!yaPedido) pedir(actual());
      op.onCambio(i, actual());
    }

    function siguienteIndice() {
      if (i + 1 < tramos.length) return i + 1;
      return op.repetir ? 0 : -1;
    }

    // El motor aplica configurar() al empezar el compás SIGUIENTE, así que en cada
    // compás decidimos si el próximo ya pertenece al tramo siguiente.
    function alCompas(n) {
      if (!activo) return;
      // Tras la cuenta de entrada, el tiempo del tramo cuenta desde el primer compás de verdad
      if (n === 0 && pendiente === null) {
        if (seguirDesde != null) inicioTramo = ahora() - seguirDesde;
        else if (compasesTramo === 0) inicioTramo = ahora();
      }
      seguirDesde = null;
      if (pendiente !== null) {
        if (pendiente < 0) { terminar(); return; }
        entrarEn(pendiente, true);
      }
      const t = actual();
      compasesTramo++;
      const segCompas = op.tiemposPorCompas(t.palo) * 60 / bpmEn(t, fraccionTramo());
      const acabaTrasEste = t.unidad === 'compases'
        ? compasesTramo >= t.duracion
        : (ahora() - inicioTramo) + segCompas >= segundosDe(t) - segCompas / 2;
      if (acabaTrasEste) {
        pendiente = siguienteIndice();
        if (pendiente >= 0) pedir(tramos[pendiente]);
        return;
      }
      // Rampa de velocidad, compás a compás.
      if (t.bpmFinal) pedir(t, bpmEn(t, fraccionTramo() + segCompas / segundosDe(t, op.tiemposPorCompas(t.palo))));
      // Aviso opcional (voz/jaleo) un compás antes del cambio.
      if (op.avisoCompases && !avisado && motor.avisar && siguienteIndice() >= 0) {
        const quedan = t.unidad === 'compases'
          ? (t.duracion - compasesTramo) * segCompas
          : segundosDe(t) - (ahora() - inicioTramo) - segCompas;
        if (quedan <= segCompas * op.avisoCompases) { avisado = true; motor.avisar('cambio'); }
      }
    }

    function estado() {
      const t = actual();
      const total = tramos.reduce((s, x) => s + segundosDe(x, op.tiemposPorCompas(x.palo)), 0);
      const previo = tramos.slice(0, Math.max(0, i)).reduce((s, x) => s + segundosDe(x, op.tiemposPorCompas(x.palo)), 0);
      const durT = t ? segundosDe(t, op.tiemposPorCompas(t.palo)) : 0;
      const enTramo = !t ? 0 : terminada ? durT : pausa ? Math.min(durT, t.unidad === 'compases' ? pausa.compasesTramo / t.duracion * durT : pausa.enTramo)
        : Math.min(durT, (t.unidad === 'compases' ? fraccionTramo() * durT : ahora() - inicioTramo));
      return {
        activo, pausada: !!pausa, terminada, indice: i, tramo: t,
        bpmActual: t ? bpmEn(t, fraccionTramo()) : null,
        quedaTramo: durT - enTramo,
        transcurrido: previo + enTramo, total,
        siguiente: tramos[i + 1] || (op.repetir ? tramos[0] : null),
      };
    }

    function arrancarReloj() {
      clearInterval(reloj);
      reloj = setInterval(() => op.onProgreso(estado()), 250);
    }

    function iniciar(lista) {
      if (lista) tramos = lista.map(tramo);
      if (!tramos.length) return;
      pausa = null; terminada = false;
      activo = true;
      entrarEn(0);
      motor.start();
      arrancarReloj();
    }

    // Pausa: para el sonido pero recuerda el tramo y lo que llevaba, para seguir desde ahí.
    function pausar() {
      if (!activo) return;
      const t = actual();
      pausa = { i, enTramo: ahora() - inicioTramo, compasesTramo };
      activo = false; clearInterval(reloj); reloj = null; pendiente = null;
      if (motor.estado().sonando) motor.stop();
      op.onProgreso(estado());
    }

    function reanudar() {
      if (!pausa) return iniciar();
      if (!tramos.length) return;
      i = Math.min(pausa.i, tramos.length - 1);
      const t = actual();
      inicioTramo = ahora() - pausa.enTramo; compasesTramo = pausa.compasesTramo; seguirDesde = pausa.enTramo;
      avisado = false; pendiente = null; pausa = null; terminada = false;
      activo = true;
      pedir(t, bpmEn(t, fraccionTramo()));
      op.onCambio(i, t);
      motor.start();
      arrancarReloj();
    }

    // Llega al final: se para y se queda en el visor como terminada.
    function terminar() {
      activo = false; clearInterval(reloj); reloj = null; pendiente = null;
      pausa = null; terminada = true;
      motor.stop();
      op.onProgreso(estado());
      op.onFin();
    }

    // Cerrar del todo: se olvida dónde iba.
    function detener() {
      const habia = activo || pausa || terminada;
      activo = false; clearInterval(reloj); reloj = null; pendiente = null;
      pausa = null; terminada = false;
      if (motor.estado().sonando) motor.stop();
      i = -1;
      if (habia) op.onProgreso(estado());
    }

    // Saltar a otro tramo: entra en el compás siguiente.
    function saltar(delta) {
      if (!activo) return;
      pendiente = Math.min(tramos.length - 1, Math.max(0, i + delta));
      pedir(tramos[pendiente]);
    }

    motor.onCompas(alCompas);
    // Si se para desde fuera (botón grande, barra espaciadora…), queda en pausa
    if (motor.onStop) motor.onStop(() => { if (activo) { pausar(); op.onPausa && op.onPausa(); } });

    return {
      iniciar, detener, pausar, reanudar, saltar, estado,
      setTramos(l) { tramos = l.map(tramo); },
      getTramos() { return tramos.slice(); },
      set repetir(v) { op.repetir = !!v; },
      get repetir() { return op.repetir; },
    };
  }

  /* ---- Guardar y compartir ---- */

  const CLAVE = ((window.MusicaApp || {}).prefijo || 'metronomo-flamenco') + '.secuencias';

  function guardadas() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; }
  }
  function guardar(nombre, tramos) {
    const todas = guardadas(); todas[nombre] = tramos; localStorage.setItem(CLAVE, JSON.stringify(todas));
  }
  function borrar(nombre) {
    const todas = guardadas(); delete todas[nombre]; localStorage.setItem(CLAVE, JSON.stringify(todas));
  }
  // 12-dic: bpm estándar (rumba en blancas, tanguillos y zapateado en negra con puntillo). Las secuencias
  // guardadas antes (navegador, web o enlace) contaban pulsos de la rejilla y no llevan tempo: 2;
  // se pasan al abrirlas para que suenen igual que antes.
  const TEMPO = 2;
  function aTempoEstandar(t) {
    if (!t || t.tempo === TEMPO) return t;
    const M = global.FlamencoMarcajes;
    const u = (M && M.pulsosPorTiempo) ? M.pulsosPorTiempo(t.palo) : 1;
    const c = Object.assign({}, t, { tempo: TEMPO });
    if (u > 1) {
      if (c.bpm) c.bpm = Math.round(c.bpm / u);
      if (c.bpmFinal) c.bpmFinal = Math.round(c.bpmFinal / u);
    }
    return c;
  }
  // Para compartir por enlace: #sec=<base64 de JSON>
  function aEnlace(tramos) {
    const json = JSON.stringify(tramos.map(t => [t.palo, t.marcaje, t.bpm, t.bpmFinal || 0, t.duracion, t.unidad, t.nombre || '', TEMPO]));
    return '#sec=' + btoa(unescape(encodeURIComponent(json)));
  }
  function deEnlace(hash) {
    const m = /#sec=([^&]+)/.exec(hash || '');
    if (!m) return null;
    try {
      return JSON.parse(decodeURIComponent(escape(atob(m[1])))).map(a => tramo(aTempoEstandar({
        palo: a[0], marcaje: a[1], bpm: a[2], bpmFinal: a[3] || null, duracion: a[4], unidad: a[5], nombre: a[6], tempo: a[7],
      })));
    } catch (e) { return null; }
  }

  global.Secuencia = { tramo, segundosDe, formatoTiempo, crearSecuenciador, guardadas, guardar, borrar, aEnlace, deEnlace, aTempoEstandar, TEMPO };
})(typeof window !== 'undefined' ? window : globalThis);
/*
 * Interfaz del modo secuencia. Uso:
 *   SecuenciaUI.montar(document.getElementById('secuencia'), motor, {
 *     palos: { tangos: 'Tangos' },
 *     marcajes: { tangos: { basico: 'Básico', ... } },
 *     tiemposPorCompas: palo => 4,
 *   });
 */
(function (global) {
  'use strict';
  const S = global.Secuencia;
  const PAL = Object.assign({ Palo: 'Palo', palo: 'palo' }, (global.MusicaApp || {}).palabras);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function montar(raiz, motor, cfg) {
    const plantillas = cfg.plantillas || [];
    const paloActual = () => (cfg.paloActual && cfg.paloActual()) || Object.keys(cfg.palos)[0];
    // Sin tramos a la vista hasta que se crea una nueva o se abre una plantilla o una guardada
    // (o se entra con un enlace compartido #sec=).
    let tramos = S.deEnlace(location.hash) || [];
    const opcionesDe = (obj, sel) => Object.entries(obj).map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const tr = t => (global.I18N ? global.I18N.t(t) : t);
    const sinMas = t => tr(t).replace(/^\+\s*/, '');
    const conDock = () => document.body.classList.contains('con-dock');

    raiz.classList.add('sec');
    raiz.innerHTML = `
      <h2>Secuencia</h2>
      <div class="st">
      <div class="st-elegir">
        <div class="st-usos" role="group" aria-label="Plantilla"></div>
        <label class="st-palo"><span>${PAL.Palo}</span><select class="sec-filtro">${opcionesDe(cfg.palos, paloActual())}</select></label>
        <button type="button" class="st-seguir" hidden></button>
        <div class="st-lista"></div>
        <p class="sec-donde" hidden></p>
        <button type="button" class="sec-nueva">+ Nueva secuencia</button>
      </div>
      <div class="sec-editor" hidden>
        <div class="st-cab">
          <button type="button" class="st-ico st-volver" title="Volver" aria-label="Volver">‹</button>
          <div class="st-tit"><b translate="no"></b><small class="sec-total" translate="no"></small></div>
          <button type="button" class="st-ico sec-guardar" title="Guardar" aria-label="Guardar"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h12.5L20 7.5V20H4zM8 4v5h7V4M7.5 20v-6.5h9V20"/></svg></button>
          <button type="button" class="st-ico st-mas-b" title="Más opciones" aria-label="Más opciones" aria-expanded="false">⋯</button>
        </div>
        <div class="st-mas" hidden>
          <label><input type="checkbox" class="sec-repetir"> <span>Repetir al acabar</span></label>
          <button type="button" class="sec-compartir">Copiar enlace</button>
          <button type="button" class="sec-borrar" disabled title="Borrar la secuencia abierta">Borrar</button>
          <p class="sec-donde"></p>
        </div>
        <div class="st-graf" dir="ltr"><div class="st-bloques"></div><div class="st-eje" aria-hidden="true" translate="no"></div></div>
        <div class="st-nav" hidden><button type="button" class="st-ico" data-ir="-1" title="Tramo anterior" aria-label="Tramo anterior">‹</button><b translate="no"></b><button type="button" class="st-ico" data-ir="1" title="Tramo siguiente" aria-label="Tramo siguiente">›</button></div>
        <div class="st-ficha"></div>
        <div class="st-acc">
          <button type="button" class="sec-anadir st-ico" title="${sinMas('+ Añadir tramo')}" aria-label="${sinMas('+ Añadir tramo')}">+</button>
          <button type="button" class="sec-play"><span></span> <span translate="no"></span></button>
          <button type="button" class="st-cancelar">Cancelar</button>
        </div>
        <p class="sec-desc" hidden></p>
      </div>
      <div class="sec-estado" hidden>
        <div class="st-graf" dir="ltr" title="Secuencia completa"><div class="st-bloques"></div><div class="st-eje" aria-hidden="true" translate="no"></div></div>
        <div class="sec-cab"><span class="sec-etiqueta">Secuencia</span><span class="sec-ahora"></span>
          <span class="sec-mini"><button type="button" class="sec-p-ant sec-ant" title="Tramo anterior">⏮</button><button type="button" class="sec-p-parar" title="Pausar la secuencia">⏸ Pausa</button><button type="button" class="sec-p-sig sec-sig" title="Tramo siguiente">⏭</button><button type="button" class="sec-p-reiniciar" title="Empezar la secuencia desde el principio">↺</button><button type="button" class="sec-p-cerrar" title="Cerrar la secuencia">✕</button></span></div>
        <div class="sec-cifras">
          <div><small>Cambio en</small><b class="sec-cambio">0:00</b></div>
          <div><small>Total</small><b class="sec-total-t">0:00 / 0:00</b></div>
          <div><small>Queda</small><b class="sec-queda">0:00</b></div>
        </div>
        <div class="sec-prog sec-prog-tramo" title="Tramo actual"><div></div></div>
        <div class="sec-luego"></div>
      </div>
      </div>`;
    // El estado de la secuencia se muestra en el panel del compás de arriba, no aquí abajo.
    const estadoEl = raiz.querySelector('.sec-estado');
    const panel = document.getElementById('compas'), rejillaEl = document.getElementById('rejilla');
    if (panel && rejillaEl) { estadoEl.classList.add('en-panel'); rejillaEl.after(estadoEl); }
    const $ = c => raiz.querySelector(c) || (estadoEl.matches(c) ? estadoEl : estadoEl.querySelector(c));
    const ficha = $('.st-ficha'), bloques = $('.st-bloques'), bloquesVisor = estadoEl.querySelector('.st-bloques');
    let sel = 0;             // tramo que se está ajustando
    let titulo = tr('Secuencia');

    const seq = S.crearSecuenciador(motor, {
      tiemposPorCompas: cfg.tiemposPorCompas,
      onCambio: (i) => marcarActivo(i),
      onProgreso: pintarEstado,
      onFin: () => pintarModo(),
      onPausa: () => pintarModo(),
    });

    // Marcajes propios nuevos o borrados: recargar listas y repintar
    window.addEventListener('flamenco:marcajes', () => { if (cfg.recargar) { cfg.recargar(); pintarFicha(); } });

    /* ---- El dibujo: ancho = lo que dura, alto = velocidad ---- */
    const durDe = t => S.segundosDe(t, cfg.tiemposPorCompas(t.palo));
    function formas(ts) {
      const dur = ts.map(durDe), total = dur.reduce((x, y) => x + y, 0) || 1;
      const vs = ts.reduce((l, t) => l.concat(t.bpm, t.bpmFinal || t.bpm), []);
      const mn = Math.min(...vs), mx = Math.max(...vs);
      const alto = v => 34 + (mx === mn ? 0.4 : (v - mn) / (mx - mn)) * 60;
      let acc = 0;
      return ts.map((t, k) => {
        const f = { t, k, ini: acc, izq: 100 * acc / total, ancho: 100 * dur[k] / total,
          forma: `polygon(0 ${(100 - alto(t.bpm)).toFixed(1)}%,100% ${(100 - alto(t.bpmFinal || t.bpm)).toFixed(1)}%,100% 100%,0 100%)` };
        acc += dur[k];
        return f;
      });
    }
    const totalDe = ts => ts.reduce((x, t) => x + durDe(t), 0);
    // «10 min» si son minutos justos; si no, 7:30
    const enCorto = seg => { seg = Math.round(seg); return seg >= 60 && seg % 60 === 0 ? `${seg / 60} ${tr('min')}` : S.formatoTiempo(seg); };
    const caja = (f, dentro) => `class="st-b st-c${f.k % 4}" style="left:${f.izq.toFixed(2)}%;width:${f.ancho.toFixed(2)}%"${dentro || ''}`;
    const mini = ts => `<span class="st-mini" dir="ltr" aria-hidden="true">${formas(ts).map(f => `<i ${caja(f)}><i style="clip-path:${f.forma}"></i></i>`).join('')}</span>`;

    // El mismo dibujo en Secuencia (se toca para elegir tramo) y en la vista Compás
    function dibujar(donde, fs, total, etiqueta) {
      donde.innerHTML = fs.map(f => {
        const [et, atr] = etiqueta(f);
        return `<${et} ${atr} translate="no" ${caja(f)}><i style="clip-path:${f.forma}"></i>${f.ancho > 7 ? `<b>${f.k + 1}</b>` : ''}</${et}>`;
      }).join('') + '<span class="st-aguja" hidden></span>';
      let ult = 0;
      donde.nextElementSibling.innerHTML = '<span style="left:0">0:00</span>' + fs.slice(1).map(f => {
        if (f.izq - ult < 14 || f.izq > 84) return '';
        ult = f.izq;
        return `<span class="st-medio" style="left:${f.izq.toFixed(2)}%">${S.formatoTiempo(f.ini)}</span>`;
      }).join('') + `<span style="right:0">${S.formatoTiempo(total)}</span>`;
    }
    function pintarGraf() {
      const fs = formas(tramos), total = totalDe(tramos);
      dibujar(bloques, fs, total, f => ['button', `type="button" data-k="${f.k}" aria-pressed="${f.k === sel}" aria-label="${f.k + 1}. ${esc(tr(f.t.nombre || ''))} ${f.t.bpm}${f.t.bpmFinal ? ' → ' + f.t.bpmFinal : ''} bpm"`]);
      dibujar(bloquesVisor, fs, total, () => ['span', '']);
      marcarActivo(seq.estado().indice);
      // Con tramos muy estrechos no hay quien atine: flechas para ir de uno a otro
      $('.st-nav').hidden = !fs.some(f => f.ancho < 9);
      $('.st-nav b').textContent = `${sel + 1} / ${tramos.length}`;
      $('.st-nav [data-ir="-1"]').disabled = sel === 0;
      $('.st-nav [data-ir="1"]').disabled = sel >= tramos.length - 1;
      $('.sec-total').textContent = tr(`${tramos.length} ${tramos.length === 1 ? 'tramo' : 'tramos'} · duración total ≈ ${S.formatoTiempo(total)}`)
        .replace(/(\d+)\s*:\s*(\d\d)/, '$1:$2').replace(/≈ /, '≈\u00a0');   // algunos idiomas separan «10 : 00»
      $('.st-tit b').textContent = titulo;
      pintarPlay();
      const e = seq.estado();
      if (e.activo || e.pausada) pintarAguja(e);
    }
    function pintarAguja(e) {
      [bloques, bloquesVisor].forEach(d => {
        const a = d.querySelector('.st-aguja'); if (!a) return;
        a.hidden = !(e.activo || e.pausada);
        a.style.left = Math.min(100, 100 * e.transcurrido / (e.total || 1)).toFixed(2) + '%';
      });
    }

    /* ---- El tramo elegido ---- */
    const paso = (nombre, clase, valor, extra) => `<div class="st-paso"><span class="st-et">${nombre}</span><div><button type="button" class="st-ico" data-paso="-1" aria-label="−">−</button><input class="${clase}" type="number" value="${valor}" ${extra}><button type="button" class="st-ico" data-paso="1" aria-label="+">+</button></div></div>`;
    function pintarFicha() {
      if (!tramos.length) { ficha.innerHTML = ''; return; }
      sel = Math.max(0, Math.min(sel, tramos.length - 1));
      const t = tramos[sel];
      ficha.innerHTML = `
        <div class="st-fcab"><i class="st-num st-c${sel % 4}" aria-hidden="true">${sel + 1}</i>
          <input class="f-nombre" placeholder="Nombre (opcional)" aria-label="Nombre del tramo ${sel + 1}" value="${esc(tr(t.nombre || ''))}">
          <button type="button" class="st-ico" data-a="dup" title="Duplicar" aria-label="Duplicar">⧉</button><button type="button" class="st-ico st-roj" data-a="quitar" title="Quitar" aria-label="Quitar"${tramos.length < 2 ? ' disabled' : ''}>✕</button></div>
        <label class="st-fila"><span>${PAL.Palo}</span><select class="f-palo">${opcionesDe(cfg.palos, t.palo)}</select></label>
        <label class="st-fila"><span>Marcaje</span><select class="f-marcaje">${opcionesDe(cfg.marcajes[t.palo] || {}, t.marcaje)}</select></label>
        <div class="st-dos">${paso('Al empezar', 'f-bpm', t.bpm, 'inputmode="numeric" min="30" max="400" aria-label="Bpm al empezar"')}${paso('Al acabar', 'f-bpmfin', t.bpmFinal || '', 'inputmode="numeric" min="30" max="400" placeholder="igual" aria-label="Bpm al final (vacío = igual)"')}</div>
        <div class="st-dur">${paso('Duración', 'f-dur', t.duracion, 'inputmode="decimal" min="0.25" step="0.25" aria-label="Duración"')}
          <select class="f-unidad" aria-label="Unidad">${opcionesDe({ min: 'min', seg: 'seg', compases: 'compases' }, t.unidad)}</select>
          <div class="st-mover" dir="ltr"><button type="button" class="st-ico" data-a="arriba" title="Mover antes" aria-label="Mover antes"${sel === 0 ? ' disabled' : ''}>←</button><button type="button" class="st-ico" data-a="abajo" title="Mover después" aria-label="Mover después"${sel >= tramos.length - 1 ? ' disabled' : ''}>→</button></div></div>`;
    }
    function pintarLista() { pintarFicha(); pintarGraf(); }
    function elegirTramo(k) { sel = Math.max(0, Math.min(k, tramos.length - 1)); pintarLista(); }

    const limite = v => Math.max(30, Math.min(400, Math.round(v)));
    const tras = () => { pintarGraf(); seq.setTramos(tramos); };
    ficha.addEventListener('change', e => {
      const t = tramos[sel], el = e.target, es = c => el.classList.contains(c);
      if (es('f-nombre')) t.nombre = el.value.trim();
      else if (es('f-palo')) { t.palo = el.value; t.marcaje = Object.keys(cfg.marcajes[t.palo] || {})[0]; pintarFicha(); }
      else if (es('f-marcaje')) t.marcaje = el.value;
      else if (es('f-bpm')) { t.bpm = limite(+el.value || 90); if (t.bpmFinal === t.bpm) t.bpmFinal = null; valores(); }
      else if (es('f-bpmfin')) { t.bpmFinal = +el.value ? limite(+el.value) : null; if (t.bpmFinal === t.bpm) t.bpmFinal = null; valores(); }
      else if (es('f-dur')) { t.duracion = Math.max(0.25, +el.value || 1); if (t.unidad !== 'min') t.duracion = Math.max(1, Math.round(t.duracion)); valores(); }
      else if (es('f-unidad')) {           // el tramo dura lo mismo, contado de otra forma
        const seg = durDe(t); t.unidad = el.value; t.duracion = 1;
        const n = seg / durDe(t);
        t.duracion = t.unidad === 'min' ? Math.max(0.25, Math.round(n * 4) / 4) : Math.max(1, Math.round(n));
        valores();
      }
      tras();
    });
    function valores() {
      const t = tramos[sel];
      ficha.querySelector('.f-bpm').value = t.bpm;
      ficha.querySelector('.f-bpmfin').value = t.bpmFinal || '';
      ficha.querySelector('.f-dur').value = t.duracion;
    }
    // − y +: de uno en uno; si se dejan pulsados, de 5 en 5 (como la velocidad del metrónomo)
    function mover(boton, n) {
      const t = tramos[sel], campo = boton.parentNode.querySelector('input'), d = +boton.dataset.paso;
      if (campo.classList.contains('f-bpm')) { t.bpm = limite(t.bpm + d * n); if (t.bpmFinal === t.bpm) t.bpmFinal = null; }
      else if (campo.classList.contains('f-bpmfin')) { const v = limite((t.bpmFinal || t.bpm) + d * n); t.bpmFinal = v === t.bpm ? null : v; }
      else if (t.unidad === 'min') t.duracion = d < 0 ? (t.duracion > 1 ? Math.max(1, Math.ceil(t.duracion) - 1) : t.duracion > 0.5 ? 0.5 : 0.25) : (t.duracion < 0.5 ? 0.5 : Math.floor(t.duracion) + 1);
      else if (t.unidad === 'seg') t.duracion = Math.max(5, (d < 0 ? Math.ceil(t.duracion / 5) - 1 : Math.floor(t.duracion / 5) + 1) * 5);
      else t.duracion = Math.max(1, t.duracion + d);
      valores(); tras();
    }
    let espera = 0, largo = false;
    const soltar = () => { clearTimeout(espera); clearInterval(espera); };
    ficha.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-paso]'); if (!b || e.button) return;
      soltar(); largo = false;
      espera = setTimeout(() => { largo = true; mover(b, 5); espera = setInterval(() => mover(b, 5), 220); }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerout'].forEach(n => ficha.addEventListener(n, soltar));
    ficha.addEventListener('contextmenu', e => { if (e.target.closest('[data-paso]')) e.preventDefault(); });
    ficha.addEventListener('click', e => {
      const p = e.target.closest('[data-paso]');
      if (p) { if (largo) largo = false; else mover(p, 1); return; }
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, k = sel;
      if (a === 'quitar' && tramos.length > 1) { tramos.splice(k, 1); sel = Math.min(k, tramos.length - 1); }
      if (a === 'dup') { tramos.splice(k + 1, 0, Object.assign({}, tramos[k])); sel = k + 1; }
      if (a === 'arriba' && k > 0) { [tramos[k - 1], tramos[k]] = [tramos[k], tramos[k - 1]]; sel = k - 1; }
      if (a === 'abajo' && k < tramos.length - 1) { [tramos[k + 1], tramos[k]] = [tramos[k], tramos[k + 1]]; sel = k + 1; }
      pintarLista(); seq.setTramos(tramos);
    });
    bloques.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) elegirTramo(+b.dataset.k); });
    $('.st-nav').addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) elegirTramo(sel + +b.dataset.ir); });
    $('.sec-anadir').onclick = () => {
      const ult = tramos[tramos.length - 1] || {};
      tramos.push(S.tramo({ palo: ult.palo || Object.keys(cfg.palos)[0], marcaje: ult.marcaje, bpm: ult.bpmFinal || ult.bpm || 90 }));
      sel = tramos.length - 1;
      pintarLista(); seq.setTramos(tramos);
    };

    /* ---- Portada: plantillas por uso y las guardadas, cada una con su dibujo ---- */
    const U = Object.assign({ estudio: 'Para estudiar', cante: 'Acompañar al cante', baile: 'Acompañar al baile' }, (window.MusicaApp || {}).usos);
    const CORTO = { 'Para estudiar': 'Estudiar', 'Acompañar al cante': 'Cante', 'Acompañar al baile': 'Baile', 'Acompañar un tema': 'Acompañar', 'Para bailar': 'Bailar' };
    const USOS = [['estudio', U.estudio], ['cante', U.cante], ['baile', U.baile], ['mias', 'Mis secuencias']];
    let uso = 'estudio', paloVisto = paloActual();
    const tarjeta = (id, nombre, ts, propio) => `<button type="button" class="st-tar" data-id="${esc(id)}">${mini(ts)}<b${propio ? ' translate="no"' : ''}>${esc(nombre)}</b><small translate="no">${enCorto(totalDe(ts))}</small></button>`;
    const rejilla = l => `<div class="st-rejilla">${l.join('')}</div>`;
    // La duración ya va debajo: sobra el «(10 min)» del nombre
    const nombrePlantilla = x => tr(x.nombre).replace(/\s*[(（][^()（）]*[)）]/, '').replace(/\s*(के बा|1)?\s*[।.]\s*$/, '');
    const dePalo = u => plantillas.filter(x => x.palo === $('.sec-filtro').value && x.tipo === u);
    function pintarPortada() {
      if (uso !== 'mias' && !dePalo(uso).length) uso = 'estudio';
      $('.st-usos').innerHTML = USOS.map(([u, n]) => `<button type="button" data-u="${u}" aria-pressed="${u === uso}" title="${esc(n)}"${u !== 'mias' && !dePalo(u).length ? ' disabled' : ''}>${u === 'mias' ? 'Mías' : esc(CORTO[n] || n)}</button>`).join('');
      const mias = uso === 'mias';
      $('.st-palo').hidden = mias;
      $('.st-elegir .sec-donde').hidden = !mias;
      $('.st-lista').innerHTML = mias ? htmlMias() : rejilla(dePalo(uso).map(x => tarjeta(x.id, nombrePlantilla(x), x.tramos)));
      const s = $('.st-seguir');
      s.hidden = !tramos.length;
      s.innerHTML = tramos.length ? `${mini(tramos)}<b translate="no">${esc(titulo)}</b><small translate="no">${enCorto(totalDe(tramos))}</small><span aria-hidden="true">›</span>` : '';
    }
    $('.st-usos').onclick = e => { const b = e.target.closest('[data-u]'); if (b) { uso = b.dataset.u; pintarPortada(); } };
    $('.sec-filtro').onchange = pintarPortada;
    $('.st-seguir').onclick = () => mostrarEditor(true);
    // El palo de las plantillas sigue al que se elige en el metrónomo
    document.addEventListener('click', () => setTimeout(() => {
      const p = paloActual(); if (p === paloVisto) return;
      paloVisto = p;
      if (seq.estado().activo || !cfg.palos[p]) return;
      $('.sec-filtro').value = p; pintarPortada();
    }, 0));
    function abrir(ts, nombre, desc) {
      tramos = ts; titulo = nombre; sel = 0;
      $('.sec-desc').textContent = desc || ''; $('.sec-desc').hidden = !desc;
      cerrarSecuencia(); seq.setTramos(tramos); pintarMias(); mostrarEditor(true);
    }
    $('.st-lista').onclick = e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const v = b.dataset.id;
      if (uso === 'mias') return abrirGuardada(v);
      const pl = plantillas.find(x => x.id === v); if (!pl) return;
      abierta = null;
      abrir(pl.tramos.map(t => S.tramo(Object.assign({}, t))), nombrePlantilla(pl), pl.descripcion);
    };

    // Guardadas: las del autor en Supabase (las ve todo el mundo) y las de cada uno en su navegador.
    const nube = global.SecuenciasNube && global.SecuenciasNube.disponible ? global.SecuenciasNube : null;
    let deLaWeb = [], yo = null, abierta = null;   // abierta = {origen: 'web'|'local', nombre, id?, fila?}
    const esMia = x => !!yo && x.autor === yo.id;
    const puedoBorrar = a => !!a && (a.origen === 'local' || (!!yo && (yo.admin || (a.fila && esMia(a.fila)))));

    async function refrescarNube() {
      if (!nube) return;
      try { yo = await nube.yo(); } catch (e) { yo = null; }
      try { deLaWeb = await nube.listar(); } catch (e) { deLaWeb = []; }
      if (abierta && abierta.origen === 'web') {
        abierta.fila = deLaWeb.find(x => x.id === abierta.id) || deLaWeb.find(x => esMia(x) && x.nombre === abierta.nombre) || null;
        if (abierta.fila) abierta.id = abierta.fila.id; else abierta = null;
      }
      pintarMias();
    }
    function htmlMias() {
      const locales = S.guardadas();
      const grupo = (t, l) => l.length ? `<h3>${t}</h3>${rejilla(l)}` : '';
      const carta = (id, n, ts) => tarjeta(id, n, ts.map(x => S.tramo(S.aTempoEstandar(x))), true);
      const web = l => l.map(x => carta('web:' + x.id, x.nombre + (x.deOtra ? ` — ${(x.autor_nombre || '').split(' ')[0]}` : ''), x.tramos || []));
      const mias = deLaWeb.filter(esMia), resto = deLaWeb.filter(x => !esMia(x));
      return (grupo('Tuyas en la web', web(mias)) +
        grupo('En este navegador', Object.keys(locales).map(n => carta('local:' + n, n, locales[n]))) +
        grupo('De la web', web(resto.filter(x => nube.esOficial(x)))) +
        grupo('De otras personas', web(resto.filter(x => !nube.esOficial(x)).map(x => Object.assign({ deOtra: true }, x))))) || '<p class="sec-vacia">(ninguna)</p>';
    }
    function pintarMias() {
      pintarPortada();
      $('.sec-borrar').disabled = !puedoBorrar(abierta);
      raiz.querySelectorAll('.sec-donde').forEach(d => { d.textContent = yo ? 'Guardas en la web: las verá todo el mundo.' : 'Guardas en este navegador. Entra con Google (arriba a la derecha) para guardarlas en la web.'; });
    }
    function abrirGuardada(v) {
      const origen = v.slice(0, v.indexOf(':')), clave = v.slice(v.indexOf(':') + 1);
      let t, fila = null;
      if (origen === 'web') { fila = deLaWeb.find(x => String(x.id) === clave); t = fila && fila.tramos; }
      else t = S.guardadas()[clave];
      if (!t) return;
      abierta = fila ? { origen, nombre: fila.nombre, id: fila.id, fila } : { origen, nombre: clave };
      abrir(t.map(x => S.tramo(S.aTempoEstandar(x))), abierta.nombre);
    }
    $('.sec-guardar').onclick = async () => {
      // La de otra persona no se pisa: se guarda una copia tuya
      const ajena = abierta && abierta.origen === 'web' && abierta.fila && !esMia(abierta.fila);
      const n = prompt('Nombre para esta secuencia:', abierta ? abierta.nombre + (ajena ? ' (copia)' : '') : ''); if (!n) return;
      const limpios = tramos.map(t => ({ nombre: t.nombre || '', palo: t.palo, marcaje: t.marcaje, bpm: t.bpm,
        bpmFinal: t.bpmFinal || null, duracion: t.duracion, unidad: t.unidad, tempo: S.TEMPO }));
      if (yo) {
        try { await nube.guardar(n, limpios); abierta = { origen: 'web', nombre: n }; titulo = n; pintarGraf(); await refrescarNube(); }
        catch (e) { const m = e.message || String(e); alert(/^Límite/.test(m) ? m : 'No se pudo guardar en la web: ' + m); }
      } else {
        S.guardar(n, limpios); abierta = { origen: 'local', nombre: n }; titulo = n; pintarGraf(); pintarMias();
      }
    };
    $('.sec-borrar').onclick = async () => {
      if (!puedoBorrar(abierta) || !confirm(`¿Borrar la secuencia "${abierta.nombre}"?`)) return;
      if (abierta.origen === 'web') {
        try { await nube.borrar(abierta.fila); } catch (e) { alert('No se pudo borrar: ' + (e.message || e)); return; }
        abierta = null; await refrescarNube();
      } else { S.borrar(abierta.nombre); abierta = null; pintarMias(); }
      cerrarSecuencia();
      tramos = []; seq.setTramos(tramos); uso = 'mias'; mostrarEditor(false);
    };
    // Cancelar: se cierra sin guardar y no queda nada abierto (lo que ya estuviera guardado no se toca)
    $('.st-cancelar').onclick = () => {
      cerrarSecuencia();
      tramos = []; abierta = null; seq.setTramos(tramos); pintarMias(); mostrarEditor(false);
      if (/^#sec=/.test(location.hash)) history.replaceState(null, '', '#panelSecuencia');   // que no vuelva al recargar
    };
    if (nube) nube.alCambiarSesion(refrescarNube);
    $('.sec-compartir').onclick = async () => {
      const url = location.href.split('#')[0] + S.aEnlace(tramos);
      history.replaceState(null, '', S.aEnlace(tramos));
      try { await navigator.clipboard.writeText(url); $('.sec-compartir').textContent = '¡Copiado!'; }
      catch (e) { $('.sec-compartir').textContent = 'Enlace en la barra'; }
      setTimeout(() => { $('.sec-compartir').textContent = 'Copiar enlace'; }, 2000);
    };

    $('.st-volver').onclick = () => mostrarEditor(false);
    $('.st-mas-b').onclick = () => { const m = $('.st-mas'); m.hidden = !m.hidden; $('.st-mas-b').setAttribute('aria-expanded', !m.hidden); };
    $('.sec-repetir').onchange = e => { seq.repetir = e.target.checked; };
    // Empezar / pausar / seguir (botón de abajo y el del visor hacen lo mismo)
    function alternarSecuencia() {
      const e = seq.estado();
      if (e.activo) seq.pausar();
      else if (e.pausada) seq.reanudar();
      else { seq.iniciar(tramos); if (window.MandosMenu) MandosMenu.abrir(panel); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      pintarModo();
    }
    function cerrarSecuencia() { seq.detener(); pintarModo(); }
    $('.sec-play').onclick = alternarSecuencia;
    $('.sec-p-parar').onclick = alternarSecuencia;
    $('.sec-p-reiniciar').onclick = () => { seq.detener(); seq.iniciar(tramos); pintarModo(); };
    $('.sec-p-cerrar').onclick = cerrarSecuencia;
    $('.sec-p-ant').onclick = () => seq.saltar(-1);
    $('.sec-p-sig').onclick = () => seq.saltar(1);
    // Con la secuencia en pausa, el botón grande y la barra espaciadora la siguen donde iba
    const seguirSiPausada = e => {
      if (!seq.estado().pausada || (motor.estado && motor.estado().sonando)) return;
      if (e.type === 'keydown' && (e.code !== 'Space' || e.target.closest('input, select, textarea'))) return;
      e.preventDefault(); e.stopImmediatePropagation(); alternarSecuencia();
    };
    const play = document.getElementById('play');
    if (play) play.addEventListener('click', seguirSiPausada, true);
    document.addEventListener('keydown', seguirSiPausada, true);
    function marcarActivo(i) {
      [bloques, bloquesVisor].forEach(d => {
        d.classList.toggle('en-marcha', i >= 0);      // entonces el color vivo es el del que suena
        d.querySelectorAll('.st-b').forEach((b, k) => b.classList.toggle('activo', k === i));
      });
      estadoEl.classList.remove('st-c0', 'st-c1', 'st-c2', 'st-c3');
      if (i >= 0) estadoEl.classList.add('st-c' + i % 4);
    }
    function pintarPlay() {
      const e = seq.estado(), [a, b] = $('.sec-play').children;
      a.textContent = e.activo ? '⏸ Pausar secuencia' : e.pausada ? '▶ Seguir secuencia' : '▶ ' + tr('Empezar');
      b.textContent = e.activo || e.pausada ? '' : '· ' + enCorto(totalDe(tramos));
    }
    // Sonando, en pausa, terminada o cerrada: la secuencia sigue en el visor hasta que se cierra
    function pintarModo() {
      const e = seq.estado(), visible = e.activo || e.pausada || e.terminada;
      pintarPlay();
      $('.sec-p-ant').disabled = $('.sec-p-sig').disabled = !e.activo;
      $('.sec-p-parar').textContent = e.activo ? '⏸ Pausa' : e.pausada ? '▶ Seguir' : '▶ Otra vez';
      $('.sec-p-parar').title = e.activo ? 'Pausar la secuencia' : e.pausada ? 'Seguir donde iba' : 'Volver a empezar';
      $('.sec-etiqueta').textContent = e.activo ? 'Secuencia' : e.pausada ? 'En pausa' : 'Terminada';
      estadoEl.classList.toggle('pausada', !e.activo);
      $('.sec-estado').hidden = !visible;
      if (visible) pintarEstado(e); else marcarActivo(-1);
      pintarAguja(e);
    }
    function nombreTramo(t, i) {
      const marc = (cfg.marcajes[t.palo] || {})[t.marcaje] || t.marcaje;
      return `${t.nombre ? esc(t.nombre) + ' · ' : ''}${esc(cfg.palos[t.palo] || t.palo)}, ${esc(marc)}`;
    }
    function pintarEstado(e) {
      if (!e.tramo) return;
      pintarAguja(e);
      // Si el tramo tiene nombre (sección del baile: Llamada, Escobilla…), sale grande
      const marc = (cfg.marcajes[e.tramo.palo] || {})[e.tramo.marcaje] || e.tramo.marcaje;
      $('.sec-ahora').innerHTML = (e.tramo.nombre ? `<span class="sec-seccion">${esc(e.tramo.nombre)}</span>` : '') +
        `<span class="sec-detalle"><b>Tramo ${e.indice + 1}/${tramos.length}</b> · ${esc(cfg.palos[e.tramo.palo] || e.tramo.palo)}, ${esc(marc)} · <b>${e.bpmActual} bpm</b></span>`;
      $('.sec-cambio').textContent = S.formatoTiempo(e.quedaTramo);
      $('.sec-total-t').textContent = `${S.formatoTiempo(e.transcurrido)} / ${S.formatoTiempo(e.total)}`;
      $('.sec-queda').textContent = S.formatoTiempo(e.total - e.transcurrido);
      const durT = S.segundosDe(e.tramo, cfg.tiemposPorCompas(e.tramo.palo)) || 1;
      $('.sec-prog-tramo div').style.width = Math.min(100, 100 * (1 - e.quedaTramo / durT)).toFixed(1) + '%';
      $('.sec-luego').innerHTML = e.siguiente ? `Después: ${nombreTramo(e.siguiente)} a ${e.siguiente.bpm} bpm` : 'Último tramo';
    }

    // Mostrar u ocultar la lista de tramos y lo que depende de ella.
    function mostrarEditor(si) {
      const antes = !$('.sec-editor').hidden;
      $('.sec-editor').hidden = !si;
      $('.st-elegir').hidden = si;
      raiz.querySelector('h2').hidden = si;
      $('.st-mas').hidden = true; $('.st-mas-b').setAttribute('aria-expanded', 'false');
      if (si) pintarLista(); else pintarPortada();
      if (antes === si) return;
      // Pantalla nueva: se empieza por arriba
      if (conDock()) { if (raiz.offsetParent && document.body.dataset.pantalla === 'panelSecuencia') scrollTo({ top: 0, behavior: 'instant' }); }
      else if (raiz.getBoundingClientRect().top < 0) raiz.scrollIntoView({ block: 'start' });
    }
    $('.sec-nueva').onclick = () => {
      const p = $('.sec-filtro').value || paloActual();
      const marc = Object.keys(cfg.marcajes[p] || {})[0];
      const inf = (global.FlamencoMarcajes && global.FlamencoMarcajes.info && global.FlamencoMarcajes.info[p]) || {};
      abierta = null;
      abrir([S.tramo({ palo: p, marcaje: marc, bpm: (inf.bpm && inf.bpm.defecto) || 90 })], sinMas('+ Nueva secuencia'));
    };

    pintarMias(); refrescarNube(); seq.setTramos(tramos);
    mostrarEditor(tramos.length > 0);
    if (tramos.length && global.MandosMenu) global.MandosMenu.abrir(raiz);   // enlace compartido: se abre en su pantalla
    return seq;
  }

  global.SecuenciaUI = { montar };
})(window);
/* Enganche con el motor del repo (window.FlamencoMotor / window.FlamencoMarcajes). */
(function () {
  'use strict';
  // Tiempos por compás según palo (tangos = 4). Se usa solo para calcular duraciones aproximadas.
  const TIEMPOS = { tangos: 4, tientos: 4, rumba: 4, farruca: 4, garrotin: 4, tanguillos: 6,
    sevillanas: 3, fandangos: 3, verdiales: 3, bulerias: 12, alegrias: 12, solea: 12,
    'solea-por-bulerias': 12, guajiras: 12, peteneras: 12, siguiriyas: 12 };

  function nombreDe(v, k) { return typeof v === 'string' ? v : (v && (v.nombre || v.titulo || v.label)) || k; }

  // Acepta FlamencoMarcajes[palo] como objeto {id: nombre|{nombre}} o como array [{id, nombre}].
  function leerMarcajes() {
    const M = window.FlamencoMarcajes || { [((window.MusicaApp || {}).inicio || {}).palo || 'tangos']: { basico: 'Básico' } };
    const palos = {}, marcajes = {};
    for (const palo of Object.keys(M)) {
      const fuente = M[palo] && (M[palo].marcajes || M[palo]);
      const inf = (M.info && M.info[palo]) || {};
      if (inf.estado && inf.estado !== 'listo') continue;
      palos[palo] = inf.nombre || (M[palo] && M[palo].nombre) || palo.charAt(0).toUpperCase() + palo.slice(1);
      marcajes[palo] = {};
      if (Array.isArray(fuente)) fuente.map((m, k) => [m, k]).sort((a, b) => (a[0].nivel || 9) - (b[0].nivel || 9)).forEach(([m, k]) => { const id = m.id || String(k); marcajes[palo][id] = nombreDe(m, id); });
      else for (const id of Object.keys(fuente || {})) if (id !== 'nombre') marcajes[palo][id] = nombreDe(fuente[id], id);
    }
    return { palos, marcajes };
  }

  // Tiempos de metrónomo por compás (los bpm cuentan tiempos): pulsos del marcaje (pulsosPorCompas)
  // o del palo, entre los pulsos que caben en un tiempo (2 en rumba, 3 en tanguillos y zapateado).
  function pulsos(palo) {
    const F = window.FlamencoMarcajes || {};
    const l = F[palo];
    const m = Array.isArray(l) && l.find(x => x.pulsosPorCompas);
    const u = F.pulsosPorTiempo ? F.pulsosPorTiempo(palo) : 1;
    return ((m && m.pulsosPorCompas) || TIEMPOS[palo] || 4) / u;
  }

  function adaptar(M) {
    return {
      configurar: c => M.configurar(c),
      estado: () => M.estado(),
      start: () => { if (!(M.estado && M.estado().sonando)) M.start(); },
      stop: () => M.stop(),
      onCompas: fn => M.on('compas', fn),
      onStop: fn => M.on('stop', fn),
      avisar: M.avisar ? t => M.avisar(t) : undefined,
    };
  }

  // Los textos nuevos de la secuencia van en secuencia-i18n/, comunes a los cuatro metrónomos
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/secuencia.js')).replace(/[^/]*$/, '');
  function conTextos(fn) {
    if (!window.I18N || I18N.lang === 'es') { fn(); return; }
    const s = document.createElement('script');
    s.charset = 'utf-8'; s.src = BASE + 'secuencia-i18n/' + encodeURIComponent(I18N.lang) + '.js';
    s.onload = s.onerror = fn;
    document.head.appendChild(s);
  }

  document.addEventListener('DOMContentLoaded', () => conTextos(() => {
    const raiz = document.getElementById('secuencia');
    if (!raiz || !window.FlamencoMotor) return;
    const { palos, marcajes } = leerMarcajes();
    const plantillas = window.SecuenciaPlantillas ? SecuenciaPlantillas.generar(window.FlamencoMarcajes) : [];
    const M = window.FlamencoMotor;
    const cfg = {
      palos, marcajes, tiemposPorCompas: pulsos, plantillas,
      paloActual: () => (M.estado && M.estado().palo) || Object.keys(palos)[0],
      recargar() { const r = leerMarcajes(); Object.keys(r.marcajes).forEach(p => { cfg.marcajes[p] = r.marcajes[p]; }); },
    };
    window.FlamencoSecuencia = SecuenciaUI.montar(raiz, adaptar(M), cfg);
  }));
})();
