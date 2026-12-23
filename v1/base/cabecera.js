/*
 * cabecera.js — El mismo menú arriba en todas las apps (nivel 1). Lo carga sello.js.
 *
 * A la vista, «Rutinas» y «Mi práctica»; en ☰, lo demás: Entrar o tu cuenta (sesion.js), el idioma (i18n.js),
 * el cuaderno de alumnos, la copia de seguridad, instalar la app (pwa.js), las otras apps, créditos y privacidad.
 * El selector de idioma, la caja de «Entrar» y el botón de instalar son los de siempre, mudados dentro del menú:
 *   .cab-sesion, .cab-idioma y .cab-instalar son sus sitios (sesion.js y pwa.js los buscan si llegan después).
 * Los textos y la lista de apps vienen de sello.js (window.SelloMenu).
 * Los dos botones llevan siempre su nombre (23-dic, Lito); si no caben, letra más pequeña (.apretada).
 * Si la barra pisa el principio de .hero-texto, baja el texto lo justo.
 */
(function () {
  'use strict';
  const T = window.SelloMenu;
  if (!T) return;
  const lang = (window.I18N && I18N.lang) || document.documentElement.lang || 'es';
  // [«Menú», «Otras apps»] en los 62 idiomas
  const TEXTO = {
    es: ['Menú', 'Otras apps'], en: ['Menu', 'Other apps'], zh: ['菜单', '其他应用'], 'zh-TW': ['選單', '其他應用程式'],
    hi: ['मेनू', 'अन्य ऐप्स'], ar: ['القائمة', 'تطبيقات أخرى'], fr: ['Menu', 'Autres applis'], bn: ['মেনু', 'অন্যান্য অ্যাপ'],
    pt: ['Menu', 'Outros apps'], ru: ['Меню', 'Другие приложения'], ur: ['مینو', 'دیگر ایپس'], id: ['Menu', 'Aplikasi lain'],
    de: ['Menü', 'Weitere Apps'], ja: ['メニュー', 'ほかのアプリ'], mr: ['मेनू', 'इतर अ‍ॅप्स'], te: ['మెనూ', 'ఇతర యాప్‌లు'],
    tr: ['Menü', 'Diğer uygulamalar'], ta: ['பட்டி', 'மற்ற செயலிகள்'], vi: ['Menu', 'Ứng dụng khác'], ko: ['메뉴', '다른 앱'],
    tl: ['Menu', 'Iba pang app'], fa: ['منو', 'برنامه‌های دیگر'], ha: ['Menu', 'Sauran manhajoji'],
    sw: ['Menyu', 'Programu nyingine'], jv: ['Menu', 'Aplikasi liyane'], it: ['Menu', 'Altre app'], pa: ['ਮੀਨੂ', 'ਹੋਰ ਐਪਾਂ'],
    gu: ['મેનૂ', 'અન્ય ઍપ્સ'], th: ['เมนู', 'แอปอื่น ๆ'], kn: ['ಮೆನು', 'ಇತರ ಆ್ಯಪ್‌ಗಳು'], bho: ['मेनू', 'दोसर ऐप'],
    am: ['ምናሌ', 'ሌሎች መተግበሪያዎች'], yo: ['Àkójọ', 'Àwọn áàpù mìíràn'], ms: ['Menu', 'Aplikasi lain'], ps: ['مېنو', 'نور اپونه'],
    my: ['မီနူး', 'အခြားအက်ပ်များ'], or: ['ମେନୁ', 'ଅନ୍ୟ ଆପ୍‌ଗୁଡ଼ିକ'], pl: ['Menu', 'Inne aplikacje'],
    ml: ['മെനു', 'മറ്റ് ആപ്പുകൾ'], mai: ['मेनू', 'आन ऐप'], uz: ['Menyu', 'Boshqa ilovalar'], sd: ['مينيو', 'ٻيون ايپس'],
    uk: ['Меню', 'Інші застосунки'], su: ['Menu', 'Aplikasi séjén'], ig: ['Menu', 'Ngwa ndị ọzọ'], ne: ['मेनु', 'अन्य एपहरू'],
    az: ['Menyu', 'Digər tətbiqlər'], zu: ['Imenyu', 'Ezinye izinhlelo zokusebenza'], ceb: ['Menu', 'Ubang mga app'],
    nl: ['Menu', 'Andere apps'], ca: ['Menú', 'Altres apps'], eu: ['Menua', 'Beste aplikazioak'], gl: ['Menú', 'Outras apps'],
    sv: ['Meny', 'Andra appar'], fi: ['Valikko', 'Muut sovellukset'], da: ['Menu', 'Andre apps'], no: ['Meny', 'Andre apper'],
    el: ['Μενού', 'Άλλες εφαρμογές'], cs: ['Nabídka', 'Další aplikace'], hu: ['Menü', 'További appok'],
    ro: ['Meniu', 'Alte aplicații'], he: ['תפריט', 'אפליקציות אחרות']
  };
  const [MENU, OTRAS] = TEXTO[lang] || TEXTO.en;
  const svg = (d, n) => `<svg viewBox="0 0 24 24" width="${n || 22}" height="${n || 22}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICO = {
    rutinas: '<rect x="4" y="3.5" width="16" height="18" rx="2.5"/><path d="M9 2.5h6v3H9z"/><path d="M7.5 11l1.6 1.6 2.6-2.8M14 11.2h3M7.5 16.5l1.6 1.6 2.6-2.8M14 16.7h3"/>',
    practica: '<rect x="3.5" y="4.5" width="17" height="16.5" rx="2.5"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4M8.5 15l2.5 2.5 4.5-4.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    cuaderno: '<path d="M6 3.5h12.5v17H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 3.5v17M12 8.5h3.5M12 12h3.5"/>',
    copia: '<path d="M12 4v10M8 10l4 4 4-4M4.5 15v4.5h15V15"/>'
  };

  const CSS = `
.cab{position:absolute;z-index:50;top:var(--cab-top,10px);inset-inline:max(12px,env(safe-area-inset-left,0px)) max(12px,env(safe-area-inset-right,0px));display:flex;gap:8px;pointer-events:none}
.cab.abierta{z-index:900}
.cab>*{pointer-events:auto}
.cab-b{display:inline-flex;align-items:center;justify-content:center;gap:7px;box-sizing:border-box;height:44px;min-width:44px;padding:0 13px;border:1px solid rgba(255,255,255,.3);
  border-radius:13px;background:rgba(12,12,16,.5);color:#fff;font:inherit;font-size:.95rem;font-weight:700;line-height:1.1;white-space:nowrap;text-decoration:none;cursor:pointer}
.cab-b span{overflow:hidden;text-overflow:ellipsis}
.cab-b svg{flex:none}
.cab-b:hover,.cab-b[aria-expanded="true"]{background:rgba(12,12,16,.78);border-color:rgba(255,255,255,.6)}
.cab-b:focus-visible{outline:3px solid #fff;outline-offset:2px}
.cab .rutinas-arriba,.cab .practica-arriba{flex:0 1 auto;min-width:min-content}
.cab .cab-abrir{padding:0 11px}
.cab .cab-abrir span{display:none}
@media (max-width:599px){.cab .rutinas-arriba,.cab .practica-arriba{padding:0 10px;gap:6px;font-size:.88rem;line-height:1.1;white-space:normal;text-align:start}.cab .cab-b span{overflow:visible}
.cab.apretada{gap:6px}.cab.apretada .rutinas-arriba,.cab.apretada .practica-arriba{padding:0 7px;gap:5px;font-size:.78rem}.cab.apretada .rutinas-arriba svg,.cab.apretada .practica-arriba svg{width:18px;height:18px}}
.cab-abrir{flex:none;margin-inline-start:auto}
@media (min-width:600px){.cab .cab-abrir{padding:0 13px}.cab .cab-abrir span{display:inline}}
.cab-panel{position:absolute;top:52px;inset-inline-end:0;width:min(350px,calc(100vw - 24px));max-height:calc(100vh - 90px);max-height:calc(100dvh - 90px);overflow:auto;overscroll-behavior:contain;
  box-sizing:border-box;padding:10px;border:1px solid rgba(0,0,0,.15);border-radius:16px;background:#FFFDF8;color:#2A211C;color-scheme:light;box-shadow:0 14px 40px rgba(0,0,0,.45);text-align:start;font-size:1rem;line-height:1.25}
.cab-panel[hidden]{display:none}
.cab-panel .cab-fila,.cab-panel .instalar-app{position:static;display:flex;align-items:center;justify-content:flex-start;gap:12px;box-sizing:border-box;width:100%;min-height:48px;margin:0;padding:6px 10px;border:0;border-radius:11px;
  background:none;box-shadow:none;color:inherit;font:inherit;font-weight:600;line-height:1.25;text-align:start;text-decoration:none;cursor:pointer}
.cab-panel .instalar-app[hidden]{display:none}
.cab-panel .cab-fila:hover,.cab-panel .instalar-app:hover,.cab-panel .cab-apps a:hover{background:rgba(42,33,28,.08)}
.cab-panel a:focus-visible,.cab-panel button:focus-visible{outline:3px solid #2A211C;outline-offset:-2px}
.cab-panel .cab-fila svg{flex:none;opacity:.75}
.cab-panel .instalar-app img{width:22px;height:22px;border-radius:6px}
.cab-panel .cab-idioma .idioma{position:relative;inset:auto;z-index:auto;display:block;margin:0 0 4px;border:1.5px solid rgba(42,33,28,.3);border-radius:11px;background:#fff;color:inherit;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;font:inherit}
.cab-panel .cab-idioma .idioma-ico{display:block;position:absolute;inset-inline-start:11px;top:12px;min-height:0;padding:0;border:0;background:none;color:inherit;opacity:.75;pointer-events:none}
.cab-panel .cab-idioma .idioma-ico svg{display:block;width:22px;height:22px}
.cab-panel .cab-idioma .idioma-ico b,.cab-panel .cab-idioma .idioma-ico i{display:none}
.cab-panel .cab-idioma .idioma select{position:static;inset:auto;opacity:1;display:block;box-sizing:border-box;width:100%;height:46px;padding-block:0;padding-inline:44px 10px;border:0;border-radius:11px;background:#fff;color:#2A211C;font:inherit;font-weight:600;font-size:16px;cursor:pointer}
.cab-panel .cab-sesion .sesion{position:static;inset:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;max-width:none;margin:0 0 8px;padding:0;border:0;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;color:inherit;font:inherit}
.cab-panel .cab-sesion .sesion-quien{flex:1;min-width:0;max-width:none;min-height:44px;padding:0 10px;text-align:start;font-weight:600}
.cab-panel .cab-sesion .sesion-btn{min-height:46px;padding:4px 18px;border-radius:11px;font-weight:700;font-size:1rem}
.cab-panel .cab-sesion .sesion:not(.dentro) .sesion-btn{width:100%}
.cab-tit{margin:10px 10px 4px;padding-top:12px;border-top:1px solid rgba(42,33,28,.15);font-size:.88rem;font-weight:700;color:#6B5D52}
.cab-apps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 4px}
.cab-apps a{display:flex;align-items:center;gap:9px;min-height:48px;padding:4px 8px;box-sizing:border-box;border-radius:11px;color:inherit;font-size:.93rem;font-weight:600;line-height:1.15;text-decoration:none;overflow-wrap:anywhere}
.cab-apps img{flex:none;width:30px;height:30px;border-radius:23%}
.cab-legal{display:flex;flex-wrap:wrap;gap:0 16px;margin:8px 10px 0;padding-top:6px;border-top:1px solid rgba(42,33,28,.15);font-size:.9rem}
.cab-legal a{display:inline-flex;align-items:center;min-height:42px;color:#5B4D43}
@media print{.cab{display:none}}`;

  function montar() {
    if (document.querySelector('.cab')) return;
    const est = document.createElement('style');
    est.textContent = CSS;
    document.head.appendChild(est);
    const cab = document.createElement('div');
    cab.className = 'cab';
    cab.setAttribute('translate', 'no');

    function boton(etq, clase, icono, texto) {
      const b = document.createElement(etq);
      b.className = clase;
      b.innerHTML = svg(icono) + '<span></span>';
      b.lastChild.textContent = texto;
      return b;
    }
    const arriba = (clase, ancla, icono, texto, abrir) => {
      const a = boton('a', 'cab-b ' + clase, icono, texto);
      a.href = ancla; a.title = texto; a.setAttribute('aria-label', texto);
      // ya en esa ancla (panel cerrado a mano): volver a abrirlo
      a.addEventListener('click', e => { if (location.hash === ancla && abrir()) e.preventDefault(); });
      return a;
    };
    const rutinas = arriba('rutinas-arriba', '#rutinas', ICO.rutinas, T.rutinas, () => window.Rutina && (Rutina.abrir(), true));
    const practica = arriba('practica-arriba', '#mi-practica', ICO.practica, T.practica, () => window.Diario && (Diario.abrir(), true));
    const abrir = boton('button', 'cab-b cab-abrir', ICO.menu, MENU);
    abrir.type = 'button'; abrir.title = MENU;
    abrir.setAttribute('aria-label', MENU); abrir.setAttribute('aria-expanded', 'false'); abrir.setAttribute('aria-controls', 'menu-app');

    const panel = document.createElement('div');
    panel.className = 'cab-panel'; panel.id = 'menu-app'; panel.hidden = true;
    const sitio = clase => { const d = document.createElement('div'); d.className = clase; panel.append(d); return d; };
    const fila = (ancla, icono, texto) => { const a = boton('a', 'cab-fila', icono, texto); a.href = ancla; panel.append(a); };
    const sesion = sitio('cab-sesion'), idioma = sitio('cab-idioma');
    fila('#cuaderno', ICO.cuaderno, T.cuaderno);
    fila('#copia', ICO.copia, T.copia);
    const instalar = sitio('cab-instalar');
    instalar.setAttribute('translate', 'yes'); sesion.setAttribute('translate', 'yes');      // estos los traduce i18n.js
    sitio('cab-tit').textContent = OTRAS;
    const apps = sitio('cab-apps'), aqui = location.pathname.split('/').filter(Boolean)[0] || '';
    T.apps.filter(a => a.id !== aqui).forEach(a => {
      const e = document.createElement('a'), i = document.createElement('img'), n = document.createElement('span');
      e.href = '/' + a.id + '/';
      i.src = '/' + a.id + '/img/iconos/icono-192.png'; i.alt = ''; i.width = i.height = 30; i.loading = 'lazy'; i.decoding = 'async';
      n.textContent = a.nombre;
      e.append(i, n); apps.append(e);
    });
    const legal = sitio('cab-legal');
    [['#creditos', T.creditos], ['/musica-comun/v1/base/legal.html?lang=' + encodeURIComponent(lang), T.legal]].forEach(([u, t]) => {
      const a = document.createElement('a'); a.href = u; a.textContent = t; legal.append(a);
    });
    cab.append(rutinas, practica, abrir, panel);

    // lo de siempre, a su sitio nuevo
    const sel = document.querySelector('.idioma'), ses = document.querySelector('.sesion'), ins = document.querySelector('.instalar-app');
    if (sel) { cab.style.setProperty('--cab-top', getComputedStyle(sel).top); idioma.append(sel); }
    if (ses) sesion.append(ses);
    if (ins) instalar.append(ins);
    document.body.prepend(cab);
    // los iconos, del color de acento de la app (la línea pequeña sobre el título)
    const kicker = document.querySelector('.hero-texto .kicker');
    if (kicker) [rutinas, practica].forEach(b => { b.firstChild.style.color = getComputedStyle(kicker).color; });

    const abierto = si => { panel.hidden = !si; cab.classList.toggle('abierta', si); abrir.setAttribute('aria-expanded', si ? 'true' : 'false'); };
    abrir.addEventListener('click', () => abierto(panel.hidden));
    panel.addEventListener('click', e => { if (e.target.closest('a,button')) abierto(false); });
    document.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && !abrir.contains(e.target)) abierto(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { abierto(false); abrir.focus(); } });

    const texto = document.querySelector('.hero-texto');
    function hueco() {
      // en pantallas estrechas y en los idiomas de palabras largas, letra más pequeña para que quepan los dos nombres
      cab.classList.remove('apretada');
      cab.classList.toggle('apretada', cab.scrollWidth > cab.clientWidth + 1 || [rutinas, practica].some(b => b.lastChild.offsetHeight > 40));
      if (!texto) return;
      texto.style.paddingTop = '';
      const primero = [...texto.children].find(e => e.offsetHeight);
      if (!primero) return;
      const falta = cab.getBoundingClientRect().bottom + 8 - primero.getBoundingClientRect().top;
      if (falta > 0) texto.style.paddingTop = (parseFloat(getComputedStyle(texto).paddingTop) + falta) + 'px';
    }
    hueco();
    addEventListener('resize', hueco);
    addEventListener('load', hueco, { once: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(hueco);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar, { once: true }); else montar();
})();
