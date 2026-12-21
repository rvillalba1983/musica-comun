/*
 * silencios.js — «Silencios al azar» (nivel 2: los cuatro metrónomos; lo carga grabar.js).
 *
 * Mientras suena, el metrónomo calla de vez en cuando un compás entero (a veces dos) sin avisar y vuelve en su sitio:
 * si al volver coincides, llevas bien el pulso. El sorteo lo hace el motor (Motor.silencios, de 0 a 1); aquí va el botón,
 * que pasa por apagado → pocos → muchos, y el letrero que tapa el compás para que la luz no lo chive.
 * No se guarda: al volver a abrir la app está apagado, para que nadie piense que se ha roto el sonido.
 */
(function () {
  'use strict';
  const Motor = window.FlamencoMotor;
  if (!Motor || !('silencios' in Motor) || document.getElementById('silencios')) return;   // motor.js anterior aún en la caché
  const tr = t => (window.I18N && t ? I18N.t(t) : t);
  const BASE = ((document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/silencios.js')).replace(/[^/]*$/, '');
  const NIVELES = [[0, ''], [0.2, 'pocos'], [0.5, 'muchos']];

  function montar() {
    const ref = document.getElementById('contarVoz'), compas = document.getElementById('compas');
    if (!ref || !compas) return;
    const css = document.createElement('style');
    css.textContent = `#compas{position:relative}
      #compas>.calla-letrero{position:absolute!important;z-index:5!important;box-sizing:border-box;display:none;align-items:center;justify-content:center;text-align:center;border-radius:18px;padding:12px;
        font-weight:800;font-size:clamp(1.6rem,7vw,2.6rem);background:#17120ef2;color:#fff}
      #compas.calla>.calla-letrero{display:flex}
      #compas #silencios{white-space:normal}`;
    document.head.appendChild(css);
    const letrero = document.createElement('div');
    letrero.className = 'calla-letrero'; letrero.setAttribute('aria-hidden', 'true');
    letrero.textContent = '🤫 ' + tr('Sigue tú');
    compas.appendChild(letrero);

    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conmutar'; b.id = 'silencios';
    b.title = tr('De vez en cuando el metrónomo calla un compás entero y tú sigues. Si al volver coincidís, llevas bien el pulso.');
    let n = 0;
    const pintar = () => {
      b.textContent = '🤫 ' + tr('Silencios al azar') + (n ? ': ' + tr(NIVELES[n][1]) : '');
      b.setAttribute('aria-pressed', n > 0);
    };
    b.onclick = () => {
      n = (n + 1) % NIVELES.length;
      Motor.silencios = NIVELES[n][0];
      pintar();
      if (n === 1 && window.Enlaces) Enlaces.aviso(b.title, 6000);
      try { if (n && window.Metricas) Metricas.uso('silencios'); } catch (e) {}
    };
    pintar();
    ref.after(b);

    // tapa lo que se ilumina (fila, círculo, escenario y rejilla: lo que esté a la vista), no los mandos
    const luces = ['.compas', '#circulo', '#escenario', '#rejilla'].map(q => compas.querySelector(q)).filter(Boolean);
    function ver(si) {
      if (si === compas.classList.contains('calla')) return;
      if (si) {
        const c = compas.getBoundingClientRect(), l = luces.map(e => e.getBoundingClientRect()).filter(x => x.height > 1);
        if (!l.length) return;
        const top = Math.min(...l.map(x => x.top)), izq = Math.min(...l.map(x => x.left));
        Object.assign(letrero.style, { top: top - c.top - compas.clientTop + 'px', left: izq - c.left - compas.clientLeft + 'px',
          width: Math.max(...l.map(x => x.right)) - izq + 'px', height: Math.max(...l.map(x => x.bottom)) - top + 'px' });
      }
      compas.classList.toggle('calla', si);
    }
    Motor.on('callado', () => ver(true)).on('paso', () => ver(false)).on('stop', () => ver(false));
  }
  if (window.I18N && I18N.lang !== 'es') {
    const s = document.createElement('script');
    s.charset = 'utf-8'; s.src = BASE + 'silencios-i18n/' + I18N.lang + '.js';
    s.onload = s.onerror = montar;
    document.head.appendChild(s);
  } else montar();
})();
