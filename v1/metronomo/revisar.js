/*
 * revisar.js — «Revisa tu compás» (nivel 2: los cuatro metrónomos).
 *
 * Lito, 14-dic: tocas palmas, cajón o lo que sea con el metrónomo y te dice, golpe a golpe, si vas
 * adelantado o retrasado, y en qué tiempos del compás fallas más.
 *
 * Cómo mide (todo en el aparato, nada se sube):
 * - Graba a la vez lo que suena (Motor.salida) y el micrófono con grabacion.js: las dos pistas van en el
 *   mismo reloj, muestra a muestra.
 * - El motor dice cuándo programa cada golpe (evento 'programado', en tiempo del reloj de audio). Con los
 *   golpes de la cuenta de entrada, buscados en la pista de lo que suena, se sabe a qué momento del reloj
 *   corresponde cada muestra grabada.
 * - Durante la cuenta de entrada no se toca: lo que entra por el micro es el altavoz, y así se mide el
 *   retraso real (salida + entrada) y cuánto del metrónomo se cuela en el micro (para no confundirlo
 *   con tus golpes). Con auriculares no se cuela nada: se usa el retraso que da el navegador más el
 *   ajuste común de «Ajustar a tiempo».
 * - Tus golpes se comparan con la rejilla de pulsos y contratiempos (corcheas) del marcaje.
 * Necesita FlamencoMotor (con 'programado' y salida) y Grabacion (v1/base/grabacion.js); si falta, no sale.
 * El botón va detrás de «Mis grabaciones» (o de #contarVoz).
 */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor, G = window.Grabacion;
  if (!Motor || !G || !G.grabar) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);

  // textos en el idioma de la página (inglés a mano; el resto, traducción automática desde el inglés)
  const yo = document.currentScript;
  if (window.I18N && window.I18N.lang !== 'es' && document.readyState === 'loading' && yo && yo.src) {
    document.write('<script charset="utf-8" src="' + new URL('revisar-i18n/' + window.I18N.lang + '.js', yo.src).href + '"><\/script>');
  }

  // Lito, 14-dic: dudaba si tocar «lo que oye» o el marcaje elegido (son lo mismo: suena el marcaje elegido)
  const CLAVE = 'Suena el marcaje que tienes elegido: toca con él. Vale el mismo marcaje o solo los tiempos; cada golpe se compara con el tiempo o contratiempo más cercano.';
  const A_TIEMPO = 0.02;     // ±20 ms: a tiempo
  const MUCHO = 0.05;        // más de 50 ms: mucho

  // ---------- análisis ----------
  // Envolvente de picos: el máximo de |x| en ventanas de ~2 ms
  function envolvente(x, hop) {
    const n = Math.floor(x.length / hop), e = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      let m = 0;
      const a = k * hop, b = Math.min(x.length, a + 2 * hop);
      for (let i = a; i < b; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > m) m = v; }
      e[k] = m;
    }
    return e;
  }
  // Golpes en una envolvente: subida fuerte respecto a lo de justo antes, por encima de un mínimo,
  // y al menos «refr» marcos después del anterior. Devuelve índices de marco.
  function golpesEnv(e, minimo, refr, eps) {
    const r = [];
    let ultimo = -1e9;
    for (let k = 8; k < e.length; k++) {
      if (e[k] < minimo || k - ultimo < refr) continue;
      let antes = 0;
      for (let j = k - 8; j < k - 1; j++) antes += e[j];
      antes /= 7;
      if (e[k] > 3 * (antes + eps) && e[k] >= e[k - 1]) { r.push(k); ultimo = k; }
    }
    return r;
  }
  // Afina el golpe a la muestra: primera muestra que llega al 35 % del pico cercano
  function aMuestra(x, k, hop) {
    const a = Math.max(0, (k - 2) * hop), b = Math.min(x.length, (k + 6) * hop);
    let pk = 0;
    for (let i = a; i < b; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; }
    for (let i = a; i < b; i++) if (Math.abs(x[i]) >= pk * 0.35) return i;
    return k * hop;
  }
  const mediana = l => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const maxEn = (e, a, b) => { let m = 0; for (let k = Math.max(0, a); k <= Math.min(e.length - 1, b); k++) if (e[k] > m) m = e[k]; return m; };

  // toma: {sr, fuente, mic, latencia}; items: lo programado (t en reloj de audio); compases: cuántos se tocan
  function analizar(toma, items, compases, desfaseMs) {
    const sr = toma.sr, hop = Math.max(32, Math.round(sr * 0.002)), fpS = sr / hop;
    const eF = envolvente(toma.fuente, hop), eM = envolvente(toma.mic, hop);
    const refr = Math.round(fpS * 0.045);

    // 1. reloj: los golpes de la cuenta de entrada en la pista de lo que suena
    const picoF = maxEn(eF, 0, eF.length - 1);
    if (picoF < 0.003) return { error: 'sinSonido' };
    const golF = golpesEnv(eF, picoF * 0.05, refr, picoF * 0.002).map(k => aMuestra(toma.fuente, k, hop) / sr);
    const entrada = items.filter(it => it.entrada && it.paso % it.sub === 0);
    if (!golF.length || !entrada.length) return { error: 'sinSonido' };
    let t0 = entrada[0].t - golF[0];    // momento del reloj de la muestra 0
    const difs = [];
    entrada.forEach(it => {
      const s = it.t - t0;
      let mejor = null;
      golF.forEach(g => { if (Math.abs(g - s) < 0.03 && (mejor == null || Math.abs(g - s) < Math.abs(mejor - s))) mejor = g; });
      if (mejor != null) difs.push(it.t - mejor);
    });
    if (difs.length) t0 = mediana(difs);

    // 2. retraso y lo que se cuela del altavoz: el micro durante la cuenta de entrada (no se toca)
    const picoMEntrada = maxEn(eM, 0, Math.round(((items.find(it => !it.entrada) || entrada[entrada.length - 1]).t - t0) * fpS) - 4);
    const golMEnt = golpesEnv(eM, Math.max(0.004, picoMEntrada * 0.25), refr, 0.0005).map(k => aMuestra(toma.mic, k, hop) / sr);
    const lats = [], ganancias = [];
    entrada.forEach(it => {
      const s = it.t - t0;
      const m = golMEnt.find(g => g > s && g < s + 0.4);
      if (m == null) return;
      lats.push(m - s);
      const kF = Math.round(s * fpS), kM = Math.round(m * fpS);
      const pf = maxEn(eF, kF - 1, kF + 8), pm = maxEn(eM, kM - 1, kM + 8);
      if (pf > 0.001) ganancias.push(pm / pf);
    });
    let lat, medido = false;
    if (lats.length >= 2 && Math.max(...lats) - Math.min(...lats) < 0.02) { lat = mediana(lats); medido = true; }
    else lat = (toma.latencia || 0) + (desfaseMs || 0) / 1000;
    const g = medido && ganancias.length ? mediana(ganancias) * 1.4 : 0;

    // 3. tus golpes: el micro menos lo que se cuela del altavoz (en la envolvente, ya con su retraso)
    const dL = Math.round(lat * fpS);
    const res = new Float32Array(eM.length);
    for (let k = 0; k < eM.length; k++) {
      const f = g ? maxEn(eF, k - dL - 2, k - dL + 3) : 0;
      const v = eM[k] - g * f;
      res[k] = v > 0 ? v : 0;
    }
    const juego = items.filter(it => !it.entrada && it.compas < compases);
    if (!juego.length) return { error: 'sinSonido' };
    const ini = Math.max(0, Math.round((juego[0].t - t0 - 0.25) * fpS));
    const fin = Math.min(res.length - 1, Math.round((juego[juego.length - 1].t - t0 + lat + 0.4) * fpS));
    const tramo = Array.from(res.subarray(ini, fin)).sort((a, b) => a - b);
    const ruido = tramo[Math.floor(tramo.length * 0.6)] || 0, picoR = tramo[tramo.length - 1] || 0;
    if (picoR < 0.01) return { error: 'sinGolpes' };
    const minimo = Math.max(ruido * 4, picoR * 0.12, 0.006);
    const golM = golpesEnv(res, minimo, refr, ruido * 2 + 0.0005)
      .filter(k => k >= ini && k <= fin)
      .map(k => aMuestra(toma.mic, k, hop) / sr - lat + t0);     // en tiempo del reloj, ya sin retraso

    // 4. rejilla: pulsos y contratiempos (corcheas)
    const rejilla = items.filter(it => !it.entrada && it.compas <= compases && (it.paso % it.medio === 0));
    const golpes = [];
    golM.forEach(t => {
      let mejor = null;
      rejilla.forEach(r => { if (mejor == null || Math.abs(t - r.t) < Math.abs(t - mejor.t)) mejor = r; });
      if (!mejor || mejor.compas >= compases) return;
      const err = t - mejor.t;
      if (Math.abs(err) > mejor.hueco * 0.5) return;
      golpes.push({ compas: mejor.compas, pulso: mejor.pulso, contra: mejor.paso % mejor.sub !== 0, err });
    });
    return { golpes, lat, medido, pulsos: juego[0].pulsos };
  }

  // ---------- estilo ----------
  function estilo() {
    if (document.getElementById('revisar-css')) return;
    const s = document.createElement('style');
    s.id = 'revisar-css';
    s.textContent = `
.rv-panel{border:0;border-radius:18px;padding:0;max-width:min(560px,calc(100vw - 20px));width:100%;max-height:calc(100dvh - 20px);
  background:var(--cal,var(--tarjeta,#fff));color:var(--tinta,#222);box-shadow:0 20px 60px rgba(0,0,0,.35);font:inherit}
.rv-panel::backdrop{background:rgba(20,12,8,.55)}
.rv-panel form{padding:20px 18px 16px;display:grid;gap:14px}
.rv-panel h2{margin:0;font-family:var(--display,var(--titulo,inherit));font-weight:400;font-size:1.45rem;line-height:1.2}
.rv-panel p{margin:0}
.rv-panel .rv-nota{font-size:.9rem;color:var(--polvo,var(--tinta-2,#666))}
.rv-panel .rv-que{border-left:3px solid currentColor;padding-left:.6rem;font-weight:600}
.rv-panel button{min-height:44px;border-radius:999px;border:1.5px solid var(--linea,var(--borde,#ccc));background:var(--cal-2,var(--boton,#f4f4f4));
  color:inherit;font:inherit;font-weight:600;padding:8px 18px;cursor:pointer}
.rv-panel .rv-principal{background:var(--almagra,var(--rojo,#b33));border-color:var(--almagra,var(--rojo,#b33));color:#fff}
.rv-panel .rv-suave{background:transparent;border-color:transparent;font-weight:500}
.rv-panel .rv-fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.rv-panel .rv-fila>button{flex:1}
.rv-panel .rv-compases{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.rv-panel .rv-compases button{flex:0 0 auto;min-width:48px;padding:6px 12px;min-height:40px}
.rv-panel .rv-compases button[aria-pressed=true]{background:var(--tinta,#222);color:var(--cal,#fff);border-color:var(--tinta,#222)}
.rv-vivo{text-align:center;font-size:1.25rem;font-weight:700;padding:14px 0}
.rv-vivo small{display:block;font-size:.95rem;font-weight:400;margin-top:4px}
.rv-vivo .rv-num{display:block;font-size:3.2rem;line-height:1.1;font-variant-numeric:tabular-nums;color:var(--almagra,var(--rojo,#b33))}
.rv-vivo.rv-espera .rv-num{color:var(--polvo,var(--tinta-2,#888))}
.rv-cifras{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
.rv-cifras div{border-radius:12px;padding:8px 4px;background:rgba(127,127,127,.1)}
.rv-cifras b{display:block;font-size:1.4rem;font-variant-numeric:tabular-nums}
.rv-cifras small{font-size:.78rem}
.rv-veredicto{font-size:1.05rem;font-weight:600}
.rv-tabla{overflow-x:auto}
.rv-tabla table{border-collapse:separate;border-spacing:3px;font-variant-numeric:tabular-nums;font-size:.78rem;margin:0 auto}
.rv-tabla th{font-weight:600;color:var(--polvo,var(--tinta-2,#666));padding:0 2px;text-align:center}
.rv-tabla td{min-width:34px;height:30px;text-align:center;border-radius:7px;background:rgba(127,127,127,.08);padding:0 2px;white-space:nowrap}
.rv-tabla td.ok{background:#2e8b57;color:#fff}
.rv-tabla td.ad{background:#e0a020;color:#1d1300}
.rv-tabla td.re{background:#3d6fd6;color:#fff}
.rv-tabla td.ad.mucho{background:#b86e00;color:#fff}
.rv-tabla td.re.mucho{background:#22409a;color:#fff}
.rv-tabla tr.rv-media td{outline:2px solid rgba(127,127,127,.35);outline-offset:-2px}
.rv-leyenda{display:flex;gap:10px;flex-wrap:wrap;font-size:.8rem;justify-content:center}
.rv-leyenda i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-1px;margin-inline-end:4px}`;
    document.head.appendChild(s);
  }

  // ---------- interfaz ----------
  function montar() {
    const ref = document.getElementById('misGrabaciones') || document.getElementById('grabarToma') || document.getElementById('contarVoz');
    const zona = ref ? ref.parentNode : document.querySelector('.opciones-visual');
    if (!zona || document.getElementById('revisarCompas')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'revisarCompas';
    b.textContent = '🎯 ' + tr('Revisa tu compás');
    b.title = tr('Toca palmas o cajón con el metrónomo y te dice, golpe a golpe, si vas adelantado o retrasado.');
    if (ref) ref.after(b); else zona.appendChild(b);
    b.onclick = abrir;
  }

  let compases = 4;
  function abrir() {
    estilo();
    if (Motor.estado().sonando) Motor.stop();
    const d = document.createElement('dialog');
    d.className = 'rv-panel';
    d.innerHTML = '<form method="dialog"></form>';
    document.body.appendChild(d);
    const f = d.firstChild;
    let cancelar = null;
    d.addEventListener('close', () => { if (cancelar) cancelar(); d.remove(); });
    d.showModal ? d.showModal() : d.setAttribute('open', '');

    function inicio(aviso) {
      f.innerHTML = `<h2>🎯 ${tr('Revisa tu compás')}</h2>
        ${aviso ? '<p class="rv-veredicto"></p>' : ''}
        <p>${tr('Toca palmas o cajón con el metrónomo y te dice, golpe a golpe, si vas adelantado o retrasado.')}</p>
        <p class="rv-que">${tr(CLAVE)}</p>
        <p class="rv-nota">${tr('Antes suena un compás de entrada: no toques aún, sirve para medir el retraso del micrófono. Evita los auriculares Bluetooth.')}</p>
        <div class="rv-compases" role="group"><span>${tr('Compases')}:</span></div>
        <div class="rv-fila"><button type="button" class="rv-principal rv-ir">${tr('Empezar')}</button><button type="submit" class="rv-suave">${tr('Cerrar')}</button></div>`;
      if (aviso) f.querySelector('.rv-veredicto').textContent = aviso;
      const g = f.querySelector('.rv-compases');
      [2, 4, 8].forEach(n => {
        const x = document.createElement('button');
        x.type = 'button'; x.textContent = n; x.setAttribute('aria-pressed', n === compases ? 'true' : 'false');
        x.onclick = () => { compases = n; g.querySelectorAll('button').forEach(y => y.setAttribute('aria-pressed', y === x ? 'true' : 'false')); };
        g.appendChild(x);
      });
      f.querySelector('.rv-ir').onclick = medir;
    }

    async function medir() {
      f.innerHTML = `<h2>🎯 ${tr('Revisa tu compás')}</h2><p class="rv-vivo" aria-live="polite">${tr('Pidiendo el micrófono…')}</p>
        <div class="rv-fila"><button type="button" class="rv-cancelar">${tr('Cancelar')}</button></div>`;
      const vivo = f.querySelector('.rv-vivo');
      const guardado = { humano: Motor.humano, jaleos: Motor.jaleos, cuenta: Motor.cuentaEntrada, silencios: Motor.silencios };
      const restaurar = () => { Motor.humano = guardado.humano; Motor.jaleos = guardado.jaleos; Motor.cuentaEntrada = guardado.cuenta; Motor.silencios = guardado.silencios; };
      let rec = null, acabado = false, quitar = [];
      const limpiar = () => { quitar.forEach(fn => fn()); quitar = []; if (Motor.estado().sonando) Motor.stop(); restaurar(); };
      cancelar = () => { acabado = true; if (rec) rec.cancelar(); rec = null; limpiar(); cancelar = null; };
      f.querySelector('.rv-cancelar').onclick = () => { if (cancelar) cancelar(); inicio(); };
      try {
        const listo = Motor.preparar ? Motor.preparar() : Promise.resolve();
        const flujo = await G.microfono();
        await listo;
        if (acabado) { flujo.getTracks().forEach(t => t.stop()); return; }
        rec = await G.grabar({ ctx: Motor.ctx, fuente: Motor.salida, flujo, maxSeg: 120 });
      } catch (e) { if (cancelar) cancelar(); inicio((e && e.message) || String(e)); return; }
      if (acabado) { rec.cancelar(); return; }

      // lo que programa el motor, con lo que hace falta para la rejilla
      const items = [];
      const oye = it => {
        const m = buscarMarcaje(it);
        const sub = (m && m.subdivision) || 1, pulsos = (m && m.pulsosPorCompas) || 4;
        const pt = porTiempo(m, it.palo);
        items.push({ t: it.t, paso: it.paso, pulso: it.pulso, compas: it.compas, entrada: !!it.entrada, sub,
          medio: sub % 2 === 0 ? sub / 2 : sub, hueco: (60 / (Motor.estado().bpm * pt)) * (sub % 2 === 0 ? 0.5 : 1), pulsos });
      };
      const vivoPaso = x => {
        const num = '<span class="rv-num" translate="no">' + (x.pulso + 1) + '</span>';
        if (x.entrada || x.compas < 0) { vivo.innerHTML = tr('Compás de entrada: no toques todavía') + num; vivo.classList.add('rv-espera'); return; }
        vivo.classList.remove('rv-espera');
        if (x.compas < compases) vivo.innerHTML = tr('¡Toca ahora!') + num + '<small>' + tr('Compás') + ' ' + (x.compas + 1) + ' / ' + compases + '</small>';
      };
      Motor.on('programado', o => { if (!acabado && rec) oye(o); });
      Motor.on('paso', x => { if (!acabado && rec) vivoPaso(x); });
      // (Motor no deja quitar oyentes: se ignoran con «acabado»)
      let finT = null;
      Motor.on('compas', (n, t) => { if (!acabado && rec && n === compases && finT == null) finT = t; });

      Motor.humano = 0; Motor.jaleos = false; Motor.cuentaEntrada = 1; Motor.silencios = 0;
      await Motor.start();
      // esperar a que suene el último compás y un poco más
      await new Promise(ok => {
        const id = setInterval(() => {
          if (acabado) { clearInterval(id); ok(); return; }
          if (finT != null && Motor.ctx.currentTime > finT + 0.45) { clearInterval(id); ok(); }
        }, 50);
        quitar.push(() => clearInterval(id));
      });
      if (acabado) return;
      acabado = true;
      Motor.stop();
      vivo.textContent = tr('Analizando…');
      const r = rec; rec = null;
      let toma;
      try { toma = await r.parar(Motor.latencia ? Motor.latencia() : 0); } catch (e) { limpiar(); cancelar = null; inicio((e && e.message) || String(e)); return; }
      limpiar(); cancelar = null;
      const ajustes = G.ajustes && G.ajustes.get ? G.ajustes.get() : {};
      let res;
      try { res = analizar(toma, items, compases, ajustes.desfaseMs || 0); } catch (e) { console.error(e); res = { error: 'sinGolpes' }; }
      if (res.error || !res.golpes.length) {
        inicio(res.error === 'sinSonido' ? tr('No se oyó el metrónomo en la grabación. Prueba otra vez.')
          : tr('No se oyeron tus golpes. Toca más fuerte o baja el volumen del metrónomo.'));
        return;
      }
      resultado(res);
    }

    function resultado(res) {
      const G2 = res.golpes;
      const ok = G2.filter(x => Math.abs(x.err) <= A_TIEMPO).length;
      const ad = G2.filter(x => x.err < -A_TIEMPO).length, re = G2.filter(x => x.err > A_TIEMPO).length;
      const media = G2.reduce((s, x) => s + x.err, 0) / G2.length;
      const ms = v => Math.round(Math.abs(v) * 1000);
      // para el diario de práctica (diario.js)
      const est = Motor.estado();
      window.dispatchEvent(new CustomEvent('musica:revisado', { detail: { palo: est.palo, marcaje: est.marcaje, bpm: est.bpm, golpes: G2.length, aTiempo: ok / G2.length } }));
      let veredicto = Math.abs(media) <= 0.012 ? tr('De media vas a tiempo.')
        : media < 0 ? tr('De media vas ' + ms(media) + ' ms adelantado.') : tr('De media vas ' + ms(media) + ' ms retrasado.');
      // irregular: mucha diferencia entre unos golpes y otros, aunque la media salga bien
      const desv = Math.sqrt(G2.reduce((s, x) => s + (x.err - media) * (x.err - media), 0) / G2.length);
      if (G2.length >= 4 && desv > 0.035) veredicto += ' ' + tr('Pero vas irregular.');
      // columnas: los pulsos (y contratiempos) donde has tocado
      const col = x => x.pulso * 2 + (x.contra ? 1 : 0);
      const cols = [...new Set(G2.map(col))].sort((a, b) => a - b);
      const etiqueta = c => (Math.floor(c / 2) + 1) + (c % 2 ? '+' : '');
      // dónde fallas más
      let peor = null;
      cols.forEach(c => {
        const l = G2.filter(x => col(x) === c);
        if (l.length < 2) return;
        const m = l.reduce((s, x) => s + x.err, 0) / l.length;
        if (Math.abs(m) > A_TIEMPO && (!peor || Math.abs(m) > Math.abs(peor.m))) peor = { c, m };
      });
      const donde = peor ? tr(peor.m < 0 ? 'Donde más te adelantas' : 'Donde más te retrasas') + ': ' + etiqueta(peor.c) + ' (' + ms(peor.m) + ' ms)' : '';
      const clase = e => (Math.abs(e) <= A_TIEMPO ? 'ok' : (e < 0 ? 'ad' : 're') + (Math.abs(e) > MUCHO ? ' mucho' : ''));
      const celda = e => { const v = Math.round(e * 1000); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); };
      let filas = '';
      for (let c = 0; c < compases; c++) {
        filas += '<tr><th>' + (c + 1) + '</th>' + cols.map(k => {
          const x = G2.find(y => y.compas === c && col(y) === k);
          return x ? '<td class="' + clase(x.err) + '">' + celda(x.err) + '</td>' : '<td></td>';
        }).join('') + '</tr>';
      }
      filas += '<tr class="rv-media"><th>⌀</th>' + cols.map(k => {
        const l = G2.filter(x => col(x) === k);
        const m = l.reduce((s, x) => s + x.err, 0) / l.length;
        return '<td class="' + clase(m) + '">' + celda(m) + '</td>';
      }).join('') + '</tr>';

      f.innerHTML = `<h2>🎯 ${tr('Revisa tu compás')}</h2>
        <div class="rv-cifras">
          <div><b>${G2.length}</b><small>${tr('Golpes')}</small></div>
          <div><b>${Math.round(ok / G2.length * 100)} %</b><small>${tr('A tiempo')}</small></div>
          <div><b>${ad}</b><small>${tr('Adelantados')}</small></div>
          <div><b>${re}</b><small>${tr('Retrasados')}</small></div>
        </div>
        <p class="rv-veredicto"></p>
        <p class="rv-donde"></p>
        <div class="rv-tabla"><table translate="no"><thead><tr><th></th>${cols.map(c => '<th>' + etiqueta(c) + '</th>').join('')}</tr></thead><tbody>${filas}</tbody></table></div>
        <p class="rv-leyenda"><span><i style="background:#2e8b57"></i>${tr('A tiempo')} (±20 ms)</span><span><i style="background:#e0a020"></i>${tr('Adelantados')} (−)</span><span><i style="background:#3d6fd6"></i>${tr('Retrasados')} (+)</span></p>
        <p class="rv-nota">${tr('Filas: compases. Columnas: tiempos (+ es el contratiempo). En milisegundos.')}</p>
        <p class="rv-nota rv-lat"></p>
        <div class="rv-fila"><button type="button" class="rv-principal rv-otra">${tr('Otra vez')}</button><button type="submit" class="rv-suave">${tr('Cerrar')}</button></div>`;
      f.querySelector('.rv-veredicto').textContent = veredicto;
      f.querySelector('.rv-donde').textContent = donde;
      f.querySelector('.rv-lat').textContent = res.medido ? tr('Retraso del micrófono medido: ' + Math.round(res.lat * 1000) + ' ms.')
        : tr('No se oyó el metrónomo por el micrófono: se usa el retraso que da el navegador.');
      f.querySelector('.rv-otra').onclick = medir;
    }

    inicio();
  }

  function buscarMarcaje(it) {
    if (it.marcaje === '__editor' && Motor.borrador) return Motor.borrador;
    const M = window.FlamencoMarcajes || {};
    const l = M[it.palo] || [];
    return l.find(m => m.id === it.marcaje) || l[0];
  }
  function porTiempo(m, palo) {
    if (m && m.pulsosPorTiempo) return m.pulsosPorTiempo;
    const M = window.FlamencoMarcajes;
    return (M && M.pulsosPorTiempo) ? M.pulsosPorTiempo(palo) : 1;
  }

  window.RevisarCompas = { analizar };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
