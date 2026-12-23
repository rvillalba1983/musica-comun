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
    return Object.assign({
      nombre: '',
      palo: INICIO.palo || 'tangos',
      marcaje: INICIO.marcaje || 'tangos-tradicional',
      bpm: 90,
      bpmFinal: null,          // si se pone, la velocidad sube/baja poco a poco durante el tramo
      duracion: 2,
      unidad: 'min',           // 'min' | 'seg' | 'compases'
    }, datos);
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
    const primeraDe = p => plantillas.find(x => x.palo === p && x.tipo === 'estudio') || plantillas[0];
    // Sin tramos a la vista hasta que se crea una nueva o se abre una plantilla o una guardada
    // (o se entra con un enlace compartido #sec=).
    let tramos = S.deEnlace(location.hash) || [];
    const opcionesDe = (obj, sel) => Object.entries(obj).map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');

    raiz.classList.add('sec');
    raiz.innerHTML = `
      <h2>Secuencia por minutos</h2>
      <p class="sec-ayuda">Encadena tramos: cada uno con su ${PAL.palo}, marcaje y velocidad, y cuánto dura. El cambio entra al empezar el compás siguiente.</p>
      <div class="sec-barra">
        <label>${PAL.Palo} <select class="sec-filtro">${opcionesDe(cfg.palos, paloActual())}</select></label>
        <label>Plantilla <select class="sec-plantilla"></select></label>
        <label>Mis secuencias <select class="sec-mias"></select></label>
        <div class="sec-botones">
        <button type="button" class="sec-nueva">+ Nueva secuencia</button>
        <button type="button" class="sec-guardar">Guardar</button>
        <button type="button" class="sec-borrar" disabled title="Borrar la secuencia abierta">Borrar</button>
        <button type="button" class="sec-compartir">Copiar enlace</button>
        </div>
      </div>
      <p class="sec-desc" hidden></p>
      <div class="sec-donde"></div>
      <p class="sec-vacia">Elige una plantilla, abre una de tus secuencias o pulsa «+ Nueva secuencia» para crear una.</p>
      <div class="sec-editor" hidden>
      <ol class="sec-lista"></ol>
      <button type="button" class="sec-anadir">+ Añadir tramo</button>
      <div class="sec-total"></div>
      <div class="sec-controles">
        <button type="button" class="sec-play">▶ Empezar secuencia</button>
        <button type="button" class="sec-ant" disabled>⏮</button>
        <button type="button" class="sec-sig" disabled>⏭</button>
        <label><input type="checkbox" class="sec-repetir"> Repetir al acabar</label>
      </div>
      <div class="sec-estado" hidden>
        <div class="sec-cab"><span class="sec-etiqueta">Secuencia</span><span class="sec-ahora"></span>
          <span class="sec-mini"><button type="button" class="sec-p-ant" title="Tramo anterior">⏮</button><button type="button" class="sec-p-parar" title="Pausar la secuencia">⏸ Pausa</button><button type="button" class="sec-p-sig" title="Tramo siguiente">⏭</button><button type="button" class="sec-p-reiniciar" title="Empezar la secuencia desde el principio">↺</button><button type="button" class="sec-p-cerrar" title="Cerrar la secuencia">✕</button></span></div>
        <div class="sec-cifras">
          <div><small>Cambio en</small><b class="sec-cambio">0:00</b></div>
          <div><small>Total</small><b class="sec-total-t">0:00 / 0:00</b></div>
          <div><small>Queda</small><b class="sec-queda">0:00</b></div>
        </div>
        <div class="sec-prog sec-prog-tramo" title="Tramo actual"><div></div></div>
        <div class="sec-prog sec-prog-total" title="Secuencia completa"><div></div><span class="sec-marcas"></span></div>
        <div class="sec-luego"></div>
      </div>
      </div>`;
    // El estado de la secuencia se muestra en el panel del compás de arriba, no aquí abajo.
    const estadoEl = raiz.querySelector('.sec-estado');
    const panel = document.getElementById('compas'), rejillaEl = document.getElementById('rejilla');
    if (panel && rejillaEl) { estadoEl.classList.add('en-panel'); rejillaEl.after(estadoEl); }
    const $ = c => raiz.querySelector(c) || (estadoEl.matches(c) ? estadoEl : estadoEl.querySelector(c));
    const lista = $('.sec-lista');

    const seq = S.crearSecuenciador(motor, {
      tiemposPorCompas: cfg.tiemposPorCompas,
      onCambio: (i) => marcarActivo(i),
      onProgreso: pintarEstado,
      onFin: () => pintarModo(),
      onPausa: () => pintarModo(),
    });

    // Marcajes propios nuevos o borrados: recargar listas y repintar
    window.addEventListener('flamenco:marcajes', () => { if (cfg.recargar) { cfg.recargar(); pintarLista(); } });

    function pintarLista() {
      lista.innerHTML = tramos.map((t, k) => {
        const marc = (cfg.marcajes[t.palo] || {});
        return `<li data-k="${k}">
          <div class="f-cab"><span class="f-num" aria-hidden="true">${k + 1}</span>
          <input class="f-nombre" placeholder="Nombre (opcional)" aria-label="Nombre del tramo ${k + 1}" value="${esc(t.nombre || '')}">
          <span class="f-botones"><button type="button" data-a="arriba" title="Subir" aria-label="Subir">↑</button><button type="button" data-a="abajo" title="Bajar" aria-label="Bajar">↓</button><button type="button" data-a="dup" title="Duplicar" aria-label="Duplicar">⧉</button><button type="button" data-a="quitar" title="Quitar" aria-label="Quitar">✕</button></span></div>
          <label class="f-campo f-c-palo"><span>${PAL.Palo}</span><select class="f-palo">${opcionesDe(cfg.palos, t.palo)}</select></label>
          <label class="f-campo f-c-marcaje"><span>Marcaje</span><select class="f-marcaje">${opcionesDe(marc, t.marcaje)}</select></label>
          <div class="f-campo f-c-tempo"><span>Bpm (inicio → final)</span><div class="f-fila"><input class="f-bpm" type="number" inputmode="numeric" min="30" max="400" value="${t.bpm}" aria-label="Bpm al empezar"><span class="f-flecha" aria-hidden="true">→</span><input class="f-bpmfin" type="number" inputmode="numeric" min="30" max="400" placeholder="igual" value="${t.bpmFinal || ''}" aria-label="Bpm al final (vacío = igual)" title="Velocidad al final del tramo (vacío = sin cambio)"></div></div>
          <div class="f-campo f-c-dur"><span>Duración</span><div class="f-fila"><input class="f-dur" type="number" inputmode="decimal" min="0.25" step="0.25" value="${t.duracion}" aria-label="Duración"><select class="f-unidad" aria-label="Unidad">${opcionesDe({ min: 'min', seg: 'seg', compases: 'compases' }, t.unidad)}</select></div></div>
        </li>`;
      }).join('');
      pintarTotal();
    }

    function pintarTotal() {
      const total = tramos.reduce((s, t) => s + S.segundosDe(t, cfg.tiemposPorCompas(t.palo)), 0);
      $('.sec-total').textContent = `${tramos.length} ${tramos.length === 1 ? 'tramo' : 'tramos'} · duración total ≈ ${S.formatoTiempo(total)}`;
    }

    function leerFila(li) {
      const k = +li.dataset.k, t = tramos[k];
      const v = c => li.querySelector(c).value;
      const paloAntes = t.palo;
      Object.assign(t, {
        nombre: v('.f-nombre'), palo: v('.f-palo'), marcaje: v('.f-marcaje'),
        bpm: Math.min(400, +v(".f-bpm") || 90), bpmFinal: Math.min(400, +v(".f-bpmfin")) || null,
        duracion: +v('.f-dur') || 1, unidad: v('.f-unidad'),
      });
      if (t.palo !== paloAntes) { t.marcaje = Object.keys(cfg.marcajes[t.palo] || {})[0]; pintarLista(); }
      else pintarTotal();
      seq.setTramos(tramos);
    }

    lista.addEventListener('change', e => { const li = e.target.closest('li'); if (li) leerFila(li); });
    lista.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      const k = +e.target.closest('li').dataset.k;
      if (a === 'quitar' && tramos.length > 1) tramos.splice(k, 1);
      if (a === 'dup') tramos.splice(k + 1, 0, Object.assign({}, tramos[k]));
      if (a === 'arriba' && k > 0) [tramos[k - 1], tramos[k]] = [tramos[k], tramos[k - 1]];
      if (a === 'abajo' && k < tramos.length - 1) [tramos[k + 1], tramos[k]] = [tramos[k], tramos[k + 1]];
      pintarLista(); seq.setTramos(tramos);
    });
    $('.sec-anadir').onclick = () => {
      const ult = tramos[tramos.length - 1] || {};
      tramos.push(S.tramo({ palo: ult.palo || Object.keys(cfg.palos)[0], marcaje: ult.marcaje, bpm: ult.bpmFinal || ult.bpm || 90 }));
      pintarLista(); seq.setTramos(tramos);
    };
    // Plantillas filtradas por palo y agrupadas por uso.
    const U = Object.assign({ estudio: 'Para estudiar', cante: 'Acompañar al cante', baile: 'Acompañar al baile' }, (window.MusicaApp || {}).usos);
    const TIPOS = [['estudio', U.estudio], ['cante', U.cante], ['baile', U.baile]];
    let filtroTocado = false;
    function pintarPlantillas() {
      const p = $('.sec-filtro').value, delPalo = plantillas.filter(x => x.palo === p);
      $('.sec-plantilla').innerHTML = `<option value="">${delPalo.length ? `— ${delPalo.length} plantillas —` : '(ninguna)'}</option>` +
        TIPOS.map(([t, n]) => {
          const ps = delPalo.filter(x => x.tipo === t);
          return ps.length ? `<optgroup label="${n}">${ps.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</optgroup>` : '';
        }).join('');
    }
    $('.sec-filtro').onchange = () => { filtroTocado = true; pintarPlantillas(); };
    // Si no lo has cambiado a mano, el filtro sigue al palo que tienes elegido arriba.
    $('.sec-plantilla').onfocus = $('.sec-plantilla').onmousedown = () => {
      if (!filtroTocado && $('.sec-filtro').value !== paloActual() && cfg.palos[paloActual()]) { $('.sec-filtro').value = paloActual(); pintarPlantillas(); }
    };
    $('.sec-plantilla').onchange = e => {
      const pl = plantillas.find(x => x.id === e.target.value); if (!pl) return;
      tramos = pl.tramos.map(t => S.tramo(Object.assign({}, t))); abierta = null;
      $('.sec-desc').textContent = pl.descripcion; $('.sec-desc').hidden = false;
      e.target.value = ''; cerrarSecuencia(); pintarLista(); seq.setTramos(tramos); pintarMias(); mostrarEditor(true);
    };
    pintarPlantillas();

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
    function pintarMias() {
      const locales = Object.keys(S.guardadas());
      const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
      const grupo = (titulo, l) => l.length ? `<optgroup label="${esc(titulo)}">${l.join('')}</optgroup>` : '';
      const mias = deLaWeb.filter(esMia), oficiales = deLaWeb.filter(x => !esMia(x) && nube.esOficial(x)),
        otras = deLaWeb.filter(x => !esMia(x) && !nube.esOficial(x));
      let html = `<option value="">${deLaWeb.length + locales.length ? '— abrir —' : '(ninguna)'}</option>`;
      html += grupo('Tuyas en la web', mias.map(x => opt('web:' + x.id, x.nombre)));
      html += grupo('De la web', oficiales.map(x => opt('web:' + x.id, x.nombre)));
      html += grupo('De otras personas', otras.map(x => opt('web:' + x.id, `${x.nombre} — de ${(x.autor_nombre || 'alguien').split(' ')[0]}`)));
      html += grupo('En este navegador', locales.map(n => opt('local:' + n, n)));
      $('.sec-mias').innerHTML = html;
      $('.sec-borrar').disabled = !puedoBorrar(abierta);
      $('.sec-donde').textContent = yo ? 'Guardas en la web: las verá todo el mundo.' : 'Guardas en este navegador. Entra con Google (arriba a la derecha) para guardarlas en la web.';
    }
    $('.sec-mias').onchange = e => {
      const v = e.target.value; if (!v) return;
      const origen = v.slice(0, v.indexOf(':')), clave = v.slice(v.indexOf(':') + 1);
      let t, fila = null;
      if (origen === 'web') { fila = deLaWeb.find(x => x.id === clave); t = fila && fila.tramos; }
      else t = S.guardadas()[clave];
      if (!t) return;
      tramos = t.map(x => S.tramo(S.aTempoEstandar(x)));
      abierta = fila ? { origen, nombre: fila.nombre, id: fila.id, fila } : { origen, nombre: clave };
      e.target.value = ''; cerrarSecuencia(); pintarLista(); seq.setTramos(tramos); pintarMias(); mostrarEditor(true);
    };
    $('.sec-guardar').onclick = async () => {
      // La de otra persona no se pisa: se guarda una copia tuya
      const ajena = abierta && abierta.origen === 'web' && abierta.fila && !esMia(abierta.fila);
      const n = prompt('Nombre para esta secuencia:', abierta ? abierta.nombre + (ajena ? ' (copia)' : '') : ''); if (!n) return;
      const limpios = tramos.map(t => ({ nombre: t.nombre || '', palo: t.palo, marcaje: t.marcaje, bpm: t.bpm,
        bpmFinal: t.bpmFinal || null, duracion: t.duracion, unidad: t.unidad, tempo: S.TEMPO }));
      if (yo) {
        try { await nube.guardar(n, limpios); abierta = { origen: 'web', nombre: n }; await refrescarNube(); }
        catch (e) { const m = e.message || String(e); alert(/^Límite/.test(m) ? m : 'No se pudo guardar en la web: ' + m); }
      } else {
        S.guardar(n, limpios); abierta = { origen: 'local', nombre: n }; pintarMias();
      }
    };
    $('.sec-borrar').onclick = async () => {
      if (!puedoBorrar(abierta) || !confirm(`¿Borrar la secuencia "${abierta.nombre}"?`)) return;
      if (abierta.origen === 'web') {
        try { await nube.borrar(abierta.fila); } catch (e) { alert('No se pudo borrar: ' + (e.message || e)); return; }
        abierta = null; await refrescarNube();
      } else { S.borrar(abierta.nombre); abierta = null; pintarMias(); }
      cerrarSecuencia();
      tramos = []; seq.setTramos(tramos); mostrarEditor(false);
    };
    if (nube) nube.alCambiarSesion(refrescarNube);
    $('.sec-compartir').onclick = async () => {
      const url = location.href.split('#')[0] + S.aEnlace(tramos);
      history.replaceState(null, '', S.aEnlace(tramos));
      try { await navigator.clipboard.writeText(url); $('.sec-compartir').textContent = '¡Copiado!'; }
      catch (e) { $('.sec-compartir').textContent = 'Enlace en la barra'; }
      setTimeout(() => { $('.sec-compartir').textContent = 'Copiar enlace'; }, 2000);
    };

    $('.sec-repetir').onchange = e => { seq.repetir = e.target.checked; };
    // Empezar / pausar / seguir (botón de abajo y el del visor hacen lo mismo)
    function alternarSecuencia() {
      const e = seq.estado();
      if (e.activo) seq.pausar();
      else if (e.pausada) seq.reanudar();
      else { seq.iniciar(tramos); pintarMarcas(); if (window.MandosMenu) MandosMenu.abrir(panel); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      pintarModo();
    }
    function cerrarSecuencia() { seq.detener(); pintarModo(); }
    $('.sec-play').onclick = alternarSecuencia;
    $('.sec-p-parar').onclick = alternarSecuencia;
    $('.sec-p-reiniciar').onclick = () => { seq.detener(); seq.iniciar(tramos); pintarMarcas(); pintarModo(); };
    $('.sec-p-cerrar').onclick = cerrarSecuencia;
    $('.sec-ant').onclick = $('.sec-p-ant').onclick = () => seq.saltar(-1);
    $('.sec-sig').onclick = $('.sec-p-sig').onclick = () => seq.saltar(1);
    // Con la secuencia en pausa, el botón grande y la barra espaciadora la siguen donde iba
    const seguirSiPausada = e => {
      if (!seq.estado().pausada || (motor.estado && motor.estado().sonando)) return;
      if (e.type === 'keydown' && (e.code !== 'Space' || e.target.closest('input, select, textarea'))) return;
      e.preventDefault(); e.stopImmediatePropagation(); alternarSecuencia();
    };
    const play = document.getElementById('play');
    if (play) play.addEventListener('click', seguirSiPausada, true);
    document.addEventListener('keydown', seguirSiPausada, true);
    // Rayitas en la barra total donde empieza cada tramo
    function pintarMarcas() {
      const dur = tramos.map(t => S.segundosDe(t, cfg.tiemposPorCompas(t.palo)));
      const total = dur.reduce((a, b) => a + b, 0) || 1;
      let acc = 0;
      $('.sec-marcas').innerHTML = dur.slice(0, -1).map(d => { acc += d; return `<i style="left:${(100 * acc / total).toFixed(2)}%"></i>`; }).join('');
    }

    function marcarActivo(i) {
      lista.querySelectorAll('li').forEach((li, k) => li.classList.toggle('activo', k === i));
    }
    // Sonando, en pausa, terminada o cerrada: la secuencia sigue en el visor hasta que se cierra
    function pintarModo() {
      const e = seq.estado(), visible = e.activo || e.pausada || e.terminada;
      $('.sec-play').textContent = e.activo ? '⏸ Pausar secuencia' : e.pausada ? '▶ Seguir secuencia' : '▶ Empezar secuencia';
      $('.sec-ant').disabled = $('.sec-sig').disabled = $('.sec-p-ant').disabled = $('.sec-p-sig').disabled = !e.activo;
      $('.sec-p-parar').textContent = e.activo ? '⏸ Pausa' : e.pausada ? '▶ Seguir' : '▶ Otra vez';
      $('.sec-p-parar').title = e.activo ? 'Pausar la secuencia' : e.pausada ? 'Seguir donde iba' : 'Volver a empezar';
      $('.sec-etiqueta').textContent = e.activo ? 'Secuencia' : e.pausada ? 'En pausa' : 'Terminada';
      estadoEl.classList.toggle('pausada', !e.activo);
      $('.sec-estado').hidden = !visible;
      if (visible) pintarEstado(e); else marcarActivo(-1);
    }
    function nombreTramo(t, i) {
      const marc = (cfg.marcajes[t.palo] || {})[t.marcaje] || t.marcaje;
      return `${t.nombre ? esc(t.nombre) + ' · ' : ''}${esc(cfg.palos[t.palo] || t.palo)}, ${esc(marc)}`;
    }
    function pintarEstado(e) {
      if (!e.tramo) return;
      // Si el tramo tiene nombre (sección del baile: Llamada, Escobilla…), sale grande
      const marc = (cfg.marcajes[e.tramo.palo] || {})[e.tramo.marcaje] || e.tramo.marcaje;
      $('.sec-ahora').innerHTML = (e.tramo.nombre ? `<span class="sec-seccion">${esc(e.tramo.nombre)}</span>` : '') +
        `<span class="sec-detalle"><b>Tramo ${e.indice + 1}/${tramos.length}</b> · ${esc(cfg.palos[e.tramo.palo] || e.tramo.palo)}, ${esc(marc)} · <b>${e.bpmActual} bpm</b></span>`;
      $('.sec-cambio').textContent = S.formatoTiempo(e.quedaTramo);
      $('.sec-total-t').textContent = `${S.formatoTiempo(e.transcurrido)} / ${S.formatoTiempo(e.total)}`;
      $('.sec-queda').textContent = S.formatoTiempo(e.total - e.transcurrido);
      const durT = S.segundosDe(e.tramo, cfg.tiemposPorCompas(e.tramo.palo)) || 1;
      $('.sec-prog-tramo div').style.width = Math.min(100, 100 * (1 - e.quedaTramo / durT)).toFixed(1) + '%';
      $('.sec-prog-total div').style.width = (100 * e.transcurrido / e.total).toFixed(1) + '%';
      $('.sec-luego').innerHTML = e.siguiente ? `Después: ${nombreTramo(e.siguiente)} a ${e.siguiente.bpm} bpm` : 'Último tramo';
    }

    // Mostrar u ocultar la lista de tramos y lo que depende de ella.
    function mostrarEditor(si) {
      $('.sec-editor').hidden = !si;
      $('.sec-vacia').hidden = si;
      $('.sec-guardar').disabled = $('.sec-compartir').disabled = !si;
      if (!si) $('.sec-desc').hidden = true;
    }
    $('.sec-nueva').onclick = () => {
      cerrarSecuencia();
      const p = $('.sec-filtro').value || paloActual();
      const marc = Object.keys(cfg.marcajes[p] || {})[0];
      const inf = (global.FlamencoMarcajes && global.FlamencoMarcajes.info && global.FlamencoMarcajes.info[p]) || {};
      tramos = [S.tramo({ palo: p, marcaje: marc, bpm: (inf.bpm && inf.bpm.defecto) || 90 })];
      abierta = null; $('.sec-desc').hidden = true;
      pintarLista(); seq.setTramos(tramos); pintarMias(); mostrarEditor(true);
      const n = lista.querySelector('.f-nombre'); if (n) n.focus();
    };

    pintarLista(); pintarMias(); refrescarNube(); seq.setTramos(tramos);
    mostrarEditor(tramos.length > 0);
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

  document.addEventListener('DOMContentLoaded', () => {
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
  });
})();
