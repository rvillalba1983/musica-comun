/*
 * acordes.js — Nivel 2 «utilidades» (necesita nucleo.js y sintes.js): leer, transportar y hacer sonar acordes y cifrados.
 * Lo usan Directo y Aprende.
 *
 * Acordes.leer('Am7/G')            -> {raiz, bemol, calidad, bajo, bajoBemol} o null (C D E… y Do Re Mi…)
 * Acordes.escribir(a, n)          -> el acorde subido n semitonos, en la notación elegida (Musica.notas)
 * Acordes.notas(a)                 -> notas MIDI para hacerlo sonar (bajo + voces)
 * Acordes.tocar(texto, {t})        -> rasgueo: guitarra española si nylon.js está cargado; si no, la cuerda de Sintes
 * Acordes.lineas(cifrado)          -> [{tipo:'acordes'|'letra'|'tab'|'seccion'|'vacia'|'nota', ...}]
 * Acordes.html(cifrado, n, {tonica, menor, ver}) -> HTML del cifrado transportado n semitonos, con los acordes pulsables.
 *                                     ver: 'letra' (sin acordes) o 'acordes' (partes y acordes, sin letra)
 *                                     yo: tu nombre, si la letra dice quién canta: tus frases salen con la clase «mia» y las demás «ajena»
 * Acordes.voces(cifrado)           -> los nombres de quienes cantan («@Ana» en una línea aparte, o «@Ana: letra»)
 * Acordes.transportarTexto(t, n)   -> el texto con todos los acordes subidos n semitonos (mismas columnas)
 * Acordes.tono(pc, menor)          -> HTML «<b>La</b> <span>menor</span>»
 * Formatos: acordes encima de la letra (líneas solo de acordes, o con texto delante: «Intro: Am G») y ChordPro ([Am]letra, {title: …}, {soc}…).
 */
window.Acordes = (function () {
  'use strict';
  const M = window.Musica;

  const LAT = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
  const ANG = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const CALIDAD = /^(?:maj|min|mi|m|M|dim|aug|sus|add|no|alt|Δ|º|°|ø|\+|-|\d|\(|\)|[#b♯♭]|,)*$/;
  const RAIZ = /^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])([#♯b♭]?)(.*)$/;

  function raiz(s) {
    const m = s.match(RAIZ);
    if (!m) return null;
    let pc = m[1].length === 1 ? ANG[m[1]] : LAT[m[1].toLowerCase()];
    const alt = m[2];
    if (alt === '#' || alt === '♯') pc++; else if (alt === 'b' || alt === '♭') pc--;
    return { pc: (pc + 12) % 12, bemol: alt === 'b' || alt === '♭', resto: m[3] };
  }

  function leer(txt) {
    if (!txt) return null;
    let s = String(txt).trim();
    if (!s || s.length > 16) return null;
    let bajo = null;
    const barra = s.lastIndexOf('/');
    if (barra > 0) {
      const b = raiz(s.slice(barra + 1));
      if (b && b.resto === '') { bajo = b; s = s.slice(0, barra); }
    }
    const r = raiz(s);
    if (!r) return null;
    // «Mi» + «m» = Mim; «Sol» seguido de letras que no son de acorde = palabra («Soledad»)
    if (!CALIDAD.test(r.resto)) return null;
    // la raíz «B» o «b» sola puede ser «Si bemol»: B♭ se lee arriba; aquí «Bb» ya es pc 10
    return { raiz: r.pc, bemol: r.bemol, calidad: r.resto, bajo: bajo ? bajo.pc : null, bajoBemol: bajo ? bajo.bemol : false };
  }

  // ¿Bemoles o sostenidos? Según la tonalidad: Fa, Si♭, Mi♭, La♭, Re♭ mayor y Re, Sol, Do, Fa, Si♭, Mi♭ menor van con bemoles.
  const BEMOL_MAYOR = [5, 10, 3, 8, 1], BEMOL_MENOR = [2, 7, 0, 5, 10, 3];
  function esMenor(q) { return /^(m(?!aj)|min|-)/.test(q || ''); }
  function bemolDe(pc, menor) { return (menor ? BEMOL_MENOR : BEMOL_MAYOR).indexOf(((pc % 12) + 12) % 12) >= 0; }
  function nota(pc, bemol) { return M.notas.clase(pc, bemol).replace('♯', '#').replace('♭', 'b'); }

  // bemol: el de la tonalidad (true/false); si no se da, el del propio acorde
  function escribir(a, n, bemol) {
    n = n || 0;
    const pc = (a.raiz + n + 120) % 12;
    if (bemol == null) bemol = bemolDe(pc, esMenor(a.calidad));
    let s = nota(pc, bemol) + a.calidad;
    if (a.bajo != null) s += '/' + nota((a.bajo + n + 120) % 12, bemol);
    return s;
  }
  // Tonalidad de un cifrado: la del primer acorde (o la que se diga), ya subida n semitonos
  function bemolTexto(txt, n, pc, menor) {
    if (pc != null && pc !== '') return bemolDe(Number(pc) + (n || 0), menor);
    const a = acordesDe(txt)[0];
    return a ? bemolDe(a.raiz + (n || 0), esMenor(a.calidad)) : false;
  }

  // ---------- notas del acorde ----------
  function intervalos(q) {
    q = q || '';
    let t;
    const menor = /^(m(?!aj)|min|mi(?!$)|-)/.test(q) && !/^maj/.test(q);
    if (/^(dim|º|°)/.test(q)) t = [0, 3, 6];
    else if (/^ø/.test(q)) t = [0, 3, 6, 10];
    else if (/^(aug|\+)/.test(q)) t = [0, 4, 8];
    else t = menor ? [0, 3, 7] : [0, 4, 7];
    if (/sus2/.test(q)) t = [0, 2, 7];
    else if (/sus/.test(q)) t = [0, 5, 7];
    if (/(b5|-5)/.test(q)) t[2] = 6;
    if (/(#5|\+5)/.test(q)) t[2] = 8;
    const s = q.replace(/add\d+/, '');
    if (/(maj|M|Δ)(7|9|11|13)/.test(s)) t.push(11);
    else if (/(dim|º|°)7/.test(s)) t.push(9);
    else if (/(7|9|11|13)/.test(s) && !/^(6|69)/.test(s.replace(/^(m|min|-)/, ''))) t.push(10);
    if (/6/.test(s) && !/(b6|#11|13)/.test(s)) t.push(9);
    if (/(9|add9|add2)/.test(q)) t.push(14);
    if (/b9/.test(q)) t[t.length - 1] = 13;
    if (/11/.test(s)) t.push(17);
    if (/13/.test(s)) t.push(21);
    return t;
  }
  function notas(a, n) {
    n = n || 0;
    const r = (a.raiz + n + 120) % 12;
    const b = a.bajo != null ? (a.bajo + n + 120) % 12 : r;
    const grave = 40 + ((b - 4 + 12) % 12);           // entre Mi2 y Re#3
    const base = 52 + ((r - 4 + 12) % 12);            // entre Mi3 y Re#4
    const out = [grave];
    intervalos(a.calidad).forEach(i => out.push(base + i));
    out.push(base + 12);
    return out.filter((x, i, l) => l.indexOf(x) === i).sort((x, y) => x - y);
  }
  function tocar(txt, o) {
    o = o || {};
    const a = typeof txt === 'string' ? leer(txt) : txt;
    if (!a || !(window.Sintes || window.Nylon)) return false;
    const ctx = M.ctx();
    const t0 = o.t || ctx.currentTime + 0.02;
    // con nylon.js cargado suena una guitarra española de verdad; si no, la cuerda sintética de Sintes
    notas(a, o.n).forEach((m, i) => window.Nylon
      ? Nylon.pulsar(m, { t: t0 + i * 0.024, vol: (o.vol || 0.32) * 1.1, dur: o.dur || 2.4 })
      : Sintes.pulsar(M.notas.frec(m, 440), { t: t0 + i * 0.024, vol: o.vol || 0.32, dur: o.dur || 2.4, brillo: 0.55 }));
    return true;
  }

  // ---------- cifrados ----------
  const RELLENO = /^(\||\|\||:\|\|?|\|\|?:|-+|\/|%|\.+|…|x\d+|\(x\d+\)|\d+x|N\.?C\.?|\(|\))$/i;
  const SECCION = /^\s*\[?\s*(intro|introducci[oó]n|verso|estrofa|estribillo|coro|puente|solo|final|outro|verse|chorus|bridge|pre-?coro|pre-?chorus|pre-?estribillo|interludio|instrumental|falseta|remate|salida|cierre|letra|tag|coda|riff)\b[^\]]*\]?\s*:?\s*$/i;

  function esLineaDeAcordes(l) {
    const ts = l.trim().split(/\s+/).filter(Boolean);
    if (!ts.length) return false;
    let n = 0;
    for (const t of ts) {
      const limpio = t.replace(/^\(|\)$/g, '');
      if (leer(t) || leer(limpio)) n++;
      else if (!RELLENO.test(t)) return false;
    }
    return n > 0;
  }

  // Acordes con texto delante: «Intro: Am G F» o «Break x2 | Am | G |». Devuelve la columna donde empiezan los acordes, o 0.
  // Un «Parte: B» suelto no cuenta: es el nombre de la parte, no un acorde.
  function trasTexto(l) {
    if (/\[[^\]]+\]/.test(l)) return 0;
    const dos = l.match(/^[^|:]*[^\s|:][^|:]*:\s+(?=\S)/);
    if (dos) {
      const resto = l.slice(dos[0].length).trim();
      if (esLineaDeAcordes(resto) && !/^[A-D]$/.test(resto)) return dos[0].length;
    }
    const barra = l.indexOf('|');
    return barra > 0 && l.slice(barra).split(/\s+/).some(t => leer(t)) ? barra : 0;
  }

  const TAB = /^\s*[A-Ga-g]?[#b♯♭]?\s*\|[-\d|hpbrx~()\/\\. ]*-{2}[-\d|hpbrx~()\/\\. ]*$/i;   // un renglón de tablatura: e|--3--0--|
  // Quién canta: «@Ana» en su propia línea vale hasta la siguiente «@» o la siguiente parte; «@Ana: letra», solo esa línea.
  // Varios a la vez: «@Ana + Luis». «@» a solas: ya no canta nadie en concreto. Cada línea sale con voz: 'Ana + Luis'.
  const VOZ = /^\s*@\s*([^:@]{0,60}?)\s*(?::\s*(.*))?$/;
  const TODOS = /^(todos|todas|coro|coros|all|everyone|tutti|choir|chorus)$/;
  const claveVoz = v => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const quienes = v => String(v || '').split(/\s*[+,&\/]\s*|\s+y\s+/).map(x => x.trim()).filter(Boolean);
  const esMia = (v, yo) => quienes(v).some(x => claveVoz(x) === claveVoz(yo) || TODOS.test(claveVoz(x)));
  function lineas(txt) {
    const out = [];
    let voz = '';
    const poner = l => {
      const antes = out.length;
      unaLinea(l, out);
      for (let i = antes; i < out.length; i++) {
        if (out[i].tipo === 'seccion') voz = '';
        else if (voz && (out[i].tipo === 'letra' || out[i].tipo === 'acordes')) out[i].voz = voz;
      }
    };
    String(txt || '').replace(/\r/g, '').split('\n').forEach(l => {
      const v = l.match(VOZ);
      if (!v) { poner(l); return; }
      const de = quienes(v[1]).join(' + ');
      // los acordes de justo encima son de la frase que empieza aquí
      const ult = out[out.length - 1];
      if (ult && ult.tipo === 'acordes' && !ult.desde) { if (de) ult.voz = de; else delete ult.voz; }
      if (v[2]) { const antes = voz; voz = de; poner(v[2]); voz = antes; } else voz = de;
    });
    // quitar vacías del principio y del final
    while (out.length && out[0].tipo === 'vacia') out.shift();
    while (out.length && out[out.length - 1].tipo === 'vacia') out.pop();
    return out;
  }
  // los nombres que salen en una letra, sin repetir y por orden (sin «todos»)
  function voces(txt) {
    const m = new Map();
    lineas(txt).forEach(l => quienes(l.voz).forEach(x => { const k = claveVoz(x); if (!TODOS.test(k) && !m.has(k)) m.set(k, x); }));
    return [...m.values()];
  }
  function unaLinea(l, out) {
    const dir = l.match(/^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i);
    if (dir) {
      const k = dir[1].toLowerCase(), v = dir[2] || '';
      if (k === 'soc' || k === 'start_of_chorus') out.push({ tipo: 'seccion', texto: v || 'Estribillo' });
      else if (k === 'sov' || k === 'start_of_verse') out.push({ tipo: 'seccion', texto: v || 'Estrofa' });
      else if (k === 'sob' || k === 'start_of_bridge') out.push({ tipo: 'seccion', texto: v || 'Puente' });
      else if (k === 'c' || k === 'comment' || k === 'ci' || k === 'comment_italic' || k === 'cb') out.push({ tipo: 'nota', texto: v });
      return;            // {title}, {key}, {eoc}… no se pintan
    }
    if (!l.trim()) { out.push({ tipo: 'vacia' }); return; }
    const desde = !TAB.test(l) && !esLineaDeAcordes(l) ? trasTexto(l) : 0;
    if (desde) { out.push({ tipo: 'acordes', texto: l.replace(/\s+$/, ''), desde }); return; }
    if (SECCION.test(l) && l.trim().split(/\s+/).length <= 4) { out.push({ tipo: 'seccion', texto: l.trim().replace(/^\[|\]?\s*:?\s*$|\]$/g, '') }); return; }
    if (TAB.test(l)) { out.push({ tipo: 'tab', texto: l.replace(/\s+$/, '') }); return; }
    if (esLineaDeAcordes(l)) { out.push({ tipo: 'acordes', texto: l.replace(/\s+$/, '') }); return; }
    if (/\[[^\]]+\]/.test(l)) {
      const seg = [];
      const re = /\[([^\]]+)\]/g;
      let m, ult = 0, acorde = null;
      while ((m = re.exec(l))) {
        if (m.index > ult || acorde !== null) seg.push({ acorde, texto: l.slice(ult, m.index) });
        acorde = m[1]; ult = re.lastIndex;
      }
      seg.push({ acorde, texto: l.slice(ult) });
      out.push({ tipo: 'letra', segmentos: seg.filter(s => s.acorde !== null || s.texto) });
      return;
    }
    out.push({ tipo: 'letra', segmentos: [{ acorde: null, texto: l }] });
  }

  // Sube los acordes de una línea de acordes manteniendo las columnas (si uno crece, empuja al siguiente)
  // desde: hasta esa columna es texto y se deja como está
  function lineaTranspuesta(l, n, comoTexto, bm, desde) {
    desde = desde || 0;
    let out = l.slice(0, desde).replace(/\s+$/, '');
    if (out && !comoTexto) out = '\u0002' + out + '\u0003';
    const partes = [];
    l.slice(desde).replace(/\S+/g, (t, i) => { partes.push([t, i + desde]); return t; });
    partes.forEach(([t, i]) => {
      const pre = t.match(/^\(/) ? '(' : '', post = t.match(/\)$/) && !leer(t) ? ')' : '';
      const nucleo = t.slice(pre.length, t.length - post.length);
      const a = leer(t) ? leer(t) : leer(nucleo);
      let nuevo = t;
      if (a) nuevo = leer(t) ? escribir(a, n, bm) : pre + escribir(a, n, bm) + post;
      const col = Math.max(i, out.length ? out.length + 1 : 0);
      out += ' '.repeat(col - out.length);
      out += comoTexto ? nuevo : '\u0000' + nuevo + '\u0001';
    });
    return out;
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // solo la letra (para quien canta) o solo las partes y los acordes (bajo, viento…)
  function soloVer(ls, ver) {
    const out = [];
    ls.forEach(l => {
      if (ver === 'letra') {
        if (l.tipo === 'acordes' || l.tipo === 'tab') return;
        if (l.tipo === 'letra') l = { tipo: 'letra', voz: l.voz, segmentos: [{ acorde: null, texto: l.segmentos.map(s => s.texto).join('') }] };
        if (l.tipo === 'letra' && !l.segmentos[0].texto.trim()) return;
      } else if (l.tipo === 'letra') {
        const a = l.segmentos.map(s => s.acorde).filter(Boolean);
        if (!a.length) return;
        l = { tipo: 'acordes', texto: a.join('  ') };
      }
      if (ver === 'acordes' && l.tipo === 'acordes' && !l.desde) l = { tipo: 'acordes', texto: l.texto.trim().replace(/\s{2,}/g, '  ') };
      if (l.tipo === 'vacia' && (!out.length || out[out.length - 1].tipo === 'vacia')) return;
      out.push(l);
    });
    return out;
  }

  // o: {tonica, menor} de la canción, para escribir con bemoles o sostenidos; ver: 'letra' | 'acordes';
  // yo: tu nombre en las marcas de quién canta (tus frases llevan la clase «mia» y las demás «ajena»)
  // Con marcas: <div class="l quien voz-N"> con el nombre al cambiar, y voz-N (0-5) en sus líneas.
  function html(txt, n, o) {
    n = n || 0; o = o || {};
    const bm = bemolTexto(txt, n, o.tonica, o.menor);
    const ac = (t) => { const a = leer(t); return a ? `<b class="ac" data-ac="${esc(escribir(a, n, bm))}">${esc(escribir(a, n, bm))}</b>` : `<b class="ac otro">${esc(t)}</b>`; };
    const ls = lineas(txt), color = new Map(), mias = !!o.yo && ls.some(l => l.voz && quienes(l.voz).some(x => claveVoz(x) === claveVoz(o.yo)));
    ls.forEach(l => { const k = claveVoz(l.voz); if (k && !color.has(k)) color.set(k, color.size % 6); });
    let antes = '';
    return (o.ver === 'letra' || o.ver === 'acordes' ? soloVer(ls, o.ver) : ls).map((l, i, todas) => {
      const h = unDiv(l, i, todas);
      if (o.ver === 'acordes' || l.tipo === 'vacia' || l.tipo === 'nota' || l.tipo === 'tab') return h;
      const k = claveVoz(l.voz), cl = k ? ` con-voz voz-${color.get(k)}${mias ? (esMia(l.voz, o.yo) ? ' mia' : ' ajena') : ''}` : '';
      const quien = k && k !== antes ? `<div class="l quien${cl}">${esc(l.voz)}</div>` : '';
      antes = k;
      return quien + (k ? h.replace('<div class="l', '<div class="l' + cl) : h);
    }).join('');
    function unDiv(l, i, todas) {
      if (l.tipo === 'vacia') return '<div class="l vacia"></div>';
      if (l.tipo === 'seccion') return `<div class="l seccion">${esc(l.texto)}</div>`;
      if (l.tipo === 'nota') return `<div class="l nota-l">${esc(l.texto)}</div>`;
      if (l.tipo === 'tab') return `<div class="l tab" dir="ltr">${esc(l.texto)}</div>`;
      if (l.tipo === 'acordes') {
        const t = esc(lineaTranspuesta(l.texto, n, false, bm, l.desde)).replace(/\u0002([^\u0003]*)\u0003/, '<span class="relleno">$1</span>').replace(/\u0000([^\u0001]*)\u0001/g, (_, a) => {
          const p = a.match(/^(\(?)(.*?)(\)?)$/);
          const x = leer(a) ? a : p[2];
          return leer(x) ? (a === x ? `<b class="ac" data-ac="${x}">${x}</b>` : `${p[1]}<b class="ac" data-ac="${x}">${x}</b>${p[3]}`) : `<span class="relleno">${a}</span>`;
        });
        return `<div class="l acordes${todas[i + 1] && todas[i + 1].tipo === 'tab' ? ' sobre-tab' : ''}">${t}</div>`;
      }
      const conAcordes = l.segmentos.some(s => s.acorde);
      if (!conAcordes) return `<div class="l letra">${esc(l.segmentos[0].texto)}</div>`;
      return '<div class="l letra con">' + l.segmentos.map(s =>
        `<span class="seg">${s.acorde ? ac(s.acorde) : '<b class="ac vacio"></b>'}<span class="txt">${esc(s.texto) || '&nbsp;'}</span></span>`).join('') + '</div>';
    }
  }

  function transportarTexto(txt, n, o) {
    o = o || {};
    const bm = o.bm != null ? o.bm : bemolTexto(txt, n, o.tonica, o.menor);
    return String(txt || '').replace(/\r/g, '').split('\n').map(l => {
      if (/^\s*\{.*\}\s*$/.test(l)) {
        return l.replace(/^(\s*\{\s*key\s*:\s*)(.*?)(\s*\}\s*)$/i, (m, a, k, b) => { const x = leer(k); return x ? a + escribir(x, n, bm) + b : m; });
      }
      if (TAB.test(l)) return l;
      const v = l.match(VOZ);
      if (v) return v[2] ? l.slice(0, l.length - v[2].length) + transportarTexto(v[2], n, { bm }) : l;
      if (esLineaDeAcordes(l)) return lineaTranspuesta(l, n, true, bm);
      const desde = trasTexto(l);
      if (desde) return lineaTranspuesta(l, n, true, bm, desde);
      return l.replace(/\[([^\]]+)\]/g, (m, a) => { const x = leer(a); return x ? '[' + escribir(x, n, bm) + ']' : m; });
    }).join('\n');
  }

  function acordesDe(txt) {
    const set = [];
    lineas(txt).forEach(l => {
      if (l.tipo === 'acordes') l.texto.slice(l.desde || 0).split(/\s+/).forEach(t => { const a = leer(t) || leer(t.replace(/^\(|\)$/g, '')); if (a) set.push(a); });
      else if (l.tipo === 'letra') l.segmentos.forEach(s => { const a = s.acorde && leer(s.acorde); if (a) set.push(a); });
    });
    return set;
  }

  // Nota de la tonalidad: HTML con el nombre (sin traducir) y «mayor»/«menor»
  function tono(pc, menor, n) {
    if (pc == null || pc === '') return '';
    const p = (Number(pc) + (n || 0) + 120) % 12;
    return `<b translate="no">${M.notas.clase(p, bemolDe(p, menor))}</b> <span>${menor ? 'menor' : 'mayor'}</span>`;
  }
  function nombreNota(pc, bemol) { pc = ((pc % 12) + 12) % 12; return M.notas.clase(pc, bemol == null ? bemolDe(pc, false) : bemol); }

  return { leer, escribir, bemolDe, esMenor, notas, tocar, lineas, voces, html, transportarTexto, acordesDe, tono, nombreNota, intervalos, esLineaDeAcordes };
})();
