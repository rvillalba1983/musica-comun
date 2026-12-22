/*
 * marca.js — La marca de las apps en las fotos y los vídeos que hacen (nivel 1): el icono de la app y el sello
 * «Creada por Lito», pequeños y juntos, como el logo de una cadena de televisión. Lo cargan video.js y plano.js al usarla.
 * En los vídeos va arriba a la derecha: a la izquierda está el metrónomo (compas-video.js) y abajo tapan las redes.
 *
 * window.Marca:
 *   crear(web) -> Promise<{ancho, pintar(ctx, x, y, alto)}>   ancho: el de la marca con alto 1
 *                      web: la carpeta de la app que lo hizo; sin ella, la que está abierta
 *   video(web) -> Promise<pintar(ctx, w, h)>   en la esquina, igual de grande en vertical que en horizontal
 * El dibujo del sello es el de sello.js (window.SelloSvg). Si falta el icono o el sello, se pone el otro.
 */
(function () {
  'use strict';
  if (window.Marca) return;
  const LADO = 512, HUECO = 0.14;            // el sello y el icono se preparan una vez a este tamaño; hueco entre los dos
  const ALTO = 0.095, MARGEN = 0.025;        // en un vídeo, partes de su lado corto
  const OPACIDAD = 0.88;

  const cargar = src => new Promise((ok, mal) => { const im = new Image(); im.onload = () => ok(im); im.onerror = mal; im.src = src; });
  const lienzo = pinta => { const c = document.createElement('canvas'); c.width = c.height = LADO; pinta(c.getContext('2d')); return c; };
  // cada parte lleva cuánto se agranda: el sello no llena su cuadro y al lado del icono parecía más pequeño
  async function icono(web) {
    const im = await cargar('/' + web + '/img/iconos/icono-192.png');
    return [1, lienzo(g => {                  // esquinas redondas, como en el pie
      const r = LADO * 0.23;
      g.beginPath(); g.moveTo(r, 0);
      g.arcTo(LADO, 0, LADO, LADO, r); g.arcTo(LADO, LADO, 0, LADO, r); g.arcTo(0, LADO, 0, 0, r); g.arcTo(0, 0, LADO, 0, r);
      g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, LADO, LADO);
    })];
  }
  async function sello() {
    // suelto necesita su espacio de nombres y un tamaño en píxeles
    // sin SelloSvg (un sello.js de antes, aún en la caché) vale el que está dibujado en el pie
    const s = (window.SelloSvg ? window.SelloSvg('marca') : document.querySelector('.sello-cera svg').outerHTML).trim().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('width="100%" height="100%"', `width="${LADO}" height="${LADO}"`);
    const im = await cargar('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s));
    return [1.12, lienzo(g => { g.translate(LADO / 2, LADO / 2); g.rotate(-8 * Math.PI / 180); g.drawImage(im, -LADO / 2, -LADO / 2, LADO, LADO); })];
  }

  async function crear(web) {
    const partes = (await Promise.allSettled([icono(web || location.pathname.split('/').filter(Boolean)[0]), (async () => sello())()])).filter(x => x.status === 'fulfilled').map(x => x.value);
    const ancho = partes.length ? partes.length + (partes.length - 1) * HUECO : 0;
    let hecha = null, de = 0;                 // la marca ya a su tamaño: en un vídeo se pinta miles de veces
    function pintar(g, x, y, alto) {
      if (!partes.length) return;
      const sombra = Math.ceil(alto * 0.12);
      if (de !== alto) {
        hecha = document.createElement('canvas');
        hecha.width = Math.ceil(ancho * alto) + sombra * 2; hecha.height = Math.ceil(alto) + sombra * 2;
        const h = hecha.getContext('2d');
        h.imageSmoothingQuality = 'high';
        h.shadowColor = 'rgba(0,0,0,.55)'; h.shadowBlur = sombra * 0.8;
        partes.forEach(([k, c], i) => { const d = alto * (k - 1) / 2; h.drawImage(c, sombra + i * alto * (1 + HUECO) - d, sombra - d, alto * k, alto * k); });
        de = alto;
      }
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = OPACIDAD; g.globalCompositeOperation = 'source-over';
      g.drawImage(hecha, Math.round(x) - sombra, Math.round(y) - sombra);
      g.restore();
    }
    return { ancho, pintar };
  }

  async function video(web) {
    const m = await crear(web);
    return (g, w, h) => { const corto = Math.min(w, h), alto = Math.round(corto * ALTO), aire = corto * MARGEN; m.pintar(g, w - aire - m.ancho * alto, aire, alto); };
  }

  window.Marca = { crear, video };
})();
