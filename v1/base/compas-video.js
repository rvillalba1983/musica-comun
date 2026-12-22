/*
 * compas-video.js — El compás «En fila» dibujado sobre un vídeo (nivel 1). Lo carga quien lo usa: grabar.js de los metrónomos, para
 * enseñarlo sobre la cámara, y grabacion.js, al montar el vídeo.
 *
 * window.CompasVideo:
 *   pintar(ctx, w, h, datos, m, e)   m: número de marcaje en datos.marcajes; e: {paso, compas} de lo que suena, o null (nada encendido)
 *   crear(datos) -> fn(ctx, w, h, t)   lo mismo, según el segundo t del sonido
 *
 * datos (se guarda con la imagen, sin funciones):
 *   estilo    {fondo, celda, linea, tinta, suave, azul, almagra, ocre, ocre2, letra, numeros}
 *   compas    la palabra «Compás» en el idioma de quien graba
 *   marcajes  [{titulo, pulsos, sub, acentos, etiquetas, filas: [[nombre, [fuerzas]]]}]
 *   golpes    [[t, marcaje, paso, compas, dura]] por orden; paso -1: compás callado (nada encendido)
 */
(function () {
  'use strict';
  if (window.CompasVideo) return;

  function caja(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function pintar(c, W, H, d, im, e) {
    const m = d.marcajes[im];
    if (!m) return;
    const S = d.estilo, total = m.pulsos * m.sub, filas = m.filas;
    // medidas sobre un ancho de 100; si sale muy alto, se encoge entero
    const alNum = Math.min(17, 92 / m.pulsos), alto = 7 + alNum + 2 + 6 + filas.length * 7.6 + 3;
    const u = Math.min(W * 0.94, H * 0.94, H * 0.38 / alto * 100) / 100;
    const x0 = (W - 100 * u) / 2, y0 = H - (alto + 2.5) * u, X = x => x0 + x * u, Y = y => y0 + y * u;
    const izq = 4, ancho = 92, hueco = total > 16 ? 0.5 : 0.8, col = ancho / total;
    const texto = (t, x, y, tam, color, al, fuente, peso) => {
      c.fillStyle = color; c.textAlign = al; c.font = (peso || 700) + ' ' + tam * u + 'px ' + fuente; c.fillText(t, X(x), Y(y), 60 * u);
    };
    const nombre = i => (m.etiquetas ? m.etiquetas[i] : i + 1);
    const acento = i => (m.acentos || [1]).includes(nombre(i));
    const pulso = e ? Math.floor(e.paso / m.sub) : -1;
    c.save();
    c.direction = 'ltr'; c.textBaseline = 'middle';
    c.globalAlpha = 0.9; c.fillStyle = S.fondo; caja(c, x0, y0, 100 * u, alto * u, 3 * u); c.fill();
    c.globalAlpha = 1;
    texto(m.titulo, izq, 4, 4.2, S.tinta, 'left', S.letra);
    if (e && e.compas >= 0) texto(d.compas + ' ' + (e.compas + 1), 96, 4, 4.2, S.azul, 'right', S.letra);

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
      c.fillStyle = si ? S.ocre2 : t ? S.celda : S.fondo; c.fill();
      c.lineWidth = 0.25 * u; c.strokeStyle = si ? S.ocre : t ? (acento(i / m.sub) ? S.almagra : S.azul) : S.linea; c.stroke();
      const s = t ? nombre(i / m.sub) : m.sub % 2 === 0 && m.sub <= 4 && k === m.sub / 2 ? 'y' : '·';
      texto(s, izq + (i + 0.5) * col, y + 2.6, Math.min(3, col * 0.7), si ? S.tinta : t ? (acento(i / m.sub) ? S.almagra : S.azul) : S.tinta, 'center', S.letra);
    }
    y += 6;
    filas.forEach(r => {
      texto(r[0], izq, y + 1.9, 3, S.tinta, 'left', S.letra, 600);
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
