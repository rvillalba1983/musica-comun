/*
 * i18n.js — La web en 30 idiomas sin tocar el resto del código.
 *
 * Elige el idioma (?lang=xx, el guardado, o el del navegador; si no hay, español),
 * carga i18n/<idioma>.js (un diccionario «texto en español» → «traducción») y
 * traduce la página según se va pintando: textos, title, aria-label, placeholder,
 * alt y los avisos de alert/confirm/prompt. El español es el original: con 'es' no hace nada.
 *
 * Claves del diccionario: el texto tal cual (espacios juntados). Si no está, se prueba
 * con plantillas: números → {0}, {1}…; lo que va entre comillas «…» "…" → {q0}…;
 * y se parte por « · » y por el primer «: ».
 *
 * Se carga en <head>, sin async, después de js/config.js de la web (window.MusicaApp).
 * Los diccionarios son de cada web: i18n/<idioma>.js junto a su index.html, con la versión de config.js.
 * (Sin config, como antes: data-web en la etiqueta y diccionarios junto a js/i18n.js.)
 */
(function () {
  'use strict';

  // [código, nombre en su idioma]. Orden: los 50 más hablados del mundo y 12 con mucha afición al flamenco.
  const IDIOMAS = [
    ['es', 'Español'], ['en', 'English'], ['zh', '简体中文'], ['hi', 'हिन्दी'],
    ['ar', 'العربية'], ['fr', 'Français'], ['bn', 'বাংলা'], ['pt', 'Português'],
    ['ru', 'Русский'], ['ur', 'اردو'], ['id', 'Bahasa Indonesia'], ['de', 'Deutsch'],
    ['ja', '日本語'], ['mr', 'मराठी'], ['te', 'తెలుగు'], ['tr', 'Türkçe'],
    ['ta', 'தமிழ்'], ['zh-TW', '繁體中文'], ['vi', 'Tiếng Việt'], ['ko', '한국어'],
    ['tl', 'Filipino'], ['fa', 'فارسی'], ['ha', 'Hausa'], ['sw', 'Kiswahili'],
    ['jv', 'Basa Jawa'], ['it', 'Italiano'], ['pa', 'ਪੰਜਾਬੀ'], ['gu', 'ગુજરાતી'],
    ['th', 'ไทย'], ['kn', 'ಕನ್ನಡ'],
    ['bho', 'भोजपुरी'], ['am', 'አማርኛ'], ['yo', 'Yorùbá'], ['ms', 'Bahasa Melayu'],
    ['ps', 'پښتو'], ['my', 'မြန်မာ'], ['or', 'ଓଡ଼ିଆ'], ['pl', 'Polski'],
    ['ml', 'മലയാളം'], ['mai', 'मैथिली'], ['uz', 'Oʻzbekcha'], ['sd', 'سنڌي'],
    ['uk', 'Українська'], ['su', 'Basa Sunda'], ['ig', 'Igbo'], ['ne', 'नेपाली'],
    ['az', 'Azərbaycanca'], ['zu', 'isiZulu'], ['ceb', 'Cebuano'], ['nl', 'Nederlands'],
    // Y 12 más con mucha afición al flamenco
    ['ca', 'Català'], ['eu', 'Euskara'], ['gl', 'Galego'], ['sv', 'Svenska'],
    ['fi', 'Suomi'], ['da', 'Dansk'], ['no', 'Norsk'], ['el', 'Ελληνικά'],
    ['cs', 'Čeština'], ['hu', 'Magyar'], ['ro', 'Română'], ['he', 'עברית']
  ];
  // Por orden alfabético de su nombre (alfabeto latino primero, luego cada escritura)
  IDIOMAS.sort((a, b) => a[1].localeCompare(b[1], 'es', { sensitivity: 'base' }));
  const RTL = { ar: 1, ur: 1, fa: 1, ps: 1, sd: 1, he: 1 };

  const yo = document.currentScript;
  const App = window.MusicaApp || {};
  const web = App.web || (yo && yo.dataset.web) || 'metronomo';
  const src = (yo && yo.getAttribute('src')) || 'js/i18n.js';
  const base = window.MusicaApp ? '' : src.replace(/js\/i18n\.js.*$/, '');
  const ver = App.version || (src.match(/[?&]v=([^&]+)/) || [])[1] || '1';
  const CLAVE = (App.prefijo || 'metronomo-' + web) + ':idioma';
  const codigos = IDIOMAS.map(i => i[0]);

  function normal(c) {
    if (!c) return null;
    c = String(c).trim();
    const bajo = c.toLowerCase().replace('_', '-');
    if (/^zh-(tw|hk|mo|hant)/.test(bajo)) return 'zh-TW';
    if (/^zh/.test(bajo)) return 'zh';
    if (bajo === 'fil' || /^fil-/.test(bajo)) return 'tl';
    if (bajo === 'pes' || bajo === 'prs') return 'fa';
    if (bajo === 'jw') return 'jv';
    if (bajo === 'iw' || /^iw-/.test(bajo)) return 'he';
    if (/^(nb|nn)(-|$)/.test(bajo)) return 'no';
    const corto = bajo.split('-')[0];
    return codigos.indexOf(corto) >= 0 ? corto : null;
  }

  function elegir() {
    try {
      const q = new URLSearchParams(location.search).get('lang');
      if (normal(q)) { try { localStorage.setItem(CLAVE, normal(q)); } catch (e) {} return normal(q); }
    } catch (e) {}
    try { const g = normal(localStorage.getItem(CLAVE)); if (g) return g; } catch (e) {}
    const nav = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (const l of nav) { const n = normal(l); if (n) return n; }
    return 'es';
  }

  const LANG = elegir();
  const html = document.documentElement;
  html.lang = LANG;
  html.dir = RTL[LANG] ? 'rtl' : 'ltr';
  if (LANG !== 'es') html.classList.add('i18n-otro');
  if (!/^(es|en|fr|pt|de|it|tr|vi|tl|id|jv|sw|ha|pl|nl|ms|uz|yo|ig|su|az|zu|ceb|ca|eu|gl|sv|fi|da|no|cs|hu|ro)$/.test(LANG)) html.classList.add('i18n-no-latino');

  const dic = Object.create(null);
  const registro = /[?&]i18nlog=1/.test(location.search) ? new Set() : null;

  const I18N = window.I18N = {
    lang: LANG, idiomas: IDIOMAS, rtl: !!RTL[LANG],
    add(d) { for (const k in d) dic[k] = d[k]; },
    t: traducir,
    clave: s => plantilla(String(s).replace(/\s+/g, ' ').trim(), true).k,
    fallos: registro
  };

  if (LANG !== 'es') {
    document.write('<script charset="utf-8" src="' + base + 'i18n/' + LANG + '.js?v=' + ver + '"><\/script>');
  }

  // ---------- traducción de un texto ----------
  const LETRAS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/;

  function buscar(k) {
    const v = dic[k];
    return typeof v === 'string' ? v : null;
  }

  // Nombres de palos/estilos: en las frases pasan a {p0}, {p1}… (y se traducen aparte si toca)
  let reNombres = null;
  function nombres() {
    if (reNombres !== null) return reNombres;
    const M = window.FlamencoMarcajes;
    if (!M || !M.info) return null;
    const lista = new Set();
    Object.keys(M.info).forEach(k => { const n = M.info[k] && M.info[k].nombre; if (n && n.length > 2) lista.add(n); });
    const esc = [...lista].sort((x, y) => y.length - x.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    reNombres = esc.length ? new RegExp('(?<![\\p{L}{])(' + esc.join('|') + ')(?![\\p{L}}])', 'gu') : false;
    return reNombres;
  }

  // Texto → clave de plantilla. conNombres: también los nombres de palo.
  function plantilla(s, conNombres) {
    const nums = [], qs = [], ps = [];
    let k = s.replace(/«([^»]*)»|"([^"<>=]*)"|“([^”]*)”/g, (m, a, b, c) => {
      const i = qs.push(a != null ? a : (b != null ? b : c)) - 1;
      return m[0] + '{q' + i + '}' + m[m.length - 1];
    });
    k = k.replace(/(^|[^\w{-])(\d+(?:[.,]\d+)?)(?![\w}])/g, (m, a, n) => a + '{' + (nums.push(n) - 1) + '}');
    if (conNombres) {
      const re = nombres();
      if (re) k = k.replace(re, n => '{p' + (ps.push(n) - 1) + '}');
    }
    return { k, nums, qs, ps };
  }

  function rellenar(r, p) {
    return r.replace(/\{(\d+)\}/g, (m, i) => p.nums[+i] != null ? p.nums[+i] : m)
            .replace(/\{q(\d+)\}/g, (m, i) => p.qs[+i] != null ? p.qs[+i] : m)
            .replace(/\{p(\d+)\}/g, (m, i) => p.ps[+i] != null ? (buscar(p.ps[+i]) || p.ps[+i]) : m);
  }

  function nucleo(s, prof) {
    let r = buscar(s);
    if (r != null) return r;
    for (const conNombres of [false, true]) {
      const p = plantilla(s, conNombres);
      if (p.k !== s) { r = buscar(p.k); if (r != null) return rellenar(r, p); }
    }
    if (prof > 2) return null;
    // Trozos separados por « · »
    if (s.indexOf(' · ') > 0) {
      let alguno = false;
      const partes = s.split(' · ').map(p => { const t = nucleo(p, prof + 1); if (t != null) alguno = true; return t != null ? t : p; });
      if (alguno) return partes.join(' · ');
    }
    // «Algo: resto»
    const dp = s.indexOf(': ');
    if (dp > 0 && s.indexOf('<') < 0) {
      const a = nucleo(s.slice(0, dp + 1), prof + 1) || nucleo(s.slice(0, dp), prof + 1);
      if (a != null) {
        const resto = s.slice(dp + 2);
        const b = nucleo(resto, prof + 1);
        return (/[:：]$/.test(a) ? a : a + ':') + ' ' + (b != null ? b : resto);
      }
    }
    return null;
  }

  function traducir(texto) {
    if (LANG === 'es' || texto == null) return texto;
    const s = String(texto);
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const cuerpo = m[2].replace(/\s+/g, ' ');
    if (!cuerpo || !LETRAS.test(cuerpo)) return s;
    const r = nucleo(cuerpo, 0);
    if (r == null) { if (registro) registro.add(cuerpo); return s; }
    return m[1] + r + m[3];
  }

  if (LANG === 'es') { ponerSelector(); return; }

  // ---------- avisos del navegador ----------
  const _alert = window.alert, _confirm = window.confirm, _prompt = window.prompt;
  window.alert = function (msg) { return _alert.call(window, traducir(msg)); };
  window.confirm = function (msg) { return _confirm.call(window, traducir(msg)); };
  window.prompt = function (msg, def) { return _prompt.call(window, traducir(msg), def); };

  // ---------- la página ----------
  const ATRIBUTOS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description'];
  const SALTAR = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, CODE: 1 };
  const BLOQUES = { P: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, DT: 1, DD: 1, SMALL: 1, FIGCAPTION: 1 };
  const EN_LINEA = { B: 1, I: 1, EM: 1, STRONG: 1, KBD: 1, BR: 1, U: 1, MARK: 1, SUB: 1, SUP: 1, ABBR: 1 };
  const hecho = new WeakMap();   // nodo → texto que pusimos nosotros

  function noTocar(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SALTAR[e.tagName] || e.getAttribute('translate') === 'no' || e.isContentEditable) return true;
    }
    return false;
  }

  // Párrafo con <b>, <em>… dentro: se traduce entero para que la frase tenga sentido.
  function esBloque(el) {
    if (!BLOQUES[el.tagName] || !el.firstElementChild) return false;
    const todos = el.getElementsByTagName('*');
    for (let i = 0; i < todos.length; i++) {
      const c = todos[i];
      if (!EN_LINEA[c.tagName] || c.id || c.attributes.length > 1 || (c.attributes.length === 1 && c.attributes[0].name !== 'class')) return false;
    }
    return true;
  }

  function bloque(el) {
    const ahora = el.innerHTML;
    if (hecho.get(el) === ahora) return;
    const k = ahora.replace(/\s+/g, ' ').trim();
    const r = nucleo(k, 3);
    if (r == null) {
      if (registro && LETRAS.test(el.textContent)) registro.add(k);
      // Sin frase entera: al menos cada trozo
      hecho.set(el, ahora);
      textos(el);
      return;
    }
    el.innerHTML = r;
    hecho.set(el, el.innerHTML);
  }

  function texto(n) {
    const v = n.nodeValue;
    if (hecho.get(n) === v) return;
    const p = n.parentElement;
    if (!p || noTocar(p)) return;
    const t = traducir(v);
    hecho.set(n, t);
    if (t !== v) n.nodeValue = t;
  }

  function atributos(el) {
    for (const a of ATRIBUTOS) {
      if (!el.hasAttribute(a)) continue;
      const v = el.getAttribute(a);
      const marca = 'i18n:' + a;
      if (el[marca] === v) continue;
      const t = traducir(v);
      el[marca] = t;
      if (t !== v) el.setAttribute(a, t);
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
      if (el['i18n:value'] !== el.value) { const t = traducir(el.value); el['i18n:value'] = t; el.value = t; }
    }
  }

  function textos(el) {
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) texto(c);
      else if (c.nodeType === 1) recorrer(c);
    }
  }

  function recorrer(el) {
    if (el.nodeType === 3) { texto(el); return; }
    if (el.nodeType !== 1 || SALTAR[el.tagName]) return;
    if (el.getAttribute('translate') === 'no') return;
    atributos(el);
    if (esBloque(el) && !noTocar(el)) { bloque(el); el.querySelectorAll('*').forEach(atributos); return; }
    textos(el);
  }

  function blq(n) {
    for (let e = n && n.nodeType === 1 ? n : n && n.parentElement; e; e = e.parentElement) {
      if (BLOQUES[e.tagName]) return esBloque(e) ? e : null;
    }
    return null;
  }

  const obs = new MutationObserver(lista => {
    for (const m of lista) {
      if (m.type === 'characterData') {
        const b = blq(m.target);
        if (b) { if (!noTocar(b)) bloque(b); } else texto(m.target);
      } else if (m.type === 'attributes') {
        if (m.target.nodeType === 1 && !noTocar(m.target)) atributos(m.target);
      } else {
        const b = blq(m.target);
        if (b && !noTocar(b)) { bloque(b); continue; }
        m.addedNodes.forEach(n => {
          if (n.nodeType === 3) { texto(n); return; }
          if (n.nodeType === 1 && !noTocar(n.parentElement || n)) recorrer(n);
        });
      }
    }
  });

  function empezar() {
    if (!Object.keys(dic).length && !registro) return;   // sin diccionario: se queda en español
    document.title = traducir(document.title);
    const d = document.querySelector('meta[name="description"]');
    if (d) d.content = traducir(d.content);
    recorrer(document.body);
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
  }
  ponerSelector();
  if (document.body) empezar(); else document.addEventListener('DOMContentLoaded', empezar, { once: true });

  // ---------- selector de idioma ----------
  function ponerSelector() {
    function poner() {
      if (document.getElementById('idioma')) return;
      const caja = document.createElement('div');
      caja.className = 'idioma';
      caja.setAttribute('translate', 'no');
      const sel = document.createElement('select');
      sel.id = 'idioma';
      sel.setAttribute('aria-label', 'Idioma · Language');
      for (const [c, n] of IDIOMAS) {
        const o = document.createElement('option');
        o.value = c; o.textContent = n; o.lang = c;
        if (c === LANG) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        try { localStorage.setItem(CLAVE, sel.value); } catch (e) {}
        const u = new URL(location.href);
        u.searchParams.delete('lang');
        location.replace(u.toString());
      });
      const ico = document.createElement('span');
      ico.className = 'idioma-ico'; ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9S9.4 5.5 12 3z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><b></b><i>▾</i>';
      ico.querySelector('b').textContent = LANG === 'zh-TW' ? '繁' : LANG === 'zh' ? '中' : LANG.toUpperCase();
      caja.appendChild(ico);
      caja.appendChild(sel);
      document.body.insertBefore(caja, document.body.firstChild);
    }
    if (document.body) poner(); else document.addEventListener('DOMContentLoaded', poner, { once: true });
  }
})();
