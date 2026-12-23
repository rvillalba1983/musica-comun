/* Palitos: los monigotes de goma de los reels, para usarlos dentro de las apps (23-dic, Lito: «cada
 * instrumento con un monigote» en la vista escenario). Común a todas las apps.
 * Los personajes son los mismos dibujos de los reels (cabeza en una rejilla de 160x220, centro 80,62).
 *
 * Palitos.LISTA                      → { paco, lola, nico, rocky, afi, rita, dani, profe } con nom, color y cab
 * Palitos.crear(quien, detras, delante, pose) → { poner({ d, i, bote, ladeo, boca }) }
 *   detras / delante: <g> de SVG para el cuerpo y para los brazos (entre los dos va el instrumento)
 *   pose: { x, alto, sentado, reposo: { d:[x,y], i:[x,y] }, varas: { d: {…}, i: {…} } }
 *     suelo en y=0; de pie mide unos 95; alto = cuánto se estiran las piernas; sentado = altura del asiento
 *     varas: baqueta de cada mano, { alza:[dx,dy], punta:[dx,dy], bola }: va de alza a punta con el golpe
 *   poner: manos en coordenadas del escenario; kd y ki (0 a 1) bajan la baqueta de cada mano */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#222', PAPEL = '#fbf7ee';
  const C = { red: '#e4572e', amber: '#f2b544', coral: '#ef8354', green: '#4caf7a', teal: '#2aa39a', purple: '#9b7fd1', pink: '#f06fa8' };
  const st = (w, c = INK) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  const ojos = `<circle cx="70" cy="62" r="3.4" fill="${INK}"/><circle cx="90" cy="62" r="3.4" fill="${INK}"/>`;
  const LISTA = {
    paco: { nom: 'Paco', color: C.red,
      cab: `<path d="M56 52q2-34 26-30q22-4 24 30q-10-14-26-14t-24 14z" fill="${INK}"/><path d="M56 62v16M104 62v16" ${st(5)}/><path d="M64 53l10 4M96 53l-10 4" ${st(3)}/>${ojos}<path d="M68 73q12 7 24 -2" ${st(4)}/><circle fill="${C.red}" cx="106" cy="36" r="8"/><circle fill="#b33" cx="106" cy="36" r="3"/>` },
    lola: { nom: 'Lola', color: C.coral,
      cab: `<path d="M56 44q4-28 24-28t24 28z" fill="${C.coral}"/><ellipse fill="${C.coral}" cx="80" cy="44" rx="42" ry="8"/>${ojos}<path d="M63 58l-4-3M67 56l-2-4M93 56l2-4M97 58l4-3" ${st(2)}/><path d="M66 71q14 14 28 0z" fill="${C.red}"/>` },
    nico: { nom: 'Nico', color: C.teal,
      cab: `<path d="M55 50q2-28 25-28t25 28z" fill="${C.teal}"/><circle cx="80" cy="20" r="6" fill="${C.teal}"/><circle cx="70" cy="60" r="8" ${st(3)}/><circle cx="90" cy="60" r="8" ${st(3)}/><path d="M78 60h4" ${st(3)}/><circle cx="70" cy="60" r="2.4" fill="${INK}"/><circle cx="90" cy="60" r="2.4" fill="${INK}"/><path d="M57 68q2 36 23 36t23-36q-8 14-23 14t-23-14z" fill="${INK}"/>` },
    rocky: { nom: 'Rocky', color: C.pink,
      cab: `<path d="M62 40l6-24 8 16 4-22 4 22 8-16 6 24z" fill="${C.pink}"/><path d="M54 62q0-36 26-36t26 36" ${st(4)}/><rect x="47" y="55" width="11" height="22" rx="4" fill="${INK}"/><rect x="102" y="55" width="11" height="22" rx="4" fill="${INK}"/><path d="M62 56h36v10q-4 4-16 0q-12 4-20 0z" fill="${INK}"/><path d="M66 77q14 6 28 -2" ${st(5)}/>` },
    afi: { nom: 'Afi', color: C.purple,
      cab: `<ellipse fill="${C.purple}" stroke="${INK}" stroke-width="3" cx="48" cy="64" rx="10" ry="16"/><ellipse fill="${C.purple}" stroke="${INK}" stroke-width="3" cx="112" cy="64" rx="10" ry="16"/><path d="M72 36V12M88 36V12M72 12q8 8 16 0" ${st(4)}/><circle cx="70" cy="58" r="7.5" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="90" cy="58" r="7.5" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="71" cy="59" r="3" fill="${INK}"/><circle cx="91" cy="59" r="3" fill="${INK}"/><ellipse cx="80" cy="76" rx="5" ry="6" fill="${INK}"/>` },
    rita: { nom: 'Rita', color: C.red,
      cab: `<rect fill="${C.red}" x="54" y="40" width="52" height="9" rx="4"/><path d="M106 44l12 -6M106 46l12 6" ${st(4, C.red)}/><path d="M64 62h12M84 62h12M66 68q4 3 8 0M86 68q4 3 8 0" ${st(3)}/><path d="M68 79q4-5 8 0t8 0t8 0" ${st(3)}/><path fill="${C.teal}" d="M112 48q8 10 0 14q-8-4 0-14z"/>` },
    dani: { nom: 'Dani', color: C.green,
      cab: `<path d="M56 48q2-26 24-26t24 26z" fill="${C.green}"/><path d="M82 48h34" ${st(7)}/><circle cx="70" cy="62" r="3.4" fill="${INK}"/><path d="M84 62h12" ${st(3.5)}/><path d="M68 72q12 12 24 0" ${st(4)}/><path d="M54 66q-6 16 14 20" ${st(3)}/><circle cx="68" cy="86" r="4.5" fill="${INK}"/>` },
    profe: { nom: 'El Profe', color: C.purple,
      cab: `<path d="M46 38l34-16 34 16-34 16z" fill="${INK}"/><path d="M112 38v18" ${st(3)}/><circle cx="112" cy="58" r="4.5" fill="${C.amber}"/><circle cx="70" cy="66" r="10" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="90" cy="66" r="10" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="71" cy="67" r="3" fill="${INK}"/><circle cx="91" cy="67" r="3" fill="${INK}"/><path d="M60 49l13-4M100 49l-13-4" ${st(3.5)}/><ellipse cx="80" cy="83" rx="4.5" ry="3.5" fill="${INK}"/>` },
  };

  function estilos() {
    if (document.getElementById('estilo-palitos')) return;
    const s = document.createElement('style'); s.id = 'estilo-palitos';
    // El borde claro (como una pegatina) hace que la tinta se vea también sobre fondos oscuros
    s.textContent = `.palito path,.palito line{stroke-linecap:round;stroke-linejoin:round}
.palito .p-borde *{stroke:${PAPEL}!important;stroke-width:11px!important;fill:${PAPEL}!important}
.palito .p-b{fill:none;stroke:${PAPEL};stroke-width:7.5}
.palito .p-t{fill:none;stroke:${INK};stroke-width:4.2}
.palito .p-mano{fill:${PAPEL};stroke:${INK};stroke-width:1.8}
.palito .p-vb{stroke:${PAPEL};stroke-width:5}
.palito .p-v{stroke:#8a5427;stroke-width:2.6}
.palito .p-bola{fill:${PAPEL};stroke:${INK};stroke-width:1.4}`;
    document.head.appendChild(s);
  }

  const r1 = v => Math.round(v * 10) / 10;
  function crear(quien, detras, delante, pose) {
    estilos();
    const c = LISTA[quien] || LISTA.paco, x0 = pose.x || 0, asiento = pose.sentado || 0, alto = pose.alto || 0;
    const mk = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
    const doble = p => { const b = mk('path', { class: 'p-b' }, p), t = mk('path', { class: 'p-t' }, p); return d => { b.setAttribute('d', d); t.setAttribute('d', d); }; };
    const fuera = mk('g', { class: 'palito' }, detras), encima = mk('g', { class: 'palito' }, delante);
    const cadera = asiento ? -asiento - 3 : -29 - alto;
    // Sentado, las piernas cuelgan por delante del asiento, una a cada lado
    const piernas = doble(asiento ? encima : fuera), tronco = doble(fuera);
    const cabeza = mk('g', {}, fuera);
    const boca = `<ellipse class="p-boca" cx="80" cy="79" rx="8" ry="9" fill="${C.red}" stroke="${INK}" stroke-width="3" visibility="hidden"/>`;
    cabeza.innerHTML = `<g class="p-borde"><circle cx="80" cy="62" r="26"/>${c.cab}</g><circle cx="80" cy="62" r="26" fill="${PAPEL}" stroke="${INK}" stroke-width="5"/>${c.cab}${boca}`;
    const bocaEl = cabeza.querySelector('.p-boca');
    const brazos = {}, manos = {}, varas = {};
    ['i', 'd'].forEach(m => {
      brazos[m] = doble(encima);
      const v = pose.varas && pose.varas[m];
      if (v) varas[m] = { v, b: mk('line', { class: 'p-vb' }, encima), t: mk('line', { class: 'p-v' }, encima), bola: v.bola ? mk('circle', { r: v.bola, class: 'p-bola' }, encima) : null };
      manos[m] = mk('circle', { r: 4, class: 'p-mano' }, encima);
    });
    const poner = e => {
      const bote = e.bote || 0, cy = cadera + bote, hombro = [x0, cy - 25], lado = e.ladeo || 0;
      const w = asiento ? pose.rodillas || 31 : 0;
      piernas(asiento ? [-1, 1].map(s => `M${x0},${r1(cy)} Q${x0 + s * (w - 6)},${r1(cy - 6)} ${x0 + s * (w + 3)},${r1(cadera * 0.72)} Q${x0 + s * (w + 9)},${r1(cadera * 0.4)} ${x0 + s * w},-2 L${x0 + s * (w + 8)},-2`).join(' ')
        : `M${x0},${r1(cy)} Q${x0 - 11},${r1(cy / 2 + bote)} ${x0 - 10},-2 L${x0 - 15},-2 M${x0},${r1(cy)} Q${x0 + 11},${r1(cy / 2 + bote)} ${x0 + 10},-2 L${x0 + 15},-2`);
      tronco(`M${x0},${r1(cy - 34)} Q${r1(x0 - 3 - lado * 0.3)},${r1(cy - 16)} ${x0},${r1(cy)}`);
      cabeza.setAttribute('transform', `translate(${r1(x0 - 40)} ${r1(cy - 78)}) scale(.5) rotate(${r1(lado)} 80 88)`);
      if (bocaEl) { const b = e.boca || 0; bocaEl.setAttribute('visibility', b > 0.08 ? 'visible' : 'hidden'); bocaEl.setAttribute('ry', r1(3 + 7 * b)); }
      ['i', 'd'].forEach(m => {
        const p = e[m], s = p[0] >= x0 ? 1 : -1;
        const largo = Math.hypot(p[0] - hombro[0], p[1] - hombro[1]), codo = Math.max(4, 16 - largo * 0.16);
        brazos[m](`M${hombro[0]},${r1(hombro[1])} Q${r1((hombro[0] + p[0]) / 2 + s * codo * 0.7)},${r1((hombro[1] + p[1]) / 2 + codo)} ${r1(p[0])},${r1(p[1])}`);
        manos[m].setAttribute('cx', r1(p[0])); manos[m].setAttribute('cy', r1(p[1]));
        const v = varas[m];
        if (v) {
          const k = e['k' + m] || 0, g = v.v, a = [g.alza[0] + (g.punta[0] - g.alza[0]) * k, g.alza[1] + (g.punta[1] - g.alza[1]) * k];
          [v.b, v.t].forEach(l => { l.setAttribute('x1', r1(p[0])); l.setAttribute('y1', r1(p[1])); l.setAttribute('x2', r1(p[0] + a[0])); l.setAttribute('y2', r1(p[1] + a[1])); });
          if (v.bola) { v.bola.setAttribute('cx', r1(p[0] + a[0])); v.bola.setAttribute('cy', r1(p[1] + a[1])); }
        }
      });
    };
    return { poner };
  }

  window.Palitos = { LISTA, crear };
})();
