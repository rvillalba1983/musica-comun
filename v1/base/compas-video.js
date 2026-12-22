/*
 * compas-video.js — El compás, «En círculo» o «En fila», dibujado arriba a la izquierda sobre un vídeo (nivel 1). Lo carga quien lo usa: grabar.js de los metrónomos, para
 * enseñarlo sobre la cámara, y grabacion.js, al montar el vídeo.
 *
 * window.CompasVideo:
 *   pintar(ctx, w, h, datos, m, e)   m: número de marcaje en datos.marcajes; e: {paso, compas} de lo que suena, o null (nada encendido)
 *   crear(datos) -> fn(ctx, w, h, t)   lo mismo, según el segundo t del sonido
 *
 * datos (se guarda con la imagen, sin funciones):
 *   estilo    {fondo, letra, celda, linea, tinta, suave, azul, almagra, ocre, ocre2, cal, borde, polvo, verde, teja, numeros}
 *   vista     'circulo' (de serie) o 'fila'
 *   compas    la palabra «Compás» en el idioma de quien graba
 *   marcajes  [{titulo, pulsos, sub, acentos, etiquetas, filas: [[instrumento, [fuerzas]]]}]
 *   golpes    [[t, marcaje, paso, compas, dura]] por orden; paso -1: compás callado (nada encendido)
 */
(function () {
  'use strict';
  if (window.CompasVideo) return;

  // Partes del lado corto de la imagen: así sale igual en vertical y en horizontal
  const MARGEN = 0.025, LADO = 0.46, ANCHO = 0.72;

  // El mismo dibujo que la vista en círculo de los metrónomos (circulo.js), en 340 de lado y siempre arriba a la izquierda
  function circulo(c, W, H, d, im, e) {
    const m = d.marcajes[im];
    if (!m) return;
    const S = Object.assign({ cal: '#faf5ea', borde: '#e8d9be', polvo: '#77604f', verde: '#2e6a4c', teja: '#b9643a' }, d.estilo);
    const total = m.pulsos * m.sub, R = 140, muchos = m.pulsos > 6, lado = Math.min(W, H) * LADO, margen = Math.min(W, H) * MARGEN, vuelta = 2 * Math.PI;
    const ang = i => i / total * vuelta - Math.PI / 2, px = (i, r) => r * Math.cos(ang(i)), py = (i, r) => r * Math.sin(ang(i));
    const nombre = i => (m.etiquetas ? m.etiquetas[i] : i + 1), acento = i => (m.acentos || [1]).includes(nombre(i));
    const pulso = e ? Math.floor(e.paso / m.sub) : -1;
    const bola = (x, y, r, relleno, borde, grosor) => {
      c.beginPath(); c.arc(x, y, r, 0, vuelta);
      if (relleno) { c.fillStyle = relleno; c.fill(); }
      if (borde) { c.strokeStyle = borde; c.lineWidth = grosor; c.stroke(); }
    };
    const texto = (t, x, y, tam, color, fuente) => { c.fillStyle = color; c.font = '700 ' + tam + 'px ' + fuente; c.fillText(t, x, y); };
    c.save();
    c.translate(margen + lado / 2, margen + lado / 2); c.scale(lado / 340, lado / 340);
    c.direction = 'ltr'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.globalAlpha = 0.9; bola(0, 0, R + 28, '#fff'); bola(0, 0, R - 24, S.cal, S.borde, 1); c.globalAlpha = 1;

    // un anillo por instrumento, con un punto por golpe
    const n = m.filas.length, fuera = R - 40, sep = n > 1 ? Math.min(20, (fuera - 50) / (n - 1)) : 0, colores = [S.azul, S.verde, S.teja, S.ocre];
    m.filas.forEach((f, k) => {
      const r = fuera - k * sep;
      c.setLineDash([2, 4]); bola(0, 0, r, null, S.borde, 1); c.setLineDash([]);
      f[1].forEach((v, i) => {
        if (!(v > 0)) return;
        const si = e && i === e.paso;
        c.globalAlpha = si ? 1 : 0.3 + Math.min(1, v) * 0.7;
        bola(px(i, r), py(i, r), 2.5 + v * 3.5 + (si ? 1.5 : 0), si ? S.almagra : colores[k % 4]);
      });
      c.globalAlpha = 1;
    });

    // los acentos, unidos
    const ac = [];
    for (let i = 0; i < m.pulsos; i++) if (acento(i)) ac.push(i * m.sub);
    if (ac.length > 1) {
      c.beginPath(); ac.forEach(i => c.lineTo(px(i, R - 24), py(i, R - 24))); c.closePath();
      c.setLineDash([4, 3]); c.globalAlpha = 0.7; c.strokeStyle = S.azul; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    if (e) {
      const x = px(e.paso, R - 30), y = py(e.paso, R - 30);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.strokeStyle = S.almagra; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
      bola(x, y, 5, S.almagra);
    }
    // en medio, el número de compás
    bola(0, 0, 34, '#fff', S.linea, 1.5);
    texto(e && e.compas >= 0 ? e.compas + 1 : '', 0, 2, 32, S.azul, S.numeros);

    // las partes de cada tiempo y los números
    for (let i = 0; i < total; i++) if (i % m.sub) { const si = e && i === e.paso; bola(px(i, R), py(i, R), si ? 4.5 : 2.6, si ? S.ocre : S.linea); }
    const rn = muchos ? Math.min(20, Math.PI * R / m.pulsos - 2) : 25;
    for (let i = 0; i < m.pulsos; i++) {
      const x = px(i * m.sub, R), y = py(i * m.sub, R), si = i === pulso, a = acento(i);
      let f = 0;
      m.filas.forEach(q => { f = Math.max(f, q[1][i * m.sub] || 0); });
      const r = si ? rn * 1.1 : rn, fuerte = si && f >= 0.95;
      bola(x, y, r, !si ? S.celda : fuerte ? S.almagra : f >= 0.5 ? S.ocre2 : f > 0 ? S.suave : '#fff', si ? (fuerte ? S.almagra : S.ocre) : a ? S.azul : S.linea, a ? 3 : 1.8);
      texto(nombre(i), x, y + r * 0.06, r * (String(nombre(i)).length > 1 ? 1.05 : 1.25), fuerte ? '#fff' : si ? S.tinta : a ? S.azul : S.polvo, S.numeros);
    }
    c.restore();
  }

  function caja(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // Como la vista en fila de la app: los números, las partes de cada tiempo y una fila por instrumento
  function fila(c, W, H, d, im, e) {
    const m = d.marcajes[im];
    if (!m) return;
    const S = d.estilo, total = m.pulsos * m.sub, filas = m.filas;
    // medidas sobre un ancho de 100; si sale más alto que el círculo, se encoge entero
    const L = Math.min(W, H), alNum = Math.min(17, 92 / m.pulsos), alto = 7 + alNum + 2 + 6 + filas.length * 7.6 + 3;
    const u = Math.min(L * ANCHO, L * LADO / alto * 100) / 100;
    const x0 = L * MARGEN, y0 = x0, X = x => x0 + x * u, Y = y => y0 + y * u;
    const izq = 4, ancho = 92, hueco = total > 16 ? 0.5 : 0.8, col = ancho / total;
    const texto = (t, x, y, tam, color, al, fuente, peso) => {
      c.fillStyle = color; c.textAlign = al; c.font = (peso || 700) + ' ' + tam * u + 'px ' + fuente; c.fillText(t, X(x), Y(y), 60 * u);
    };
    const nombre = i => (m.etiquetas ? m.etiquetas[i] : i + 1);
    const acento = i => (m.acentos || [1]).includes(nombre(i));
    const pulso = e ? Math.floor(e.paso / m.sub) : -1;
    c.save();
    c.direction = 'ltr'; c.textBaseline = 'middle';
    c.globalAlpha = 0.9; c.fillStyle = S.fondo || '#fff'; caja(c, x0, y0, 100 * u, alto * u, 3 * u); c.fill();
    c.globalAlpha = 1;
    if (m.titulo) texto(m.titulo, izq, 4, 4.2, S.tinta, 'left', S.letra);
    if (e && e.compas >= 0) texto((d.compas || '') + ' ' + (e.compas + 1), 96, 4, 4.2, S.azul, 'right', S.letra);

    // los números
    let y = 7;
    for (let i = 0; i < m.pulsos; i++) {
      const w = ancho / m.pulsos, bw = Math.min(w - 1, alNum * 1.5), x = izq + i * w + (w - bw) / 2, si = i === pulso;
      let f = 0;
      filas.forEach(r => { f = Math.max(f, r[1][i * m.sub] || 0); });
      caja(c, X(x), Y(y), bw * u, (alNum - 1) * u, 2 * u);
      c.fillStyle = !si || !f ? S.celda : f >= 0.95 ? S.almagra : f >= 0.5 ? S.ocre2 : S.suave; c.fill();
      c.lineWidth = (si || acento(i) ? 0.6 : 0.3) * u; c.strokeStyle = si ? (f >= 0.95 ? S.almagra : S.ocre) : acento(i) ? S.azul : S.linea; c.stroke();
      const tam = Math.min(alNum * 0.6, bw * 0.55), color = si && f >= 0.95 ? '#fff' : !si && acento(i) ? S.azul : S.tinta;
      texto(nombre(i), x + bw / 2, y + (alNum - 1) / 2 + tam * 0.05, tam, color, 'center', S.numeros, 700);
      if (acento(i)) { c.fillStyle = color; c.fillRect(X(x + bw / 2 - tam * 0.35), Y(y + (alNum - 1) / 2 + tam * 0.52), tam * 0.7 * u, 0.5 * u); }
    }
    y += alNum + 1;

    // las partes de cada tiempo y una fila por instrumento
    for (let i = 0; i < total; i++) {
      const k = i % m.sub, t = k === 0, si = e && i === e.paso;
      caja(c, X(izq + i * col + hueco / 2), Y(y), (col - hueco) * u, 5 * u, 0.8 * u);
      c.fillStyle = si ? S.ocre2 : t ? S.celda : S.fondo || '#fff'; c.fill();
      c.lineWidth = 0.25 * u; c.strokeStyle = si ? S.ocre : t ? (acento(i / m.sub) ? S.almagra : S.azul) : S.linea; c.stroke();
      const s = t ? nombre(i / m.sub) : m.sub % 2 === 0 && m.sub <= 4 && k === m.sub / 2 ? 'y' : '·';
      texto(s, izq + (i + 0.5) * col, y + 2.6, Math.min(3, col * 0.7), si ? S.tinta : t ? (acento(i / m.sub) ? S.almagra : S.azul) : S.tinta, 'center', S.letra);
    }
    y += 6;
    filas.forEach(r => {
      if (m.titulo) texto(r[0], izq, y + 1.9, 3, S.tinta, 'left', S.letra, 600);
      for (let i = 0; i < total; i++) {
        const v = r[1][i] || 0;
        caja(c, X(izq + i * col + hueco / 2), Y(y + 3.7), (col - hueco) * u, 3.4 * u, 0.8 * u);
        c.fillStyle = S.celda; c.fill();
        if (v > 0) { c.globalAlpha = 0.3 + Math.min(1, v) * 0.7; c.fillStyle = S.azul; c.fill(); c.globalAlpha = 1; }
        if (e && i === e.paso) { c.lineWidth = 0.6 * u; c.strokeStyle = S.almagra; c.stroke(); }
      }
      y += 7.6;
    });
    c.restore();
  }

  const pintar = (c, W, H, d, im, e) => (d.vista === 'fila' ? fila : circulo)(c, W, H, d, im, e);

  function crear(d) {
    const g = d.golpes;
    return (c, w, h, t) => {
      // el último golpe que ya ha sonado
      let a = 0, b = g.length;
      while (a < b) { const k = (a + b) >> 1; if (g[k][0] <= t) a = k + 1; else b = k; }
      const x = g[a - 1], luz = x && x[2] >= 0 && t < x[0] + x[4] * 1.5;
      pintar(c, w, h, d, x ? x[1] : g.length ? g[0][1] : 0, luz ? { paso: x[2], compas: x[3] } : null);
    };
  }

  window.CompasVideo = { pintar, crear };
})();
