/*
 * afinar.js — Nivel 2 «utilidades» (necesita nucleo.js, tono.js y panel.js; nylon.js o sintes.js para oír las cuerdas).
 * Afinador pequeño para meter dentro de otra pantalla; el completo es la app Afina.
 *
 * Afinar.crear(caja, {cuerdas: [midi…]}) -> {parar()}   pide el micro y escucha hasta parar(). Reconoce sola la cuerda más
 *     cercana (también si el micro oye la octava), aguja de ±50 cents y cuerdas ya afinadas marcadas; tocar una la hace sonar.
 * Usa el La y la notación del perfil común, y los colores de donde se ponga (currentColor, --af-ok, --af-mal).
 * Textos en afinar-i18n/, que se cargan con la página para que el afinador también esté sin conexión.
 */
window.Afinar = (function () {
  'use strict';
  const M = window.Musica, N = M.notas;
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/utilidades/afinar.js');
  if (window.PanelKit) PanelKit.textos(new URL('afinar-i18n', DIR).href);
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const BIEN = 4, FUERA = 15, LISTA_MS = 600;
  const CSS = `
.af{display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;--af-ok:#49D17D;--af-mal:#FFCF6E}
.af-nota{font-size:min(30vw,26vh);line-height:1;font-weight:800;min-height:1em;font-variant-numeric:tabular-nums}
.af-regla{position:relative;width:min(92%,520px);height:44px;border-bottom:3px solid currentColor;direction:ltr}
.af-regla::before{content:'';position:absolute;left:50%;bottom:0;width:4px;height:100%;margin-left:-2px;background:currentColor;opacity:.5}
.af-aguja{position:absolute;bottom:0;left:50%;width:12px;height:36px;margin-left:-6px;border-radius:6px;background:var(--af-mal);transition:left .08s linear;opacity:0}
.af[data-e] .af-aguja{opacity:1}
.af[data-e=bien] .af-aguja{background:var(--af-ok)}
.af[data-e=bien] .af-nota{color:var(--af-ok)}
.af-pista{margin:0;font-size:1.25rem;font-weight:700;min-height:1.4em}
.af-cuerdas{display:flex;justify-content:center;gap:6px;width:100%;direction:ltr}
.af-cuerdas button{flex:1 1 0;min-width:0;max-width:62px;min-height:52px;padding:4px 2px;border-radius:14px;border:2px solid color-mix(in srgb,currentColor 35%,transparent);background:none;color:inherit;font-family:inherit;font-weight:700;font-size:1.05rem}
.af-cuerdas button.oye{border-color:currentColor}
.af-cuerdas button.lista{border-color:var(--af-ok);color:var(--af-ok)}
.af-nota-pie{margin:0;opacity:.7;font-size:.92rem}`;

  const cents = (f, midi) => 1200 * Math.log2(f / N.frec(midi));
  // cuerda más cercana; si queda lejos de todas, se prueba una octava arriba y abajo
  function cercana(f, cuerdas) {
    const mejor = ff => cuerdas.reduce((r, m, i) => { const d = Math.abs(cents(ff, m)); return d < r.d ? { i, d, f: ff } : r; }, { i: 0, d: Infinity, f: ff });
    let r = mejor(f);
    if (r.d > 300) [f / 2, f * 2].forEach(ff => { const o = mejor(ff); if (o.d < 100 && o.d < r.d) r = o; });
    return r;
  }
  function sonar(midi) {
    const la = N.la;
    if (window.Nylon && la === 440) Nylon.pulsar(midi, { dur: 2.4 });
    else if (window.Sintes) Sintes.pulsar(N.frec(midi), { dur: 2.4 });
  }

  function crear(caja, o) {
    if (!document.getElementById('afinar-css')) { const s = document.createElement('style'); s.id = 'afinar-css'; s.textContent = CSS; document.head.appendChild(s); }
    const cuerdas = o.cuerdas, el = document.createElement('div');
    el.className = 'af';
    el.innerHTML = `<div class="af-nota" translate="no">–</div><div class="af-regla" aria-hidden="true"><i class="af-aguja"></i></div>
      <p class="af-pista" role="status"></p><div class="af-cuerdas" translate="no">${cuerdas.map((m, i) => `<button type="button" data-i="${i}">${N.nombre(m, { octava: false })}</button>`).join('')}</div>
      <p class="af-nota-pie"></p>`;
    caja.appendChild(el);
    const $ = s => el.querySelector(s), botones = [...el.querySelectorAll('button')];
    const decir = t => { if ($('.af-pista').textContent !== t) $('.af-pista').textContent = t; };
    $('.af-nota-pie').textContent = tr('Toca una cuerda aquí para oírla.') + (N.la !== 440 ? ' ' + N.clase(9) + ' = ' + N.la + ' Hz' : '');
    let vivo = true, dejar = null, fuente = null, sordo = 0, hist = [], antes = -1, suave = 0, tBien = 0, ultimo = 0;

    function leer(r) {
      const ahora = performance.now();
      if (ahora < sordo) return;                       // mientras suena la cuerda de muestra no se escucha
      if (!(r.frec > 0 && r.claridad > 0.86)) {
        if (ultimo && ahora - ultimo > 1600) { ultimo = 0; hist = []; antes = -1; delete el.dataset.e; $('.af-nota').textContent = '–'; botones.forEach(b => b.classList.remove('oye')); decir(tr('Te escucho: toca una cuerda.')); }
        return;
      }
      if (hist.length && Math.abs(1200 * Math.log2(r.frec / hist[hist.length - 1])) > 120) hist = [];
      hist.push(r.frec); if (hist.length > 5) hist.shift();
      if (hist.length < 3) return;                     // una lectura suelta no mueve nada
      const c = cercana(hist.slice().sort((a, b) => a - b)[hist.length >> 1], cuerdas), ct = cents(c.f, cuerdas[c.i]);
      if (c.i !== antes) { antes = c.i; suave = ct; tBien = 0; } else suave += (ct - suave) * 0.45;
      ultimo = ahora;
      const bien = Math.abs(suave) < BIEN;
      el.dataset.e = bien ? 'bien' : suave < 0 ? 'baja' : 'alta';
      $('.af-nota').textContent = N.nombre(cuerdas[c.i], { octava: false });
      $('.af-aguja').style.left = (50 + Math.max(-50, Math.min(50, suave)) * 0.96) + '%';
      decir(tr(bien ? 'Afinada' : suave < 0 ? 'Baja: aprieta' : 'Alta: afloja'));
      botones.forEach((b, i) => b.classList.toggle('oye', i === c.i));
      if (bien) { tBien = tBien || ahora; if (ahora - tBien > LISTA_MS) botones[c.i].classList.add('lista'); }
      else { tBien = 0; if (Math.abs(suave) > FUERA) botones[c.i].classList.remove('lista'); }
    }
    botones.forEach(b => b.addEventListener('click', () => { sordo = performance.now() + 2600; hist = []; sonar(cuerdas[b.dataset.i]); }));

    function parar() {
      if (!vivo) return; vivo = false;
      if (dejar) dejar();
      if (fuente) try { fuente.disconnect(); } catch (e) {}
      M.microfono.soltar('afinar');
      el.remove();
    }
    (async () => {
      try {
        const ctx = M.ctx(), s = await M.microfono.pedir('afinar');
        if (!vivo) { M.microfono.soltar('afinar'); return; }
        fuente = ctx.createMediaStreamSource(s);
        dejar = Tono.escuchar(fuente, ctx, leer, { min: Math.max(25, N.frec(Math.min(...cuerdas)) * 0.6), max: 1400 });
        decir(tr('Te escucho: toca una cuerda.'));
      } catch (e) { decir(tr((e && e.message) || String(e))); }
    })();
    return { parar, _leer: leer };
  }
  return { crear, cercana };
})();
