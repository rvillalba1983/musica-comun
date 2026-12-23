/* Vista del compás en escenario (14-dic, Lito: «una tercera visualización en la que se vea un escenario
 * con los instrumentos colocados, solo los que se usan, y que se iluminen cada vez que suenan»).
 * Un tablao con telón y suelo de madera; encima, solo los instrumentos de las pistas del marcaje (el cajón
 * grave y el agudo son el mismo cajón, las piezas de batería forman una batería con solo las piezas que
 * suenan, cada palma es un palmero…). Cada golpe enciende la parte que suena con la fuerza del golpe y un
 * foco cae sobre el instrumento. Abajo, las candilejas llevan los números del compás.
 * Mismo contrato que CompasCirculo:
 * window.CompasEscenario.crear(m, { pulsos, nombres, compas }) → { el, marcar(paso, pulso), compas(n), apagar(), mudos(fn) }
 * Cada web puede cambiar a qué instrumento va una pista con MusicaApp.escenario = { pista: 'instrumento' }
 * (canción de autor: el «nudillo» es el golpe en la tapa de la guitarra). */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 400, H = 300, SUELO_A = 128, BORDE = 258;
  const t = s => (window.I18N && window.I18N.t ? window.I18N.t(s) : s);
  const r1 = v => Math.round(v * 10) / 10;

  // Pista → instrumento del escenario
  const GRUPO = {
    bombo: 'bateria', caja: 'bateria', aro: 'bateria', escobilla: 'bateria', charles: 'bateria', charlesAbierto: 'bateria',
    charlesPie: 'bateria', ride: 'bateria', crash: 'bateria', tomAgudo: 'bateria', tomGrave: 'bateria',
    bombo808: 'cajaRitmos', clap: 'cajaRitmos',
    cajonBajo: 'cajon', cajonAgudo: 'cajon',
    palmaClara: 'palmas', palmaSorda: 'palmas',
    rasgueoAbajo: 'guitarra', rasgueoArriba: 'guitarra', rasgueoApagado: 'guitarra', bordon: 'guitarra', bordonAlto: 'guitarra',
    congaAbierta: 'congas', congaSlap: 'congas', tumbadora: 'congas',
    bongoMacho: 'bongos', bongoHembra: 'bongos', timbal: 'timbales', cascara: 'timbales',
    nudillo: 'nudillo', campana: 'cencerro', cencerro: 'cencerro',
  };
  // Los grandes van al fondo del escenario, como en un directo
  const FONDO = { bateria: 3, congas: 2, timbales: 2, bajo: 2, guitarra: 1, cajaRitmos: 1, surdo: 1, bongos: 1 };

  /* ---------- Dibujos: coordenadas propias, suelo en y=0, x centrada ---------- */
  // Cada dibujo recibe (d, usa, luz): d(tag, attrs, clase) dibuja; usa(pista) dice si esa pista suena en el marcaje;
  // luz(pista, tag, attrs) pone la parte que se enciende. Devuelve [ancho, alto].
  function pie(d, y) { // pie de soporte pequeño (para lo que se toca a media altura)
    d('line', { x1: 0, y1: y, x2: 0, y2: -3 }, 'e-palo');
    d('path', { d: 'M-12,0 L0,-6 L12,0' }, 'e-palo');
  }
  function persona(d, x, ropa) {
    d('rect', { x: x - 9, y: -36, width: 7, height: 36, rx: 2 }, 'e-ne');
    d('rect', { x: x + 2, y: -36, width: 7, height: 36, rx: 2 }, 'e-ne');
    d('path', { d: `M${x - 13},-34 L${x - 11},-68 Q${x},-75 ${x + 11},-68 L${x + 13},-34 Z` }, ropa);
    d('circle', { cx: x, cy: -82, r: 9 }, 'e-ca');
    d('path', { d: `M${x - 9},-83 Q${x - 9},-93 ${x},-93 Q${x + 9},-93 ${x + 9},-83 Q${x},-88 ${x - 9},-83 Z` }, 'e-ne');
  }
  const mano = (x, y, giro) => `<g transform="translate(${x} ${y}) rotate(${giro}) scale(.72)"><path d="M-5,0 L-5,-13 Q-5,-19 0,-19 Q5,-19 5,-13 L5,0 Z"/><path d="M-5,-4 L-9,-10 Q-10,-13 -7,-13 L-4,-9"/></g>`;
  function estallido(luz, p, x, y, r) {
    luz(p, 'path', { d: `M${x},${y - r} L${x},${y - r - 6} M${x - r},${y - r * 0.4} L${x - r - 5},${y - r * 0.7} M${x + r},${y - r * 0.4} L${x + r + 5},${y - r * 0.7}`, class: 'e-rayos' });
  }
  function tamborVertical(d, luz, p, x, rx, alto, clase) { // conga / tumbadora
    d('path', { d: `M${x - rx},${-alto} Q${x - rx - 5},${-alto / 2} ${x - rx + 3},0 L${x + rx - 3},0 Q${x + rx + 5},${-alto / 2} ${x + rx},${-alto} Z` }, clase);
    d('path', { d: `M${x - rx - 2},${-alto * 0.55} L${x + rx + 2},${-alto * 0.55}` }, 'e-aro');
    d('ellipse', { cx: x, cy: -alto, rx, ry: 3.5 }, 'e-pi');
    luz(p, 'ellipse', { cx: x, cy: -alto, rx: rx + 1, ry: 4.5 });
  }
  const DIBUJOS = {
    cajon(d, usa, luz) {
      d('rect', { x: -27, y: -70, width: 54, height: 70, rx: 3 }, 'e-ma');
      d('rect', { x: -23, y: -66, width: 46, height: 62, rx: 2 }, 'e-mc');
      d('circle', { cx: 0, cy: -24, r: 3 }, 'e-ne');
      luz('cajonBajo', 'ellipse', { cx: 0, cy: -30, rx: 17, ry: 17 });
      luz('cajonAgudo', 'rect', { x: -23, y: -66, width: 46, height: 12, rx: 2 });
      return [60, 72];
    },
    palmas(d, usa, luz) {
      const ps = ['palmaClara', 'palmaSorda'].filter(usa);
      const w = ps.length * 44;
      ps.forEach((p, i) => {
        const x = -w / 2 + 22 + i * 44, sorda = p === 'palmaSorda';
        persona(d, x, sorda ? 'e-az' : 'e-ro');
        // brazos de los hombros a las manos, y las manos juntas delante del pecho
        d('path', { d: sorda ? `M${x - 11},-66 L${x - 13},-54 L${x - 5},-56 M${x + 11},-66 L${x + 13},-54 L${x + 5},-56` : `M${x - 11},-66 L${x - 14},-55 L${x - 5},-58 M${x + 11},-66 L${x + 14},-55 L${x + 5},-58` }, 'e-manga');
        const g = d('g', {}, 'e-ca');
        g.innerHTML = sorda ? mano(x - 2, -56, 60) + mano(x + 2, -56, -60) : mano(x - 3, -57, 22) + mano(x + 3, -57, -22);
        luz(p, 'circle', { cx: x, cy: sorda ? -60 : -66, r: 9 });
        estallido(luz, p, x, sorda ? -62 : -70, 9);
      });
      return [w, 95];
    },
    chasquido(d, usa, luz) {
      persona(d, 0, 'e-ve');
      d('path', { d: 'M-11,-64 L-22,-84 M11,-64 L22,-84' }, 'e-brazo');
      d('circle', { cx: -23, cy: -87, r: 5 }, 'e-ca'); d('circle', { cx: 23, cy: -87, r: 5 }, 'e-ca');
      luz('chasquido', 'circle', { cx: -23, cy: -87, r: 7 }); luz('chasquido', 'circle', { cx: 23, cy: -87, r: 7 });
      estallido(luz, 'chasquido', -23, -89, 6); estallido(luz, 'chasquido', 23, -89, 6);
      return [60, 100];
    },
    nudillo(d, usa, luz) {
      d('rect', { x: -26, y: -34, width: 5, height: 34 }, 'e-mo'); d('rect', { x: 21, y: -34, width: 5, height: 34 }, 'e-mo');
      d('rect', { x: -32, y: -41, width: 64, height: 8, rx: 2 }, 'e-ma');
      d('path', { d: 'M8,-52 L30,-80' }, 'e-brazo');
      d('rect', { x: -6, y: -58, width: 18, height: 15, rx: 5 }, 'e-ca');
      d('path', { d: 'M-1,-58 L-1,-52 M4,-58 L4,-52' }, 'e-linea');
      luz('nudillo', 'ellipse', { cx: 3, cy: -41, rx: 15, ry: 4 });
      estallido(luz, 'nudillo', 3, -44, 10);
      return [68, 82];
    },
    guitarra(d, usa, luz) {
      d('path', { d: 'M-14,-10 L0,-20 L14,-10 M0,-20 L0,0' }, 'e-palo');
      d('path', { d: 'M0,-80 C-14,-80 -17,-68 -12,-58 C-24,-52 -26,-16 0,-14 C26,-16 24,-52 12,-58 C17,-68 14,-80 0,-80 Z' }, 'e-ma');
      d('rect', { x: -3.5, y: -128, width: 7, height: 50 }, 'e-mo');
      d('rect', { x: -5.5, y: -140, width: 11, height: 13, rx: 2 }, 'e-mo');
      d('circle', { cx: 0, cy: -52, r: 6.5 }, 'e-ne');
      d('rect', { x: -9, y: -28, width: 18, height: 3.5, rx: 1 }, 'e-mo');
      for (let i = 0; i < 6; i++) d('line', { x1: -2.5 + i, y1: -135, x2: -2.5 + i, y2: -27 }, 'e-cuerda');
      luz('rasgueoAbajo', 'path', { d: 'M18,-70 L18,-44 M13,-50 L18,-43 L23,-50', class: 'e-flecha' });
      luz('rasgueoArriba', 'path', { d: 'M-18,-44 L-18,-70 M-23,-64 L-18,-71 L-13,-64', class: 'e-flecha' });
      ['rasgueoAbajo', 'rasgueoArriba'].forEach(p => luz(p, 'rect', { x: -8, y: -64, width: 16, height: 26, rx: 4 }));
      luz('rasgueoApagado', 'ellipse', { cx: 0, cy: -27, rx: 13, ry: 6 });
      luz('bordon', 'line', { x1: -2.5, y1: -135, x2: -2.5, y2: -27, class: 'e-cuerda-luz' });
      luz('bordonAlto', 'line', { x1: -0.5, y1: -135, x2: -0.5, y2: -27, class: 'e-cuerda-luz' });
      luz('nudillo', 'ellipse', { cx: 13, cy: -24, rx: 8, ry: 6 });
      return [56, 142];
    },
    bajo(d, usa, luz) {
      d('path', { d: 'M-14,-10 L0,-20 L14,-10 M0,-20 L0,0' }, 'e-palo');
      d('path', { d: 'M-4,-70 C-14,-78 -22,-70 -18,-56 C-24,-44 -22,-18 0,-16 C22,-18 24,-44 16,-54 C20,-64 26,-80 12,-72 L4,-70 Z' }, 'e-ro');
      d('rect', { x: -3, y: -146, width: 6, height: 78 }, 'e-mo');
      d('rect', { x: -5, y: -158, width: 10, height: 13, rx: 2 }, 'e-mo');
      d('rect', { x: -8, y: -50, width: 16, height: 5, rx: 1 }, 'e-ne');
      d('rect', { x: -8, y: -30, width: 16, height: 4, rx: 1 }, 'e-ne');
      for (let i = 0; i < 4; i++) d('line', { x1: -1.8 + i * 1.2, y1: -152, x2: -1.8 + i * 1.2, y2: -28 }, 'e-cuerda');
      luz('bajo', 'rect', { x: -9, y: -54, width: 18, height: 30, rx: 4 });
      return [52, 160];
    },
    bateria(d, usa, luz) {
      const caja = usa('caja') || usa('aro') || usa('escobilla'), charles = usa('charles') || usa('charlesAbierto') || usa('charlesPie');
      const piezas = [
        [usa('crash'), -58, -14, () => {
          d('line', { x1: -30, y1: 0, x2: -36, y2: -100 }, 'e-palo');
          d('ellipse', { cx: -36, cy: -102, rx: 19, ry: 3.5, transform: 'rotate(-12 -36 -102)' }, 'e-me');
          luz('crash', 'ellipse', { cx: -36, cy: -102, rx: 21, ry: 5, transform: 'rotate(-12 -36 -102)' });
        }],
        [usa('ride'), 48, 96, () => {
          d('line', { x1: 74, y1: 0, x2: 72, y2: -84 }, 'e-palo');
          d('ellipse', { cx: 72, cy: -86, rx: 23, ry: 4, transform: 'rotate(8 72 -86)' }, 'e-me');
          luz('ride', 'ellipse', { cx: 72, cy: -86, rx: 25, ry: 5.5, transform: 'rotate(8 72 -86)' });
        }],
        [charles, -92, -56, () => {
          d('path', { d: 'M-74,-78 L-74,-6 M-84,0 L-74,-14 L-64,0' }, 'e-palo');
          d('rect', { x: -82, y: -4, width: 14, height: 4, rx: 1 }, 'e-mt');
          d('ellipse', { cx: -74, cy: -74, rx: 17, ry: 3 }, 'e-me');
          d('ellipse', { cx: -74, cy: usa('charlesAbierto') ? -81 : -78, rx: 17, ry: 3 }, 'e-me');
          luz('charles', 'ellipse', { cx: -74, cy: -77, rx: 19, ry: 5 });
          luz('charlesAbierto', 'ellipse', { cx: -74, cy: -81, rx: 19, ry: 5 });
          luz('charlesAbierto', 'ellipse', { cx: -74, cy: -74, rx: 19, ry: 4 });
          luz('charlesPie', 'rect', { x: -83, y: -6, width: 16, height: 7, rx: 2 });
          luz('charlesPie', 'ellipse', { cx: -74, cy: -76, rx: 18, ry: 4 });
        }],
        [usa('tomAgudo'), -26, 2, () => {
          d('line', { x1: -10, y1: -62, x2: -2, y2: -52 }, 'e-palo');
          d('rect', { x: -25, y: -76, width: 26, height: 14, rx: 2 }, 'e-ro');
          d('ellipse', { cx: -12, cy: -76, rx: 13, ry: 3.5 }, 'e-pi');
          luz('tomAgudo', 'ellipse', { cx: -12, cy: -76, rx: 14, ry: 4.5 });
        }],
        [usa('bombo') || caja || usa('tomAgudo'), -30, 30, () => {
          d('circle', { cx: 0, cy: -29, r: 28 }, 'e-ro');
          d('circle', { cx: 0, cy: -29, r: 23 }, 'e-pi');
          d('circle', { cx: 0, cy: -29, r: 7 }, 'e-pi2');
          luz('bombo', 'circle', { cx: 0, cy: -29, r: 24 });
        }],
        [usa('tomGrave'), 30, 66, () => {
          d('path', { d: 'M34,-30 L32,0 M62,-30 L64,0' }, 'e-palo');
          d('rect', { x: 32, y: -46, width: 32, height: 30, rx: 2 }, 'e-ro');
          d('ellipse', { cx: 48, cy: -46, rx: 16, ry: 4.5 }, 'e-pi');
          luz('tomGrave', 'ellipse', { cx: 48, cy: -46, rx: 17, ry: 5.5 });
        }],
        [caja, -62, -26, () => {
          d('path', { d: 'M-44,-40 L-44,-12 M-54,0 L-44,-12 L-34,0' }, 'e-palo');
          d('rect', { x: -60, y: -52, width: 32, height: 12, rx: 2 }, 'e-me');
          d('ellipse', { cx: -44, cy: -52, rx: 16, ry: 4 }, 'e-pi');
          luz('caja', 'ellipse', { cx: -44, cy: -52, rx: 17, ry: 5 });
          luz('escobilla', 'ellipse', { cx: -44, cy: -52, rx: 17, ry: 5 });
          luz('aro', 'ellipse', { cx: -44, cy: -52, rx: 17, ry: 5, class: 'e-anillo' });
          luz('aro', 'rect', { x: -61, y: -53, width: 34, height: 14, rx: 2, class: 'e-anillo' });
        }],
      ].filter(p => p[0]);
      const x0 = Math.min(...piezas.map(p => p[1])), x1 = Math.max(...piezas.map(p => p[2]));
      piezas.forEach(p => p[3]());
      return [x1 - x0 + 4, 108, (x0 + x1) / 2];
    },
    cajaRitmos(d, usa, luz) {
      d('path', { d: 'M-24,-36 L-26,0 M24,-36 L26,0' }, 'e-palo');
      d('rect', { x: -36, y: -50, width: 72, height: 16, rx: 3 }, 'e-ne');
      d('rect', { x: -30, y: -47, width: 26, height: 10, rx: 2 }, 'e-ro');
      d('rect', { x: 4, y: -47, width: 26, height: 10, rx: 2 }, 'e-az');
      luz('bombo808', 'rect', { x: -31, y: -48, width: 28, height: 12, rx: 2 });
      luz('clap', 'rect', { x: 3, y: -48, width: 28, height: 12, rx: 2 });
      return [76, 52];
    },
    congas(d, usa, luz) {
      const c = usa('congaAbierta') || usa('congaSlap'), tu = usa('tumbadora');
      const w = (c ? 30 : 0) + (tu ? 36 : 0);
      let x = -w / 2;
      if (c) {
        x += 15; tamborVertical(d, luz, 'congaAbierta', x, 11, 72, 'e-ma');
        luz('congaSlap', 'ellipse', { cx: x, cy: -72, rx: 12, ry: 4.5 }); estallido(luz, 'congaSlap', x, -74, 8); x += 15;
      }
      if (tu) { x += 18; tamborVertical(d, luz, 'tumbadora', x, 14, 66, 'e-mo'); }
      return [w + 6, 80];
    },
    bongos(d, usa, luz) {
      pie(d, -46);
      d('rect', { x: -6, y: -50, width: 12, height: 5 }, 'e-mo');
      d('path', { d: 'M-22,-62 L-20,-46 L-6,-46 L-4,-62 Z' }, 'e-ma');
      d('path', { d: 'M4,-64 L6,-46 L22,-46 L25,-64 Z' }, 'e-ma');
      d('ellipse', { cx: -13, cy: -62, rx: 9, ry: 2.5 }, 'e-pi'); d('ellipse', { cx: 14.5, cy: -64, rx: 10.5, ry: 3 }, 'e-pi');
      luz('bongoMacho', 'ellipse', { cx: -13, cy: -62, rx: 10, ry: 3.5 });
      luz('bongoHembra', 'ellipse', { cx: 14.5, cy: -64, rx: 11.5, ry: 4 });
      return [54, 70];
    },
    timbales(d, usa, luz) {
      d('path', { d: 'M0,-44 L0,-6 M-14,0 L0,-8 L14,0' }, 'e-palo');
      d('rect', { x: -31, y: -60, width: 27, height: 16, rx: 2 }, 'e-me'); d('rect', { x: 3, y: -58, width: 30, height: 18, rx: 2 }, 'e-me');
      d('ellipse', { cx: -17.5, cy: -60, rx: 13.5, ry: 3.5 }, 'e-pi'); d('ellipse', { cx: 18, cy: -58, rx: 15, ry: 4 }, 'e-pi');
      luz('timbal', 'ellipse', { cx: -17.5, cy: -60, rx: 14.5, ry: 4.5 }); luz('timbal', 'ellipse', { cx: 18, cy: -58, rx: 16, ry: 5 });
      luz('cascara', 'rect', { x: -32, y: -60, width: 29, height: 17, rx: 2, class: 'e-anillo' });
      luz('cascara', 'rect', { x: 2, y: -58, width: 32, height: 19, rx: 2, class: 'e-anillo' });
      return [70, 66];
    },
    shaker(d, usa, luz) {
      pie(d, -46); d('ellipse', { cx: 0, cy: -46, rx: 12, ry: 3 }, 'e-mo');
      d('ellipse', { cx: 0, cy: -58, rx: 7, ry: 10 }, 'e-am');
      luz('shaker', 'ellipse', { cx: 0, cy: -58, rx: 8.5, ry: 11.5 });
      luz('shaker', 'path', { d: 'M-13,-64 L-13,-52 M13,-64 L13,-52', class: 'e-rayos' });
      return [34, 70];
    },
    maracas(d, usa, luz) {
      pie(d, -46); d('ellipse', { cx: 0, cy: -46, rx: 14, ry: 3 }, 'e-mo');
      d('path', { d: 'M-4,-48 L-8,-60 M4,-48 L8,-60' }, 'e-palo');
      d('ellipse', { cx: -9, cy: -66, rx: 7, ry: 8.5 }, 'e-ro'); d('ellipse', { cx: 9, cy: -66, rx: 7, ry: 8.5 }, 'e-am');
      luz('maracas', 'ellipse', { cx: -9, cy: -66, rx: 8.5, ry: 10 }); luz('maracas', 'ellipse', { cx: 9, cy: -66, rx: 8.5, ry: 10 });
      return [38, 78];
    },
    pandero(d, usa, luz) {
      d('path', { d: 'M0,-50 L0,-4 M-12,0 L0,-8 L12,0' }, 'e-palo');
      d('circle', { cx: 0, cy: -66, r: 16 }, 'e-pandero');
      [0, 90, 180, 270].forEach(a => { const x = 16 * Math.cos(a * Math.PI / 180), y = -66 + 16 * Math.sin(a * Math.PI / 180); d('rect', { x: r1(x - 3), y: r1(y - 2), width: 6, height: 4, rx: 1 }, 'e-me'); });
      luz('pandero', 'circle', { cx: 0, cy: -66, r: 18 });
      return [42, 84];
    },
    cencerro(d, usa, luz) {
      d('path', { d: 'M0,-50 L0,-4 M-12,0 L0,-8 L12,0' }, 'e-palo');
      d('path', { d: 'M-12,-52 L12,-52 L8,-76 L-8,-76 Z' }, 'e-mt');
      d('ellipse', { cx: 0, cy: -52, rx: 12, ry: 3 }, 'e-ne');
      ['cencerro', 'campana'].forEach(p => luz(p, 'path', { d: 'M-13,-51 L13,-51 L9,-77 L-9,-77 Z' }));
      return [32, 80];
    },
    triangulo(d, usa, luz) {
      d('path', { d: 'M0,0 L0,-92 L14,-92 L14,-86' }, 'e-palo');
      d('path', { d: 'M14,-86 L2,-60 L26,-60 Z' }, 'e-triangulo');
      luz('triangulo', 'path', { d: 'M14,-86 L2,-60 L26,-60 Z', class: 'e-triangulo-luz' });
      return [36, 94, 10];
    },
    guiro(d, usa, luz) {
      pie(d, -48); d('ellipse', { cx: 0, cy: -48, rx: 14, ry: 3 }, 'e-mo');
      d('ellipse', { cx: 0, cy: -60, rx: 20, ry: 9 }, 'e-am');
      d('path', { d: 'M-12,-66 L-12,-55 M-7,-68 L-7,-53 M-2,-69 L-2,-52 M3,-69 L3,-52 M8,-68 L8,-53 M13,-66 L13,-55' }, 'e-linea');
      d('line', { x1: 14, y1: -78, x2: 26, y2: -64 }, 'e-palo');
      luz('guiro', 'ellipse', { cx: 0, cy: -60, rx: 21.5, ry: 10.5 });
      return [52, 80];
    },
    guira(d, usa, luz) {
      pie(d, -48); d('ellipse', { cx: 0, cy: -48, rx: 14, ry: 3 }, 'e-mo');
      d('rect', { x: -18, y: -68, width: 36, height: 16, rx: 7 }, 'e-me');
      d('path', { d: 'M-11,-63 h1 M-5,-63 h1 M1,-63 h1 M7,-63 h1 M-8,-57 h1 M-2,-57 h1 M4,-57 h1 M10,-57 h1' }, 'e-linea');
      luz('guira', 'rect', { x: -19.5, y: -69.5, width: 39, height: 19, rx: 8 });
      return [44, 72];
    },
    clave(d, usa, luz) {
      pie(d, -46); d('ellipse', { cx: 0, cy: -46, rx: 12, ry: 3 }, 'e-mo');
      d('path', { d: 'M-18,-60 L14,-74' }, 'e-baqueta'); d('path', { d: 'M-14,-78 L18,-58' }, 'e-baqueta');
      luz('clave', 'circle', { cx: 0, cy: -67, r: 8 }); estallido(luz, 'clave', 0, -70, 9);
      return [44, 88];
    },
    tambora(d, usa, luz) {
      d('path', { d: 'M-12,0 L0,-34 L12,0' }, 'e-palo');
      d('rect', { x: -22, y: -60, width: 44, height: 24, rx: 3 }, 'e-ro');
      d('path', { d: 'M-18,-60 L-10,-36 L-2,-60 L6,-36 L14,-60' }, 'e-linea');
      d('ellipse', { cx: -22, cy: -48, rx: 4, ry: 12 }, 'e-pi'); d('ellipse', { cx: 22, cy: -48, rx: 4, ry: 12 }, 'e-pi');
      luz('tambora', 'ellipse', { cx: -22, cy: -48, rx: 5.5, ry: 13.5 }); luz('tambora', 'ellipse', { cx: 22, cy: -48, rx: 5.5, ry: 13.5 });
      return [56, 64];
    },
    tamborim(d, usa, luz) {
      d('path', { d: 'M0,-52 L0,-4 M-12,0 L0,-8 L12,0' }, 'e-palo');
      d('circle', { cx: 0, cy: -64, r: 12 }, 'e-pi'); d('circle', { cx: 0, cy: -64, r: 12 }, 'e-borde');
      d('line', { x1: 8, y1: -84, x2: 22, y2: -70 }, 'e-palo');
      luz('tamborim', 'circle', { cx: 0, cy: -64, r: 13.5 });
      return [44, 86];
    },
    surdo(d, usa, luz) {
      d('rect', { x: -22, y: -52, width: 44, height: 44, rx: 3 }, 'e-me');
      d('path', { d: 'M-18,-8 L-20,0 M18,-8 L20,0' }, 'e-palo');
      d('path', { d: 'M-22,-30 L22,-30' }, 'e-aro');
      d('ellipse', { cx: 0, cy: -52, rx: 22, ry: 5.5 }, 'e-pi');
      luz('surdo', 'ellipse', { cx: 0, cy: -52, rx: 23.5, ry: 7 });
      return [50, 60];
    },
    bomboLeguero(d, usa, luz) {
      d('path', { d: 'M-14,0 L-12,-16 M14,0 L12,-16' }, 'e-palo');
      d('rect', { x: -17, y: -62, width: 34, height: 46, rx: 3 }, 'e-ma');
      d('path', { d: 'M-15,-60 L-7,-18 L1,-60 L9,-18 L15,-58' }, 'e-linea');
      d('ellipse', { cx: 0, cy: -62, rx: 17, ry: 4.5 }, 'e-pi2');
      luz('bomboLeguero', 'ellipse', { cx: 0, cy: -62, rx: 18.5, ry: 6 });
      return [42, 68];
    },
    jaleo(d, usa, luz) {
      d('path', { d: 'M0,-78 L0,-6 M-12,0 L0,-8 L12,0' }, 'e-palo');
      d('rect', { x: -4, y: -92, width: 8, height: 13, rx: 4 }, 'e-ne');
      luz('jaleo', 'rect', { x: -5, y: -93, width: 10, height: 15, rx: 5 });
      luz('jaleo', 'path', { d: 'M-10,-95 Q-15,-86 -10,-77 M10,-95 Q15,-86 10,-77 M-16,-99 Q-23,-86 -16,-73 M16,-99 Q23,-86 16,-73', class: 'e-rayos' });
      return [40, 100];
    },
    tambor(d, usa, luz, ps) { // por si una web trae una pista sin dibujo: un tambor genérico
      d('rect', { x: -18, y: -44, width: 36, height: 34, rx: 3 }, 'e-ro');
      d('path', { d: 'M-15,-10 L-17,0 M15,-10 L17,0' }, 'e-palo');
      d('ellipse', { cx: 0, cy: -44, rx: 18, ry: 4.5 }, 'e-pi');
      ps.forEach(p => luz(p, 'ellipse', { cx: 0, cy: -44, rx: 19.5, ry: 6 }));
      return [44, 50];
    },
  };


  /* ---------- Los palitos: cada instrumento con su monigote (23-dic, Lito) ---------- */
  // Quién toca cada cosa. Si en un marcaje coinciden dos con el mismo, el segundo lo coge otro que esté libre.
  const QUIEN = {
    cajon: 'paco', palmaClara: 'dani', palmaSorda: 'rita', nudillo: 'profe', jaleo: 'afi', chasquido: 'dani', guitarra: 'nico',
    bajo: 'afi', bateria: 'rocky', cajaRitmos: 'afi', congas: 'lola', bongos: 'dani', timbales: 'rita', shaker: 'lola', maracas: 'lola',
    pandero: 'rita', cencerro: 'profe', triangulo: 'afi', guiro: 'nico', guira: 'nico', clave: 'paco', tambora: 'paco', tamborim: 'rita',
    surdo: 'rocky', bomboLeguero: 'nico', tambor: 'dani',
  };
  const BAQUETA = (s, bola) => ({ alza: [-s * 6, -17], punta: [s * 13, 9], bola });
  // Cómo se coloca con cada instrumento. golpes: pista → { mano: dónde acaba al sonar }; con baqueta, dónde da la punta.
  // lleva: instrumento en la mano (sin soporte), centrado en ese punto del dibujo; gira: instrumento cruzado delante del cuerpo.
  const TOCA = {
    cajon: { sentado: 70, tam: [82, 152], golpes: { cajonBajo: { d: [5, -40] }, cajonAgudo: { i: [-13, -61] } }, reposo: { d: [20, -74], i: [-22, -76] } },
    nudillo: { alto: 14, tam: [74, 116], golpes: { nudillo: { d: [4, -45] } }, reposo: { d: [14, -60], i: [-20, -44] } },
    guitarra: { gira: { c: [0, -44], a: [5, -38], g: -62, s: 0.62 }, tam: [96, 104],
      golpes: { rasgueoAbajo: { d: [9, -25] }, rasgueoArriba: { d: [3, -52] }, rasgueoApagado: { d: [10, -36] }, bordon: { d: [2, -44] }, bordonAlto: { d: [4, -40] }, nudillo: { d: [20, -26] } },
      reposo: { d: [15, -39], i: [-34, -58] } },
    bajo: { gira: { c: [0, -44], a: [6, -36], g: -58, s: 0.64 }, tam: [104, 104], golpes: { bajo: { d: [8, -30] } }, reposo: { d: [10, -40], i: [-38, -64] } },
    bateria: { alto: 24, varas: true, bola: 0, golpes: { caja: { i: [-44, -52] }, aro: { i: [-58, -52] }, escobilla: { i: [-40, -52] }, charles: { d: [-68, -79] }, charlesAbierto: { d: [-68, -82] },
      charlesPie: {}, ride: { d: [66, -88] }, crash: { i: [-32, -104] }, tomAgudo: { d: [-10, -76] }, tomGrave: { d: [48, -46] }, bombo: {} }, alza: 15 },
    cajaRitmos: { alto: 6, tam: [80, 106], golpes: { bombo808: { i: [-17, -47] }, clap: { d: [17, -47] } } },
    congas: { alto: 36, golpes: 'congas', alza: 13 },
    bongos: { alto: 30, tam: [60, 128], golpes: { bongoMacho: { i: [-13, -65] }, bongoHembra: { d: [15, -67] } } },
    timbales: { alto: 24, varas: true, tam: [84, 122], golpes: { timbal: { d: [18, -58], i: [-17, -60] }, cascara: { d: [31, -50] } } },
    tambora: { alto: 22, varas: true, tam: [80, 120], golpes: { tambora: { d: [26, -48], i: [-26, -48] } } },
    surdo: { alto: 24, varas: true, bola: 5, tam: [66, 122], golpes: { surdo: { d: [4, -53] } }, reposo: { i: [-20, -56] } },
    bomboLeguero: { alto: 34, varas: true, bola: 4, tam: [64, 132], golpes: { bomboLeguero: { d: [3, -63] } }, reposo: { i: [-20, -60] } },
    tambor: { alto: 16, varas: true, tam: [64, 114], golpes: { '*': { d: [3, -45] } }, reposo: { i: [-18, -48] } },
    shaker: { lleva: { m: 'd', c: [0, -58] }, tam: [58, 100], golpes: { shaker: { d: [22, -58] } }, reposo: { d: [22, -72], i: [-18, -36] } },
    maracas: { golpes: { maracas: { d: [23, -54], i: [-23, -54] } }, tam: [66, 100], reposo: { d: [22, -72], i: [-22, -72] } },
    pandero: { lleva: { m: 'i', c: [0, -66] }, tam: [66, 104], golpes: { pandero: { d: [-8, -58] } }, reposo: { d: [20, -62], i: [-19, -56] } },
    cencerro: { lleva: { m: 'i', c: [0, -64] }, varas: 'd', tam: [62, 104], golpes: { cencerro: { d: [-8, -54] }, campana: { d: [-8, -54] } }, reposo: { i: [-18, -56], d: [16, -58] } },
    triangulo: { lleva: { m: 'i', c: [14, -88] }, varas: 'd', tam: [64, 104], golpes: { triangulo: { d: [-13, -58] } }, reposo: { i: [-22, -74], d: [16, -54] } },
    guiro: { lleva: { m: 'i', c: [-4, -58] }, varas: 'd', tam: [66, 104], golpes: { guiro: { d: [0, -53] } }, reposo: { i: [-16, -46], d: [20, -58] } },
    guira: { lleva: { m: 'i', c: [-4, -58] }, varas: 'd', tam: [66, 104], golpes: { guira: { d: [0, -51] } }, reposo: { i: [-16, -46], d: [20, -58] } },
    tamborim: { lleva: { m: 'i', c: [0, -64] }, varas: 'd', tam: [62, 104], golpes: { tamborim: { d: [-15, -55] } }, reposo: { i: [-19, -56], d: [16, -56] } },
    clave: { golpes: { clave: { d: [6, -50], i: [-6, -46] } }, tam: [58, 100], reposo: { d: [18, -58], i: [-15, -44] } },
    chasquido: { golpes: { chasquido: { d: [27, -84], i: [-27, -84] } }, tam: [70, 104], reposo: { d: [25, -76], i: [-25, -76] } },
    jaleo: { x: -12, tam: [62, 104], canta: true, golpes: { jaleo: { i: [-36, -84] } }, reposo: { i: [-32, -60], d: [12, -54] } },
    palma: { golpes: { palmaClara: { d: [4, -56], i: [-4, -54] }, palmaSorda: { d: [4, -46], i: [-4, -44] } }, tam: [50, 100] },
  };
  // Lo que se dibuja distinto cuando lo sujeta un palito
  const CON_PALITO = {
    nudillo(d, usa, luz) {
      d('rect', { x: -26, y: -34, width: 5, height: 34 }, 'e-mo'); d('rect', { x: 21, y: -34, width: 5, height: 34 }, 'e-mo');
      d('rect', { x: -32, y: -41, width: 64, height: 8, rx: 2 }, 'e-ma');
      luz('nudillo', 'ellipse', { cx: 4, cy: -41, rx: 17, ry: 4.5 });
      estallido(luz, 'nudillo', 4, -46, 11);
    },
    maracas(d, usa, luz, ps, grupoMano) {
      ['i', 'd'].forEach((m, k) => grupoMano(m, () => {
        d('line', { x1: 0, y1: 0, x2: 0, y2: -9 }, 'e-baq');
        d('ellipse', { cx: 0, cy: -15, rx: 7.5, ry: 9 }, k ? 'e-am' : 'e-ro');
        luz('maracas', 'ellipse', { cx: 0, cy: -15, rx: 9, ry: 10.5 });
      }));
    },
    clave(d, usa, luz, ps, grupoMano) {
      grupoMano('i', () => d('path', { d: 'M-7,2 L15,-6' }, 'e-baqueta'));
      grupoMano('d', () => d('path', { d: 'M4,7 L-7,-12' }, 'e-baqueta'));
      luz('clave', 'circle', { cx: 0, cy: -54, r: 7 }); estallido(luz, 'clave', 0, -57, 9);
    },
    chasquido(d, usa, luz) { [-27, 27].forEach(x => { luz('chasquido', 'circle', { cx: x, cy: -86, r: 7 }); estallido(luz, 'chasquido', x, -89, 8); }); },
    palma(d, usa, luz, ps) { const y = ps[0] === 'palmaSorda' ? -46 : -56; luz(ps[0], 'circle', { cx: 0, cy: y, r: 11 }); estallido(luz, ps[0], 0, y - 3, 12); },
    jaleo(d, usa, luz) {
      d('path', { d: 'M12,-64 L12,-4 M2,0 L12,-6 L22,0' }, 'e-palo');
      d('rect', { x: 8, y: -78, width: 8, height: 14, rx: 4, transform: 'rotate(-28 12 -70)' }, 'e-ne');
      luz('jaleo', 'path', { d: 'M20,-84 Q26,-76 22,-67 M27,-89 Q35,-76 29,-62', class: 'e-rayos' });
    },
  };

  /* ---------- Fondos: uno por web ---------- */
  const tablas = (c, o) => { const t = []; for (let i = 1; i < 7; i++) { const y = SUELO_A + (BORDE - SUELO_A) * (i * i) / 49; t.push(`M0,${r1(y)} H${W}`); } return `<path d="${t.join(' ')}" stroke="${c}" stroke-opacity="${o}" stroke-width="1" fill="none"/>`; };
  const suelo = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const piso = id => `<path d="M0,${SUELO_A} H${W} V${BORDE} H0 Z" fill="url(#${id})"/>`;
  const FONDOS = {
    // Tablao: pared encalada, zócalo de azulejos, mantones rojos a los lados, dos faroles y tarima
    flamenco: { borde: '#2a1d14', tx: 54, svg: u => {
      let azulejos = '';
      for (let x = 0; x < W; x += 16) azulejos += `<rect x="${x}" y="104" width="16" height="16" fill="#f7f1e3" stroke="#c9bfa8" stroke-width=".6"/><path d="M${x + 8},106 L${x + 14},112 L${x + 8},118 L${x + 2},112 Z" fill="#2f5d9a"/><circle cx="${x + 8}" cy="112" r="2" fill="#d9a441"/>`;
      const farol = x => `<line x1="${x}" y1="0" x2="${x}" y2="26" stroke="#2b2b2b" stroke-width="1.5"/><path d="M${x - 7},26 H${x + 7} L${x + 9},30 L${x + 6},48 H${x - 6} L${x - 9},30 Z" fill="#ffd77a" stroke="#2b2b2b" stroke-width="1.8"/><path d="M${x},30 V48 M${x - 9},30 H${x + 9}" stroke="#2b2b2b" stroke-width="1"/><circle cx="${x}" cy="38" r="22" fill="#ffe7a3" opacity=".22"/>`;
      const manton = l => { const x = l ? 0 : W, s = l ? 1 : -1; return `<path d="M${x},0 H${x + s * 46} Q${x + s * 30},60 ${x + s * 38},132 H${x} Z" fill="#8e1b1f"/><path d="M${x + s * 14},0 Q${x + s * 8},66 ${x + s * 16},132 M${x + s * 30},0 Q${x + s * 20},66 ${x + s * 28},132" stroke="#5c0f13" stroke-width="2" fill="none"/><path d="M${x + s * 38},132 l${-s * 3},-10 l${-s * 3},10 l${-s * 3},-10 l${-s * 3},10" stroke="#d9a441" stroke-width="1.2" fill="none"/>`; };
      return `<defs>${suelo(u + 'piso', '#5e3b20', '#9a6738')}</defs>
<rect x="0" y="0" width="${W}" height="${SUELO_A + 4}" fill="#efe6d2"/>
${azulejos}<rect x="0" y="120" width="${W}" height="12" fill="#8a3b22"/>
${farol(130)}${farol(270)}${manton(true)}${manton(false)}
${piso(u + 'piso')}${tablas('#3f2614', '.55')}`;
    } },
    // Caribe: atardecer, mar, palmeras y una guirnalda de bombillas de colores sobre una tarima de playa
    latino: { borde: '#2a1830', svg: u => {
      const col = ['#ff5a5f', '#ffd23f', '#3ec1d3', '#7bd389', '#ff8c42'];
      let bombillas = '';
      for (let i = 0; i <= 16; i++) { const x = i * 25, y = 10 + 18 * Math.sin((i % 8) / 8 * Math.PI); bombillas += `<circle cx="${x}" cy="${r1(y + 4)}" r="3.2" fill="${col[i % 5]}"/><circle cx="${x}" cy="${r1(y + 4)}" r="7" fill="${col[i % 5]}" opacity=".25"/>`; }
      const palmera = (x, s) => `<g transform="translate(${x} ${SUELO_A}) scale(${s} 1)"><path d="M0,0 Q6,-50 22,-92" stroke="#1d1133" stroke-width="7" fill="none" stroke-linecap="round"/><g fill="#1d1133"><path d="M22,-92 Q50,-104 72,-84 Q46,-92 22,-90 Z"/><path d="M22,-92 Q34,-122 58,-124 Q38,-110 22,-90 Z"/><path d="M22,-92 Q0,-118 -24,-110 Q2,-104 22,-90 Z"/><path d="M22,-92 Q-6,-90 -22,-70 Q2,-84 22,-90 Z"/><path d="M22,-92 Q40,-80 46,-56 Q32,-78 22,-90 Z"/></g></g>`;
      return `<defs><linearGradient id="${u}cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b5a"/><stop offset=".55" stop-color="#c2457a"/><stop offset="1" stop-color="#f6a04d"/></linearGradient>${suelo(u + 'piso', '#7a4a26', '#c08a4f')}</defs>
<rect x="0" y="0" width="${W}" height="${SUELO_A + 4}" fill="url(#${u}cielo)"/>
<circle cx="${W / 2}" cy="112" r="38" fill="#ffd36b" opacity=".85"/>
<rect x="0" y="106" width="${W}" height="${SUELO_A - 104}" fill="#24607e"/>
<path d="M150,112 H250 M165,118 H235 M180,124 H220" stroke="#ffd36b" stroke-width="1.5" opacity=".7"/>
${palmera(14, 1)}${palmera(W - 14, -1)}
<path d="${Array.from({ length: 2 }, (_, k) => `M${k * 200},10 Q${k * 200 + 100},${46} ${k * 200 + 200},10`).join(' ')}" stroke="#1d1133" stroke-width="1" fill="none"/>
${bombillas}${piso(u + 'piso')}${tablas('#4a2c14', '.5')}`;
    } },
    // Canción de autor: rincón pequeño, pared de ladrillo, bombillas colgando y una alfombra
    autor: { borde: '#1f1712', svg: u => {
      const bombilla = (x, y) => `<line x1="${x}" y1="0" x2="${x}" y2="${y}" stroke="#1a1310" stroke-width="1"/><rect x="${x - 2.5}" y="${y}" width="5" height="5" fill="#3a2f28"/><ellipse cx="${x}" cy="${y + 11}" rx="5" ry="7" fill="#ffd98a"/><circle cx="${x}" cy="${y + 11}" r="24" fill="url(#${u}brillo)"/>`;
      return `<defs><pattern id="${u}lad" width="36" height="16" patternUnits="userSpaceOnUse"><rect width="36" height="16" fill="#7a3f2b"/><path d="M0,0.5 H36 M0,8.5 H36 M0.5,0 V8 M18.5,8 V16" stroke="#4a2519" stroke-width="1.6"/></pattern>
<radialGradient id="${u}vin" cx=".5" cy=".45" r=".7"><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>
<radialGradient id="${u}brillo"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe3a0" stop-opacity="0"/></radialGradient>${suelo(u + 'piso', '#3a271b', '#6b4a30')}</defs>
<rect x="0" y="0" width="${W}" height="${SUELO_A + 4}" fill="url(#${u}lad)"/>
<rect x="0" y="0" width="${W}" height="${SUELO_A + 4}" fill="url(#${u}vin)"/>
${bombilla(70, 18)}${bombilla(150, 34)}${bombilla(250, 26)}${bombilla(330, 40)}
${piso(u + 'piso')}${tablas('#24170f', '.6')}
<ellipse cx="${W / 2}" cy="228" rx="160" ry="26" fill="#8c3b2f"/><ellipse cx="${W / 2}" cy="228" rx="150" ry="21" fill="none" stroke="#d9a441" stroke-width="2" stroke-dasharray="6 4"/>`;
    } },
    // Estilos: sala de ensayo, paneles de espuma, neones magenta y azul, altavoces y suelo de goma
    estilos: { borde: '#141418', tx: 60, svg: u => {
      let espuma = '';
      [[60, 18], [150, 18], [240, 18]].forEach(([x, y]) => {
        for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const a = x + i * 18 + 10, b = y + j * 18; espuma += `<path d="M${a},${b} h18 v18 Z" fill="#33343c"/><path d="M${a},${b} v18 h18 Z" fill="#25262c"/>`; }
      });
      const altavoz = x => `<rect x="${x}" y="52" width="44" height="80" rx="3" fill="#151519" stroke="#3b3c44" stroke-width="1.5"/><circle cx="${x + 22}" cy="74" r="9" fill="#2b2c33" stroke="#4a4b55"/><circle cx="${x + 22}" cy="74" r="3" fill="#4a4b55"/><circle cx="${x + 22}" cy="108" r="15" fill="#2b2c33" stroke="#4a4b55"/><circle cx="${x + 22}" cy="108" r="5" fill="#4a4b55"/>`;
      return `<defs>${suelo(u + 'piso', '#2f3037', '#4a4b53')}</defs>
<rect x="0" y="0" width="${W}" height="${SUELO_A + 4}" fill="#1f2026"/>
${espuma}
<path d="M14,10 H386" stroke="#D81B60" stroke-width="8" opacity=".25"/><path d="M14,10 H386" stroke="#ff5c9a" stroke-width="2.5"/>
<path d="M14,124 H386" stroke="#2340C7" stroke-width="8" opacity=".3"/><path d="M14,124 H386" stroke="#6f86ff" stroke-width="2.5"/>
${altavoz(6)}${altavoz(W - 50)}
${piso(u + 'piso')}<rect x="60" y="150" width="${W - 120}" height="96" fill="#3c2a44" opacity=".55"/>
<path d="M0,180 H${W} M0,214 H${W}" stroke="#25262c" stroke-width="1" opacity=".6"/>`;
    } },
  };

  /* ---------- Estilos (van con la pieza: la misma en las cuatro webs) ---------- */
  function estilos() {
    if (document.getElementById('estilo-escenario')) return;
    const s = document.createElement('style'); s.id = 'estilo-escenario';
    s.textContent = `
#escenario{display:none}
.en-escenario #escenario{display:block}
.en-escenario .rejilla,.en-escenario .leyenda-pulsos,.en-escenario #circulo{display:none}
.vista-escenario{display:grid;justify-items:center;gap:6px;margin-bottom:10px}
.escenario{direction:ltr;width:min(100%,560px);height:auto;display:block;border-radius:14px;box-shadow:0 6px 20px rgba(0,0,0,.18);font-family:var(--display,inherit)}
.escenario *{stroke-linejoin:round;stroke-linecap:round}
.escenario .e-dib *{stroke:#2a1d14;stroke-width:1.1}
.escenario .e-ma{fill:#c98b4f}.escenario .e-mc{fill:#dba66b}.escenario .e-mo{fill:#7f5129}
.escenario .e-me{fill:#d3d7dc}.escenario .e-mt{fill:#8d939b}.escenario .e-pi{fill:#f3ead6}.escenario .e-pi2{fill:#e4d3ae}
.escenario .e-ne{fill:#26232b}.escenario .e-ca{fill:#e2b48c}.escenario .e-ro{fill:#b8352a}.escenario .e-az{fill:#2f5d9a}
.escenario .e-ve{fill:#3f7d52}.escenario .e-am{fill:#e7b53c}
.escenario .e-dib .e-palo{fill:none;stroke:#55565c;stroke-width:2.2}
.escenario .e-dib .e-linea{fill:none;stroke:#2a1d14;stroke-width:1}
.escenario .e-dib .e-aro{fill:none;stroke:#3a2a20;stroke-width:1.6}
.escenario .e-dib .e-cuerda{stroke:#f4f0e6;stroke-width:.45}
.escenario .e-dib .e-brazo{fill:none;stroke:#e2b48c;stroke-width:7}
.escenario .e-dib .e-manga{fill:none;stroke:#2a1d14;stroke-width:4.5}
.escenario .e-dib .e-baqueta{fill:none;stroke:#a86a35;stroke-width:5}
.escenario .e-dib .e-pandero{fill:#f3ead6;stroke:#c98b4f;stroke-width:4}
.escenario .e-dib .e-borde{fill:none;stroke:#26232b;stroke-width:2.5}
.escenario .e-dib .e-triangulo{fill:none;stroke:#c3c8ce;stroke-width:3}
.escenario .e-dib .e-luz{fill:#ffe46b;stroke:#fff6c2;stroke-width:3;stroke-opacity:.6;opacity:0;pointer-events:none}
.escenario .e-dib .e-luz.e-anillo{fill:none;stroke:#ffe46b;stroke-width:3.5;stroke-opacity:1}
.escenario .e-dib .e-luz.e-rayos,.escenario .e-dib .e-luz.e-flecha{fill:none;stroke:#ffe46b;stroke-width:2.6;stroke-opacity:1}
.escenario .e-dib .e-luz.e-cuerda-luz{stroke:#ffe46b;stroke-width:2.2;stroke-opacity:1}
.escenario .e-dib .e-luz.e-triangulo-luz{fill:none;stroke:#ffe46b;stroke-width:4.5;stroke-opacity:1}
.escenario .e-grupo{cursor:pointer}
.escenario .e-grupo.mudo .e-dib{opacity:.35}
.escenario .e-parte.mudo{opacity:.3}
.escenario .e-dib .e-baq{stroke:#8a5427;stroke-width:3.4}
.escenario .e-grupo.mudo .palito{opacity:.35}
.escenario .e-foco{opacity:0;pointer-events:none}
.escenario .e-tit{font:600 9px var(--body,sans-serif);letter-spacing:1.5px;fill:#f6e9d2;opacity:.75}
.escenario .e-n{font-size:17px;fill:#f6e9d2;font-variant-numeric:tabular-nums}
.escenario.e-flamenco .e-tit,.escenario.e-flamenco .e-n{fill:#5a2a1a;opacity:1}
.escenario .e-bombilla{fill:#3d3328;stroke:#140f0b;stroke-width:1}
.escenario .e-bombilla.fuerte{stroke:#ffe46b;stroke-width:1.6}
.escenario .e-num text{font-size:11px;fill:#b9a88c;text-anchor:middle;font-variant-numeric:tabular-nums}
.escenario .e-num.fuerte text{fill:#f6e9d2;font-weight:700}
.escenario .e-num.on .e-bombilla{fill:#ffd23f}
.escenario .e-num.on[data-f="fuerte"] .e-bombilla{fill:#fff1a8;stroke:#ff9d2e;stroke-width:2.2}
.escenario .e-num.on[data-f="suave"] .e-bombilla{fill:#c9a24a}
.escenario .e-num.on[data-f="silencio"] .e-bombilla{fill:#3d3328;stroke:#ffd23f;stroke-dasharray:3 2}
.escenario .e-num.on text{fill:#fff}
.escenario .e-num.on .e-halo{opacity:.5}
.escenario .e-halo{fill:#ffd23f;opacity:0}
.anillos.e-ley .inst i{background:#bba98f;transition:background .15s}
.anillos.e-ley .inst.suena i{background:#f2b21b;box-shadow:0 0 0 3px rgba(242,178,27,.35);transition:none}
@media (prefers-reduced-motion:reduce){.anillos.e-ley .inst i{transition:none}}`;
    document.head.appendChild(s);
  }

  function crear(m, o) {
    o = o || {};
    estilos();
    const nT = m.pulsosPorCompas, sub = m.subdivision, total = nT * sub;
    const acentos = m.acentos || [1];
    const etiqueta = i => (m.etiquetas ? m.etiquetas[i] : i + 1);
    const pistas = Object.keys(m.pistas || {});
    const propio = (window.MusicaApp && window.MusicaApp.escenario) || {};
    const PAL = window.Palitos; // sin palitos.js se dibuja como antes, solo los instrumentos
    const grupoDe = p => propio[p] || (PAL && (p === 'palmaClara' || p === 'palmaSorda') ? p : GRUPO[p]) || (DIBUJOS[p] ? p : 'tambor');
    const uid = 'esc' + Math.random().toString(36).slice(2, 7);

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'escenario');
    svg.setAttribute('role', 'img');
    const mk = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; };

    // Fondo: telón, bambalina y suelo de tablas
    const defs = mk('defs', {});
    defs.innerHTML = `<linearGradient id="${uid}t" x1="0" x2="1"><stop offset="0" stop-color="#4a0f14"/><stop offset=".5" stop-color="#7d1a20"/><stop offset="1" stop-color="#4a0f14"/></linearGradient>
<linearGradient id="${uid}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4424"/><stop offset="1" stop-color="#a8733f"/></linearGradient>
<linearGradient id="${uid}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c4" stop-opacity=".9"/><stop offset="1" stop-color="#fff4c4" stop-opacity="0"/></linearGradient>
<radialGradient id="${uid}c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4c4" stop-opacity=".55"/><stop offset="1" stop-color="#fff4c4" stop-opacity="0"/></radialGradient>`;
    // Cada web con su escenario (14-dic, Lito: «los fondos más específicos a cada app»)
    const web = (window.MusicaApp && window.MusicaApp.web) || '';
    const fondo = FONDOS[web] || FONDOS.flamenco;
    const fd = mk('g', { class: 'e-fondo' });
    fd.innerHTML = fondo.svg(uid);
    svg.classList.add('e-' + (FONDOS[web] ? web : 'flamenco'));
    mk('rect', { x: 0, y: BORDE, width: W, height: H - BORDE, fill: fondo.borde });
    mk('rect', { x: 0, y: BORDE, width: W, height: 3, fill: '#0e0b0a' });

    // Instrumentos: un grupo por instrumento, con solo las pistas de este marcaje
    const grupos = [], porGrupo = {};
    pistas.forEach(p => { const g = grupoDe(p); if (!porGrupo[g]) { porGrupo[g] = []; grupos.push(g); } porGrupo[g].push(p); });
    const luces = {};      // pista → [elementos que se encienden]
    const focos = {};      // pista → foco de su instrumento
    const gruposEl = {};   // instrumento → <g>
    const partes = {};     // pista → elementos que se apagan al silenciarla
    const capa = mk('g', {});
    // Reparto: cada instrumento con su palito y ninguno repetido mientras queden libres
    const reparto = {}, golpea = {}, musicos = [];
    if (PAL) {
      const libres = Object.keys(PAL.LISTA), quitar = q => { const i = libres.indexOf(q); if (i >= 0) libres.splice(i, 1); return i >= 0; };
      grupos.forEach(g => { if (quitar(QUIEN[g])) reparto[g] = QUIEN[g]; });
      grupos.forEach(g => { if (!reparto[g]) reparto[g] = libres.shift() || QUIEN[g] || 'dani'; });
    }
    // Un músico: lleva las manos al golpe de una vez y las devuelve a su sitio poco a poco
    function musico(gid, ps, pose, detras, delante, enMano, res) {
      const golpes = {}, x = pose.x || 0, vara = {};
      ps.forEach(p => {
        let g = pose.golpes === 'congas' ? { congaAbierta: { d: [-1, -75] }, congaSlap: { i: [-1, -75] }, tumbadora: { d: [1, -69] } }[p] : pose.golpes[p] || pose.golpes['*'] || {};
        if (pose.golpes === 'congas') { // la conga queda a la izquierda si también suena la tumbadora
          const dos = ps.includes('tumbadora') && ps.length > 1, cx = p === 'tumbadora' ? (dos ? 15 : 0) : (dos ? -18 : 0);
          g = Object.fromEntries(Object.entries(g).map(([m, q]) => [m, [cx + (m === 'd' ? 4 : -4), q[1]]]));
        }
        golpes[p] = g;
      });
      ['d', 'i'].forEach(m => { if (pose.varas === true || pose.varas === m) vara[m] = pose.varas === 'd' ? { alza: [-4, -17], punta: [-14, -3] } : BAQUETA(m === 'd' ? 1 : -1, pose.bola); });
      // Con baqueta la mano se queda donde la punta llega al parche; hacia dentro si el golpe está lejos
      ps.forEach(p => ['d', 'i'].forEach(m => {
        const q = golpes[p][m]; if (!q || !vara[m] || pose.varas !== true) return;
        const s = q[0] < x - 20 ? -1 : q[0] > x + 20 ? 1 : (m === 'd' ? -1 : 1);
        golpes[p] = Object.assign({}, golpes[p], { [m]: [q[0] - s * 13, q[1] - 9], ['s' + m]: s });
      }));
      const reposo = {};
      ['d', 'i'].forEach((m, k) => {
        const r = pose.reposo && pose.reposo[m]; if (r) { reposo[m] = r; return; }
        const qs = ps.map(p => golpes[p][m]).filter(Boolean), alza = pose.alza || 12;
        const primero = ps.map(p => golpes[p]).find(g => g[m]);
        if (gid.startsWith('palma')) reposo[m] = [k ? -15 : 15, golpes[ps[0]][m][1] - 3];
        else if (qs.length) reposo[m] = [qs.reduce((s, q) => s + q[0], 0) / qs.length, qs.reduce((s, q) => s + q[1], 0) / qs.length - alza];
        else reposo[m] = [x + (k ? -20 : 20), -52 - (pose.alto || 0)];
        if (vara[m] && pose.varas === true && primero && primero['s' + m]) vara[m] = BAQUETA(primero['s' + m], pose.bola);
      });
      const pal = PAL.crear(reparto[gid], detras, delante, { x, alto: pose.alto, sentado: pose.sentado, varas: vara });
      const est = { d: reposo.d, i: reposo.i, kd: 0, ki: 0, baile: 0, canta: 0, signo: 1 };
      const pintar = () => {
        const p = {};
        ['d', 'i'].forEach(m => {
          const k = est['k' + m], a = reposo[m], b = est[m];
          p[m] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
          const q = enMano[m]; if (q) q[0].setAttribute('transform', `translate(${r1(p[m][0] - q[1])} ${r1(p[m][1] - q[2])})`);
        });
        pal.poner({ d: p.d, i: p.i, kd: est.kd, ki: est.ki, bote: est.baile * 4, ladeo: est.signo * est.baile * 7, boca: pose.canta ? est.canta : 0 });
      };
      pintar();
      return {
        golpe(p, v) {
          const g = golpes[p] || {};
          ['d', 'i'].forEach(m => { if (g[m]) { est[m] = g[m]; est['k' + m] = 1; } });
          est.canta = 1; est.baile = Math.max(est.baile, 0.4 + v * 0.6);
        },
        pulso(i) { est.signo = i % 2 ? -1 : 1; est.baile = Math.max(est.baile, 0.55); },
        // dt en ms; devuelve si aún se mueve
        paso(dt) {
          est.kd *= Math.exp(-dt / 75); est.ki *= Math.exp(-dt / 75); est.canta *= Math.exp(-dt / 200); est.baile *= Math.exp(-dt / 130);
          const vivo = Math.max(est.kd, est.ki, est.baile, est.canta) > 0.02;
          if (!vivo) est.kd = est.ki = est.baile = est.canta = 0;
          pintar(); return vivo;
        },
        quieto() { est.kd = est.ki = est.baile = est.canta = 0; pintar(); },
        ps,
      };
    }
    const dibujados = grupos.map(gid => {
      const ps = porGrupo[gid], g = mk('g', { class: 'e-grupo', 'data-grupo': gid }, capa);
      const tit = mk('title', {}, g); tit.textContent = ps.map(p => t((o.nombres && o.nombres[p]) || p)).join(' · ');
      const foco = mk('ellipse', { class: 'e-foco', fill: `url(#${uid}c)` }, g);
      const cono = mk('path', { class: 'e-foco', fill: `url(#${uid}f)` }, g);
      const cuerpo = mk('g', {}, g);
      const detras = PAL && mk('g', {}, cuerpo), dib = mk('g', { class: 'e-dib' }, cuerpo), delante = PAL && mk('g', {}, cuerpo);
      const pose = PAL && (TOCA[gid] || (gid.startsWith('palma') ? TOCA.palma : TOCA.tambor));
      const sinPie = !!(pose && (pose.lleva || pose.gira));
      let donde = dib;
      const d = (tag, a, cl) => {
        const e = mk(tag, a, donde); if (cl) e.setAttribute('class', cl);
        // en la mano no hacen falta ni el soporte ni la bandeja
        if (sinPie && (cl === 'e-palo' || (pose.lleva && cl === 'e-mo'))) e.remove();
        return e;
      };
      const luz = (p, tag, a) => {
        if (!ps.includes(p) || (pose && pose.gira && a.class === 'e-flecha')) return;
        const e = mk(tag, a, donde); e.setAttribute('class', 'e-luz' + (a.class ? ' ' + a.class : ''));
        (luces[p] = luces[p] || []).push(e);
      };
      const enMano = {}, grupoMano = (m, fn) => { const antes = donde; donde = mk('g', {}, dib); enMano[m] = [donde, 0, 0]; fn(); donde = antes; };
      const usa = p => ps.includes(p);
      let res;
      const propioP = pose && CON_PALITO[gid.startsWith('palma') ? 'palma' : gid];
      if (propioP) res = propioP(d, usa, luz, ps, grupoMano) || pose.tam;
      else {
        const dibujar = () => { res = (DIBUJOS[gid] || DIBUJOS.tambor)(d, usa, luz, ps); };
        if (pose && pose.lleva) { grupoMano(pose.lleva.m, dibujar); enMano[pose.lleva.m][1] = pose.lleva.c[0]; enMano[pose.lleva.m][2] = pose.lleva.c[1]; }
        else if (pose && pose.gira) { const q = pose.gira; donde = mk('g', { transform: `translate(${q.a}) rotate(${q.g}) scale(${q.s}) translate(${-q.c[0]} ${-q.c[1]})` }, dib); dibujar(); donde = dib; }
        else dibujar();
      }
      if (pose) {
        res = pose.tam ? [pose.tam[0], pose.tam[1], 0] : [Math.max(res[0], 60), Math.max(res[1], 104 + (pose.alto || 0)), res[2] || 0];
        musicos.push(musico(gid, ps, pose, detras, delante, enMano, res));
      }
      ps.forEach(p => { focos[p] = [foco, cono]; });
      gruposEl[gid] = g;
      return { gid, g, dib: cuerpo, foco, cono, w: res[0], h: res[1], cx: res[2] || 0, fondo: FONDO[gid] || 0, ps };
    });

    // Colocación: una fila si caben; si no, los grandes al fondo (más pequeños) y el resto delante
    const HUECO = 16, ANCHO = W - 24;
    const ancho = fila => fila.reduce((s, x) => s + x.w, 0) + HUECO * Math.max(0, fila.length - 1);
    let filas;
    if (dibujados.length < 4 || (dibujados.length === 4 && ancho(dibujados) * 0.9 <= ANCHO)) filas = [dibujados];
    else {
      const orden = dibujados.slice().sort((a, b) => b.fondo - a.fondo || b.h - a.h);
      const fondo = [], delante = [], mitad = ancho(dibujados) / 2;
      orden.forEach(x => ((ancho(fondo) < mitad && (x.fondo || !fondo.length)) ? fondo : delante).push(x));
      if (!delante.length) delante.push(fondo.pop());
      filas = [fondo, delante];
    }
    const situar = (it, cx, base, esc) => {
      it.x = cx;
      it.dib.setAttribute('transform', `translate(${r1(cx - it.cx * esc)} ${base}) scale(${r1(esc * 100) / 100})`);
      const ancho2 = it.w * esc * 0.62;
      it.foco.setAttribute('cx', r1(cx)); it.foco.setAttribute('cy', r1(base - 2));
      it.foco.setAttribute('rx', r1(Math.max(26, it.w * esc * 0.7))); it.foco.setAttribute('ry', r1(Math.max(8, 10 * esc)));
      it.cono.setAttribute('d', `M${r1(cx - 7)},0 L${r1(cx + 7)},0 L${r1(cx + ancho2)},${r1(base - 2)} L${r1(cx - ancho2)},${r1(base - 2)} Z`);
    };
    // Fila juntita y centrada, lo más ancho en el centro; devuelve dónde quedó cada uno
    const colocar = (fila, base, escMax, altoMax) => {
      const o2 = fila.slice().sort((a, b) => b.w - a.w), centrada = [];
      o2.forEach((x, i) => (i % 2 ? centrada.unshift(x) : centrada.push(x)));
      const hMax = Math.max(...fila.map(x => x.h));
      const esc = Math.min(escMax, ANCHO / ancho(fila), altoMax / hMax);
      let x = W / 2 - (ancho(fila) * esc) / 2;
      return centrada.map(it => {
        const cx = x + (it.w * esc) / 2;
        situar(it, cx, base, esc);
        x += (it.w + HUECO) * esc;
        return [cx - (it.w * esc) / 2, cx + (it.w * esc) / 2];
      });
    };
    if (PAL && filas.length > 1) {
      // Con palitos: dos filas al tresbolillo, como en la foto de una banda, con los grandes detrás (el primero de la izquierda, delante: arriba va el número de compás)
      const orden = dibujados.slice().sort((a, b) => b.fondo - a.fondo || b.h - a.h), n = orden.length;
      filas = [orden.slice(0, Math.floor(n / 2)), orden.slice(Math.floor(n / 2))];
      const hueco = (W - 30) / n;
      filas.forEach((fila, f) => fila.forEach((it, i) => {
        const esc = Math.min(f ? 1.05 : 1, (f ? 118 : 136) / it.h, (hueco * 2 - 6) / it.w), mitad = it.w * esc / 2;
        const cx = 15 + hueco * (2 * i + (f ? 0 : 1) + 0.5);
        situar(it, Math.min(W - 8 - mitad, Math.max(8 + mitad, cx)), f ? BORDE - 8 : SUELO_A + 42, esc);
      }));
    } else if (filas.length === 1) colocar(filas[0], BORDE - 14, 1.6, BORDE - 14 - 26);
    else {
      // Los de delante, en los huecos que dejan los del fondo (así no se tapan), y si no caben, repartidos
      const sitios = colocar(filas[0], SUELO_A + 50, 1.15, SUELO_A + 50 - 22);
      const fila = filas[1], base = BORDE - 10;
      const hMax = Math.max(...fila.map(x => x.h)), wMax = Math.max(...fila.map(x => x.w));
      const huecos = [];
      for (let i = 0; i <= sitios.length; i++) {
        const a = i ? sitios[i - 1][1] : 12, b = i < sitios.length ? sitios[i][0] : W - 12;
        huecos.push([(a + b) / 2, b - a]);
      }
      let xs;
      if (fila.length <= huecos.length) {
        xs = huecos.slice().sort((a, b) => b[1] - a[1]).slice(0, fila.length).map(h => h[0]).sort((a, b) => a - b);
        // que no se pisen entre ellos
        for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + wMax);
      } else xs = fila.map((_, i) => 12 + (ANCHO / fila.length) * (i + 0.5));
      const sep = xs.length > 1 ? Math.min(...xs.slice(1).map((x, i) => x - xs[i])) : ANCHO;
      const esc = Math.min(1.25, 110 / hMax, (sep - 8) / wMax);
      fila.forEach((it, i) => situar(it, Math.min(W - 12 - it.w * esc / 2, Math.max(12 + it.w * esc / 2, xs[i])), base, esc));
    }
    // Los de delante se dibujan encima de los del fondo
    if (filas.length > 1) filas[1].forEach(it => capa.appendChild(it.g));

    // Compás y candilejas (los números del compás en el borde del escenario)
    const tc = mk('text', { x: fondo.tx || 12, y: 46, class: 'e-tit' }); tc.textContent = t('Compás').toUpperCase();
    const nc = mk('text', { x: fondo.tx || 12, y: 66, class: 'e-n' }); nc.textContent = o.compas != null ? o.compas : '0';
    const nums = [], paso = (W - 24) / nT, rb = Math.min(8, paso / 2 - 3);
    for (let i = 0; i < nT; i++) {
      const n = etiqueta(i), x = 12 + paso * (i + 0.5), y = BORDE + 13;
      const p = o.pulsos && o.pulsos[i];
      const g = mk('g', { class: 'e-num' + (acentos.includes(n) ? ' fuerte' : ''), 'data-f': (p && p.dataset.f) || 'medio' });
      mk('circle', { cx: r1(x), cy: y - 2, r: rb + 6, class: 'e-halo' }, g);
      mk('circle', { cx: r1(x), cy: y - 2, r: rb, class: 'e-bombilla' + (acentos.includes(n) ? ' fuerte' : '') }, g);
      const tx = mk('text', { x: r1(x), y: y + 25 }, g); tx.textContent = n;
      nums.push(g);
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H + 10}`);
    mk('rect', { x: 0, y: H, width: W, height: 10, fill: fondo.borde });

    // Leyenda: un botón por pista (abre el ajuste de sonido, como en las otras vistas) que se enciende al sonar
    const caja = document.createElement('div'); caja.className = 'vista-escenario';
    caja.appendChild(svg);
    const botones = {};
    const orden = []; dibujados.slice().sort((a, b) => a.x - b.x).forEach(it => orden.push(...it.ps));
    if (orden.length) {
      const ley = document.createElement('div'); ley.className = 'anillos e-ley';
      orden.forEach(inst => {
        const bt = document.createElement('button'); bt.type = 'button';
        bt.className = 'inst'; bt.dataset.inst = inst;
        bt.setAttribute('aria-haspopup', 'dialog');
        bt.innerHTML = '<i aria-hidden="true"></i>';
        bt.append((o.nombres && o.nombres[inst]) || inst);
        bt.appendChild(document.createElement('small'));
        ley.appendChild(bt); botones[inst] = bt;
      });
      caja.appendChild(ley);
    }
    svg.setAttribute('aria-label', orden.map(p => t((o.nombres && o.nombres[p]) || p)).join(', '));
    // Tocar un instrumento del escenario = tocar su botón
    dibujados.forEach(it => it.g.addEventListener('click', e => { const b = botones[it.ps[0]]; if (b) { e.stopPropagation(); b.click(); } }));

    const mudo = {}, anims = new Map();
    const fundido = (el, pico, dur) => {
      const a0 = anims.get(el); if (a0) a0.cancel();
      if (!el.animate) return;
      anims.set(el, el.animate([{ opacity: pico }, { opacity: 0 }], { duration: dur, easing: 'ease-out' }));
    };
    const destellos = {};
    let ultPulso = null;
    // Los músicos solo se repintan mientras alguno se mueve
    const deQuien = {}; musicos.forEach(q => q.ps.forEach(p => { deQuien[p] = q; }));
    const quietos = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    let cuadro = 0, antes = 0;
    const animar = ahora => {
      const dt = Math.min(60, Math.max(0, ahora - antes)); antes = ahora;
      cuadro = musicos.map(q => q.paso(dt)).some(Boolean) ? requestAnimationFrame(animar) : 0;
    };
    const mover = () => { if (!cuadro && musicos.length && !quietos) { antes = performance.now(); cuadro = requestAnimationFrame(animar); } };
    return {
      el: caja,
      marcar(pasoN, pulso) {
        if (pasoN != null && pasoN >= 0 && pasoN < total && caja.offsetParent !== null) {
          if (!quietos && pulso !== ultPulso) { musicos.forEach(q => { if (!q.ps.every(p => mudo[p])) q.pulso(pulso); }); mover(); }
          const vistos = new Set();
          pistas.forEach(p => {
            const v = m.pistas[p][pasoN];
            if (!(v > 0) || mudo[p]) return;
            const pico = Math.min(1, 0.35 + v * 0.65);
            (luces[p] || []).forEach(e => fundido(e, pico, 160 + v * 200));
            if (deQuien[p] && !quietos) { deQuien[p].golpe(p, v); mover(); }
            const f = focos[p];
            if (f && !vistos.has(f)) { vistos.add(f); fundido(f[0], pico, 320); fundido(f[1], pico * 0.8, 320); }
            const b = botones[p];
            if (b) { b.classList.add('suena'); clearTimeout(destellos[p]); destellos[p] = setTimeout(() => b.classList.remove('suena'), 120); }
          });
        }
        if (pulso !== ultPulso) { nums.forEach((g, i) => g.classList.toggle('on', i === pulso)); ultPulso = pulso; }
      },
      compas(n) { nc.textContent = n; },
      apagar() {
        anims.forEach(a => a.cancel()); anims.clear();
        cancelAnimationFrame(cuadro); cuadro = 0; musicos.forEach(q => q.quieto());
        nums.forEach(g => g.classList.remove('on')); ultPulso = null;
        Object.values(botones).forEach(b => b.classList.remove('suena'));
      },
      mudos(estaMudo) {
        pistas.forEach(p => { mudo[p] = !!estaMudo(p); (luces[p] || []).forEach(e => e.classList.toggle('mudo', mudo[p])); });
        dibujados.forEach(it => it.g.classList.toggle('mudo', it.ps.every(p => mudo[p])));
      },
    };
  }

  window.CompasEscenario = { crear };

  // Texto nuevo («En escenario», el botón de la vista) en los 62 idiomas
  const TEXTOS = {
    en: 'On stage', zh: '舞台', 'zh-TW': '舞台', hi: 'मंच पर', ar: 'على المسرح', fr: 'Sur scène', bn: 'মঞ্চে', pt: 'No palco',
    ru: 'На сцене', ur: 'اسٹیج پر', id: 'Di panggung', de: 'Auf der Bühne', ja: 'ステージ', mr: 'मंचावर', te: 'వేదికపై',
    tr: 'Sahnede', ta: 'மேடையில்', vi: 'Trên sân khấu', ko: '무대', tl: 'Sa entablado', fa: 'روی صحنه', ha: 'A kan dandamali',
    sw: 'Jukwaani', jv: 'Ing panggung', it: 'Sul palco', pa: 'ਸਟੇਜ ਉੱਤੇ', gu: 'મંચ પર', th: 'บนเวที', kn: 'ವೇದಿಕೆಯಲ್ಲಿ',
    bho: 'मंच पर', am: 'በመድረክ', yo: 'Lórí ìtàgé', ms: 'Di pentas', ps: 'په سټېج', my: 'စင်ပေါ်', or: 'ମଞ୍ଚରେ',
    pl: 'Na scenie', ml: 'വേദിയിൽ', mai: 'मंचपर', uz: 'Sahnada', sd: 'اسٽيج تي', uk: 'На сцені', su: 'Di panggung',
    ig: 'N’ihu ogbo', ne: 'मञ्चमा', az: 'Səhnədə', zu: 'Esiteji', ceb: 'Sa entablado', nl: 'Op het podium',
    ca: 'A l’escenari', eu: 'Agertokian', gl: 'No escenario', sv: 'På scen', fi: 'Lavalla', da: 'På scenen', no: 'På scenen',
    el: 'Στη σκηνή', cs: 'Na pódiu', hu: 'Színpadon', ro: 'Pe scenă', he: 'על הבמה',
  };
  (function traducir() {
    const I = window.I18N, tx = I && TEXTOS[I.lang];
    if (tx && I.add) I.add({ 'En escenario': tx });
  })();
})();
