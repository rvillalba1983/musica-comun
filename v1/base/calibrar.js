/* calibrar.js — «Ajustar con toques»: mide cuánto tarda de verdad el sonido en salir por el altavoz
   (móviles, Bluetooth…) y pone el «Retraso de la luz» para que luz, golpes y voz vayan juntos.
   Suenan 12 golpes a 60 por minuto; la persona toca la pantalla con cada uno. Se comparan sus toques
   con el momento en que se programó cada golpe y se descuenta lo que el navegador ya compensa. */
(function () {
  'use strict';
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const Motor = window.FlamencoMotor, S = window.FlamencoSonidos;
  const boton = document.getElementById('calibrar'), rango = document.getElementById('retrasoLuz');
  if (!Motor || !S || !boton || !rango) return;
  const GOLPES = 12, INTERVALO = 1.0, IGNORAR = 3;

  function capa() {
    const d = document.createElement('div');
    d.className = 'calibrar-capa';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<div class="calibrar-caja">
      <p class="calibrar-titulo">${tr('Toca la pantalla cada vez que oigas un golpe')}</p>
      <button type="button" class="calibrar-toque">${tr('Toca aquí')}</button>
      <p class="calibrar-estado"></p>
      <button type="button" class="calibrar-cerrar">${tr('Cancelar')}</button></div>`;
    document.body.appendChild(d);
    return d;
  }

  async function calibrar() {
    if (Motor.estado().sonando) Motor.stop();
    if (!Motor.ctx) {   // crea el audio dentro del toque (los móviles lo exigen) sin dejarlo sonando
      const v = S.setVolumenGeneral; await Motor.start({ sinEntrada: true }); Motor.stop();
      if (v) S.setVolumenGeneral(0); setTimeout(() => S.setVolumenGeneral && S.setVolumenGeneral(1), 400);
    }
    const ctx = Motor.ctx;
    if (ctx.state !== 'running') await ctx.resume();
    const sonido = [(window.MusicaApp || {}).cuenta, 'nudillo', 'clave', 'aro'].find(n => (S.NOMBRES || []).includes(n)) || (S.NOMBRES || [])[0];
    const d = capa(), estado = d.querySelector('.calibrar-estado');
    const t0 = ctx.currentTime + 1.2, golpes = [];
    for (let i = 0; i < GOLPES; i++) {
      const t = t0 + i * INTERVALO; golpes.push(t);
      S.play(sonido, t, { vel: 1, humano: 0 });
    }
    const toques = [];
    const tocar = e => {
      if (e.target.closest('.calibrar-cerrar')) return;
      e.preventDefault();
      toques.push(ctx.currentTime);
      estado.textContent = toques.length + ' / ' + GOLPES;
    };
    d.addEventListener('pointerdown', tocar);
    let fin = false;
    const cerrar = () => { fin = true; d.remove(); };
    d.querySelector('.calibrar-cerrar').onclick = cerrar;
    await new Promise(r => setTimeout(r, (t0 - ctx.currentTime + GOLPES * INTERVALO + 0.6) * 1000));
    if (fin) return;
    // Cada toque se empareja con el golpe programado del que más cerca queda (el sonido puede llegar
    // hasta ~0,7 s tarde); los primeros golpes no cuentan, que hacen falta para cogerle el pulso.
    const dif = [];
    toques.forEach(tc => {
      const i = Math.round((tc - t0 - 0.2) / INTERVALO);
      if (i < IGNORAR || i >= GOLPES) return;
      const x = tc - golpes[i];
      if (x > -0.3 && x < 0.8) dif.push(x);
    });
    if (dif.length < 5) {
      estado.textContent = tr('No he recogido bastantes toques. Prueba otra vez.');
      setTimeout(cerrar, 2500); return;
    }
    dif.sort((a, b) => a - b);
    const total = dif[Math.floor(dif.length / 2)];
    const yaCompensa = Motor.latencia ? Motor.latencia() : 0;
    const ms = Math.max(0, Math.min(+rango.max || 600, Math.round((total - yaCompensa) * 100) * 10));
    rango.value = ms;
    rango.dispatchEvent(new Event('input', { bubbles: true }));
    estado.textContent = tr('Listo') + ': ' + ms + ' ms';
    setTimeout(cerrar, 1800);
  }
  boton.addEventListener('click', calibrar);
})();
