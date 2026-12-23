/*
 * sesion.js — Entrar / salir siempre visible arriba a la derecha.
 * Muestra si hay sesión iniciada y si esa cuenta es la del autor (puede guardar en la web).
 * Usa window.JaleosNube (nube.js); los demás módulos se enteran del cambio por alCambiarSesion.
 * Privacidad (14-dic): la primera vez que alguien pulsa «Entrar» se le cuenta qué se hace con sus datos (con
 * enlaces a legal.html); con sesión, al pulsar su nombre se abre «Mis datos» con «Borrar mis datos».
 * Textos en otros idiomas: legal-i18n/<idioma>.js.
 */
(function () {
  'use strict';
  const N = window.JaleosNube;
  if (!N || !N.disponible) return;
  const BASE = (document.currentScript && document.currentScript.src) || location.href;
  if (window.I18N && window.I18N.lang && window.I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('legal-i18n/' + window.I18N.lang + '.js', BASE).href + '"><\/script>');
  }
  const LEGAL = new URL('legal.html', BASE).href;
  const VISTO = 'musica-comun:aviso-entrar';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };

  const estilo = document.createElement('style');
  estilo.textContent = `
.sesion-quien:empty,.sesion-quien[hidden]{display:none!important}
.sesion-quien.boton{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;background:none;border:0;padding:0;font:inherit}
.sesion-panel{position:fixed;z-index:51;top:calc(max(22px,env(safe-area-inset-top,0px)) + 46px);right:max(12px,env(safe-area-inset-right,0px));
  width:min(330px,calc(100vw - 24px));box-sizing:border-box;padding:14px 16px;border-radius:14px;background:#fffdf8;color:#2a211c;
  border:1px solid rgba(0,0,0,.15);box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:14px;line-height:1.45;text-align:start}
.sesion-panel p{margin:0 0 10px}
.sesion-panel a{color:inherit;font-weight:600}
.sesion-panel .sp-botones{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:12px}
.sesion-panel button{border:1px solid rgba(0,0,0,.2);background:#fff;color:#2a211c;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer}
.sesion-panel button.sp-si{background:#2a211c;border-color:#2a211c;color:#fff}
.sesion-panel button.sp-borrar{background:#a8321f;border-color:#a8321f;color:#fff}
.sesion-panel button:disabled{opacity:.5;cursor:wait}
.sesion-panel .sp-estado:empty{display:none}`;
  document.head.appendChild(estilo);

  const caja = document.createElement('div');
  caja.className = 'sesion';
  caja.innerHTML = '<button type="button" class="sesion-quien" aria-live="polite"></button><button type="button" class="sesion-btn"></button>';
  (document.querySelector('.cab-sesion') || document.body).appendChild(caja);      // en ☰ (cabecera.js)
  const quien = caja.querySelector('.sesion-quien'), btn = caja.querySelector('.sesion-btn');
  let panel = null;

  function cerrarPanel() { if (panel) { panel.remove(); panel = null; } }
  function abrirPanel(html) {
    cerrarPanel();
    panel = document.createElement('div');
    panel.className = 'sesion-panel';
    panel.setAttribute('role', 'dialog');
    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrarPanel);
    return panel;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarPanel(); });
  document.addEventListener('pointerdown', e => { if (panel && !panel.contains(e.target) && !caja.contains(e.target)) cerrarPanel(); });

  const enlaces = `<p><a href="${LEGAL}#terminos" target="_blank" rel="noopener">Términos de uso</a> · <a href="${LEGAL}#privacidad" target="_blank" rel="noopener">Privacidad</a></p>`;

  function entrar() { btn.disabled = true; cerrarPanel(); N.entrar(location.origin + location.pathname + location.search); }
  function avisoEntrar() {
    if (ls.get(VISTO)) return entrar();
    const p = abrirPanel(`
      <p><span>Al entrar con Google aceptas los términos de uso y la política de privacidad.</span></p>
      <p><span>Lo que subas a la web será público, con tu nombre de pila. Sube solo lo que sea tuyo.</span></p>
      ${enlaces}
      <div class="sp-botones"><button type="button" data-cerrar>Cancelar</button><button type="button" class="sp-si">Entrar con Google</button></div>`);
    p.querySelector('.sp-si').onclick = () => { ls.set(VISTO, '1'); entrar(); };
  }

  function misDatos(admin) {
    if (panel) return cerrarPanel();
    const p = abrirPanel(`
      <p><b>Mis datos</b></p>
      <p><span>Lo que subas a la web será público, con tu nombre de pila. Sube solo lo que sea tuyo.</span></p>
      ${enlaces}
      ${admin ? '' : `<p><span>Borrar todo lo que he subido a los metrónomos (sonidos, marcajes y secuencias) y cerrar la sesión. No se puede deshacer.</span></p>`}
      <p class="sp-estado" role="status"></p>
      <div class="sp-botones"><button type="button" data-cerrar>Cerrar</button>${admin ? '' : '<button type="button" class="sp-borrar">Borrar mis datos</button>'}</div>`);
    const b = p.querySelector('.sp-borrar'), est = p.querySelector('.sp-estado');
    if (!b) return;
    let seguro = false;
    b.onclick = async () => {
      if (!seguro) { seguro = true; est.textContent = '¿Seguro? Pulsa otra vez para borrar.'; return; }
      b.disabled = true; est.textContent = 'Borrando…';
      try {
        if (typeof N.borrarMisDatos !== 'function') throw new Error('↻');   // nube.js aún viejo en caché: recargar
        await N.borrarMisDatos();
        est.textContent = 'Listo: se han borrado tus datos.';
        b.remove();
        setTimeout(() => location.reload(), 1500);
      } catch (e) {
        est.textContent = '';
        const a = document.createElement('span'); a.textContent = 'No se pudo borrar.';
        est.append(a, ' ' + (e && e.message || e));
        b.disabled = false; seguro = false;
      }
    };
  }

  async function pintar() {
    const u = await N.sesion().catch(() => null);
    if (!u) {
      caja.classList.remove('dentro', 'autor');
      quien.textContent = '';
      quien.hidden = true;            // sin sesión no hay nombre: no dejar un botón vacío que parece pulsable
      quien.title = '';
      quien.classList.remove('boton');
      quien.onclick = null;
      btn.textContent = 'Entrar';
      btn.title = 'Entrar con Google';
      btn.onclick = avisoEntrar;
      btn.disabled = false;
      return;
    }
    const admin = await N.esAdmin().catch(() => false);
    const nombre = (u.user_metadata && (u.user_metadata.given_name || u.user_metadata.full_name || u.user_metadata.name)) || 'Tú';
    quien.hidden = false;
    caja.classList.add('dentro');
    caja.classList.toggle('autor', admin);
    quien.textContent = (admin ? '● Autor · ' : '● ') + nombre.split(' ')[0];
    quien.classList.add('boton');
    quien.onclick = () => misDatos(admin);
    const lleno = !admin && (await N.registro().catch(() => 'ok')) === 'lleno';
    caja.classList.toggle('lleno', lleno);
    if (lleno) quien.textContent += ' · solo en tu navegador';
    quien.title = 'Mis datos · ' + (u.email || '') + (admin ? ' — autor: puedes borrar lo de todos'
      : lleno ? ' — el metrónomo ha llegado al máximo de 200 usuarios: lo que guardes se queda en este navegador'
      : ' — lo que guardes va a la web y lo ve todo el mundo (hasta 20 marcajes, 20 secuencias y 2 audios de cada sonido; de jaleos o coros, 2 de cada frase)');
    btn.textContent = 'Salir';
    btn.title = 'Cerrar sesión';
    btn.disabled = false;
    btn.onclick = async () => { btn.disabled = true; try { await N.salir(); } finally { pintar(); } };
  }

  // La cabecera (sello.js) deja sitio a esta caja: se le avisa cuando cambia de ancho
  if (window.ResizeObserver) new ResizeObserver(() => dispatchEvent(new Event('cabecera:cambia'))).observe(caja);

  N.alCambiarSesion(pintar);
  pintar();
})();
