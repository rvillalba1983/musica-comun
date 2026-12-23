/*
 * cuerdas.js — Utilidad «Tus cuerdas» (nivel 2b; necesita nucleo.js y tono.js): octavación y cambio de cuerdas.
 * La web la pide con 'cuerdas' en MusicaApp.herramientas y se carga antes que montar.js.
 *
 * Octavación: en cada cuerda se compara el armónico del traste 12 con la misma nota pisada en ese traste. Son la
 * misma nota: si la pisada sale alta, la cuerda es corta (el puente se aleja del mástil); si sale baja, al revés.
 * Cambio de cuerdas: fecha del último cambio de cada instrumento y aviso cuando pasan los meses elegidos.
 *
 * El instrumento es el que esté elegido en el afinador (Musica.afinador; se entera por 'afinador:instrumento').
 * Guarda en ajustes 'cuerdas': {<instrumento>: {fecha: 'aaaa-mm-dd', meses, aviso: 'aaaa-mm-dd'}}.
 * Textos en cuerdas-i18n/, que se cargan con la página.
 * Musica.octavacion.oyente(cuerda, cada) -> fn(lectura de Tono, ms): la parte que mide, sin micrófono (para probarla).
 */
(function () {
  'use strict';
  const M = window.Musica, N = M.notas, aj = M.ajustes;
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/cuerdas.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('cuerdas-i18n/' + I18N.lang + '.js', DIR).href + '"><\/script>');
  }
  const BIEN = 3;                 // cents: menos de esto no se oye
  const SIN_TRASTES = ['contrabajo', 'oud', 'shamisen', 'koto', 'guzheng', 'arpa', 'dobro'];
  const deCuerda = i => !!i && (i.id === 'propias' || /^(?:Guitarras|Bajos|Cuerda )/.test(i.familia || ''));
  const conTrastes = i => deCuerda(i) && i.familia !== 'Cuerda frotada' && !SIN_TRASTES.includes(i.id);
  const cents = (a, b) => 1200 * Math.log2(a / b);

  // ---------- medir ----------
  // Dos notas seguidas: primero el armónico y luego la pisada. Cada una empieza con un ataque (el nivel sube de golpe),
  // para no tomar por pisada el armónico que sigue sonando. Vale cuando ENTERAS lecturas seguidas no se mueven.
  const ENTERAS = 14, QUIETA = 5, ATAQUE = 250;
  function oyente(midi, cada) {
    const obj = N.frec(midi + 12);
    let paso = 0, suelo = Infinity, desde = 0, l = [], armonico = 0;
    return function (r, ahora) {
      if (!desde) {
        if (r.nivel > 0.008 && r.nivel > suelo * 2) { desde = ahora; l = []; }
        suelo = Math.min(suelo, Math.max(r.nivel, 0.002));
        return;
      }
      if (r.nivel < 0.004) { desde = 0; suelo = Math.max(r.nivel, 0.002); return; }      // se apagó antes de medir
      if (ahora - desde < ATAQUE || !(r.frec > 0 && r.claridad > 0.9)) return;
      let f = r.frec;
      while (cents(f, obj) < -600) f *= 2;                                              // el micro oyó otra octava
      while (cents(f, obj) > 600) f /= 2;
      if (Math.abs(cents(f, obj)) > 90) { l = []; if (ahora - desde > 1500) { desde = 0; suelo = r.nivel; cada({ lejos: true }); } return; }
      l.push(f); if (l.length > ENTERAS) l.shift();
      const o = l.slice().sort((a, b) => a - b);
      if (l.length < ENTERAS || cents(o[o.length - 2], o[1]) > QUIETA) return;
      const med = (o[ENTERAS / 2 - 1] + o[ENTERAS / 2]) / 2;
      desde = 0; suelo = r.nivel;
      if (paso === 0) { armonico = med; paso = 1; cada({ paso: 1 }); }
      else { paso = 0; cada({ paso: 2, cents: Math.round(cents(med, armonico) * 10) / 10 }); }
    };
  }
  M.octavacion = { oyente, BIEN };

  // ---------- fechas ----------
  const dosC = n => String(n).padStart(2, '0');
  const dia = d => d.getFullYear() + '-' + dosC(d.getMonth() + 1) + '-' + dosC(d.getDate());
  const fecha = s => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const dias = s => Math.max(0, Math.round((fecha(dia(new Date())) - fecha(s)) / 864e5));
  function toca(c) {
    if (!c || !c.fecha || !c.meses) return false;
    const f = fecha(c.fecha); f.setMonth(f.getMonth() + c.meses);
    return dia(new Date()) >= dia(f);
  }
  const leer = () => aj.get('cuerdas', {}) || {};
  function poner(id, cambio) { const t = leer(); t[id] = Object.assign({ meses: 3 }, t[id], cambio); aj.set('cuerdas', t); return t[id]; }

  const CSS = `
.cu h3{margin:20px 0 6px}.cu h3:first-child{margin-top:0}
.cu-lista{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;direction:ltr}
.cu-lista button{flex:1 1 74px;max-width:130px;min-height:64px;padding:6px 4px;border-radius:14px;border:2px solid color-mix(in srgb,currentColor 30%,transparent);background:none;color:inherit;font:inherit;cursor:pointer}
.cu-lista button b{display:block;font-size:1.15rem}
.cu-lista button small{display:block;font-variant-numeric:tabular-nums}
.cu-lista button[aria-pressed=true]{border-color:currentColor;border-width:3px}
.cu-lista .bien{border-color:var(--ok,#1a7f52)}.cu-lista .bien small{color:var(--ok,#1a7f52);font-weight:700}
.cu-lista .mal small{font-weight:700}
.cu-dice{font-size:1.15rem;font-weight:700;min-height:1.5em;margin:8px 0}
.cu-fila{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:end;margin:10px 0}
.cu-fila label{display:flex;flex-direction:column;gap:4px;font-weight:600}
.cu-fila input,.cu-fila select{min-height:44px;font:inherit;padding:6px 10px;border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);background:transparent;color:inherit}
.cu-cambio{margin-top:26px}
.cu-fila option{color:#222;background:#fff}
.cu-toca{font-weight:700}`;

  function crear(caja) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    caja.innerHTML = `<div class="cu">
      <p class="cu-ins"><b></b></p>
      <p class="nota cu-nada">Elige en el afinador un instrumento de cuerda.</p>
      <div class="cu-oct"><h3>Octavación</h3>
        <p class="nota">Afina primero. En cada cuerda, toca el armónico del traste 12 y luego la misma nota pisada: tienen que sonar igual.</p>
        <div class="cu-lista" translate="no"></div>
        <p class="cu-dice" role="status"></p>
        <button type="button" class="btn principal cu-ya"></button>
        <p class="nota cu-fijo" hidden>Si el puente no se mueve (guitarra española, ukelele), prueba con cuerdas nuevas o pregunta a un luthier.</p>
      </div>
      <div class="cu-cambio"><h3>Cambio de cuerdas</h3>
        <p class="cu-toca" hidden>Ya toca cambiar las cuerdas</p>
        <div class="cu-fila"><button type="button" class="btn cu-hoy">Las he cambiado hoy</button>
          <label>Último cambio <input type="date" class="cu-fecha"></label>
          <label>Avisar a los (meses) <select class="cu-meses" translate="no"><option value="0">—</option>${[1, 2, 3, 4, 6, 12].map(n => '<option>' + n + '</option>').join('')}</select></label></div>
        <p class="nota cu-dias"></p>
      </div></div>`;
    const $ = s => caja.querySelector(s), lista = $('.cu-lista'), dice = $('.cu-dice'), ya = $('.cu-ya');
    let ins = null, notas = [], sel = 0, res = {}, dejar = null, fuente = null, oir = null;

    function textoRes(c) { return Math.abs(c) < BIEN ? 'Bien octavada' : c > 0 ? 'La pisada suena alta: aleja el puente del mástil' : 'La pisada suena baja: acerca el puente al mástil'; }
    function pintarLista() {
      lista.innerHTML = '';
      notas.forEach((n, i) => {
        const b = document.createElement('button'), c = res[i];
        b.type = 'button'; b.setAttribute('aria-pressed', i === sel);
        b.innerHTML = '<b></b><small></small>';
        b.firstChild.textContent = N.nombre(n, { octava: false });
        b.lastChild.textContent = c == null ? (notas.length - i) : (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c).toFixed(1) + ' ¢';
        if (c != null) b.className = Math.abs(c) < BIEN ? 'bien' : 'mal';
        b.setAttribute('aria-label', tr('Cuerda ' + (notas.length - i)) + ' · ' + b.innerText.replace(/\s+/g, ' ') + (c != null ? ' · ' + tr(textoRes(c)) : ''));
        b.addEventListener('click', () => { sel = i; pintarLista(); if (dejar) preparar(); else dice.textContent = res[i] != null ? tr(textoRes(res[i])) : ''; });
        lista.appendChild(b);
      });
      $('.cu-fijo').hidden = !Object.values(res).some(c => Math.abs(c) >= BIEN);
    }
    const pide = p => { dice.textContent = tr('Cuerda ' + (notas.length - sel)) + ' · ' + tr(p ? 'Ahora pisada en el traste 12' : 'Toca el armónico del traste 12'); };
    function preparar() {
      const i = sel;
      pide(0);
      oir = oyente(notas[i], e => {
        if (e.lejos) { dice.textContent = tr('Esa nota no es: comprueba la cuerda y que esté afinada'); return; }
        if (e.paso === 1) { pide(1); return; }
        res[i] = e.cents;
        // se queda en la misma cuerda por si se está moviendo el puente; se cambia tocando otra
        pintarLista(); dice.textContent = tr(textoRes(e.cents));
        if (navigator.vibrate) try { navigator.vibrate(30); } catch (x) {}
      });
    }
    function detener() {
      if (dejar) dejar(); dejar = null;
      if (fuente) try { fuente.disconnect(); } catch (e) {}
      fuente = null; oir = null; M.microfono.soltar('octavacion'); M.despierto(false);
      ya.textContent = tr('Empezar');
    }
    ya.addEventListener('click', async () => {
      if (dejar) { detener(); dice.textContent = ''; return; }
      ya.disabled = true;
      try {
        const ctx = M.ctx();
        fuente = ctx.createMediaStreamSource(await M.microfono.pedir('octavacion'));
        preparar();
        dejar = Tono.escuchar(fuente, ctx, r => { if (oir) oir(r, performance.now()); }, { min: Math.max(25, N.frec(Math.min(...notas)) * 0.8), max: 2100, tam: 8192 });
        M.despierto(true); ya.textContent = tr('Parar');
      } catch (e) { detener(); dice.textContent = tr((e && e.message) || String(e)); }
      ya.disabled = false;
    });
    M.on('oculta', () => { if (dejar) { detener(); dice.textContent = ''; } });
    M.on('seccion', d => { if (d.antes === 'cuerdas' && dejar) { detener(); dice.textContent = ''; } });

    // ---------- cambio de cuerdas ----------
    const f = $('.cu-fecha'), meses = $('.cu-meses');
    function pintarCambio() {
      const c = leer()[ins.id] || {};
      f.max = dia(new Date()); f.value = c.fecha || ''; meses.value = c.meses == null ? 3 : c.meses;
      $('.cu-dias').textContent = c.fecha ? tr('Días que llevan puestas') + ': ' + dias(c.fecha) : tr('Apunta cuándo las cambiaste y te aviso cuando toque.');
      $('.cu-toca').hidden = !toca(c);
    }
    $('.cu-hoy').addEventListener('click', () => { poner(ins.id, { fecha: dia(new Date()), aviso: '' }); res = {}; pintarLista(); pintarCambio(); });
    f.addEventListener('change', () => { if (f.value > f.max) f.value = f.max; poner(ins.id, { fecha: f.value, aviso: '' }); pintarCambio(); });
    meses.addEventListener('change', () => { poner(ins.id, { meses: +meses.value, aviso: '' }); pintarCambio(); });

    function pintar() {
      if (!M.afinador) return;
      const i = M.afinador.instrumento(), n = M.afinador.actual().notas || [];
      if (ins && ins.id === i.id && n.join() === notas.join()) return;
      if (dejar) detener();
      ins = i; notas = n; sel = 0; res = {}; dice.textContent = '';
      const si = deCuerda(i);
      $('.cu-ins').hidden = $('.cu-cambio').hidden = !si; $('.cu-nada').hidden = si;
      $('.cu-oct').hidden = !(conTrastes(i) && n.length);
      $('.cu-ins b').textContent = i.nombre;
      ya.textContent = tr('Empezar');
      if (si) { pintarLista(); pintarCambio(); }
    }
    M.on('afinador:instrumento', pintar); M.on('afinador:listo', pintar);
    pintar();

    // aviso al abrir, como mucho uno por semana
    const c = ins && leer()[ins.id];
    if (toca(c) && !(c.aviso && dias(c.aviso) < 7)) { poner(ins.id, { aviso: dia(new Date()) }); setTimeout(() => M.aviso(tr('Ya toca cambiar las cuerdas') + ' · ' + tr(ins.nombre), 5000), 4500); }
  }

  M.registrar({
    id: 'cuerdas',
    titulo: 'Tus cuerdas',
    icono: '<svg viewBox="0 0 24 24"><path d="M5 3v18M10 3v18M15 3v18M20 3v18" stroke-width="1.6" stroke-linecap="round"/><path d="M3 9h19" stroke-width="2.4" stroke-linecap="round"/></svg>',
    resumen: 'Comprueba la octavación y apunta cuándo cambiaste las cuerdas.',
    crear
  });
})();
