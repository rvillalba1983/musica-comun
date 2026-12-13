/* Vista del compás en círculo (13-dic, Lito: «quiero opción a verlos en círculo», y que sea la de serie).
 * Los tiempos van alrededor como en un reloj (el primer número arriba: en bulerías el 12), con un
 * puntito por cada parte del tiempo; los acentos llevan borde azul y una línea discontinua los une;
 * una aguja señala el golpe que suena y dentro hay un anillo por instrumento con un punto por golpe.
 * window.CompasCirculo.crear(m, { pulsos, nombres, compas }) → { el, marcar(paso, pulso), compas(n), apagar(), mudos(fn) }
 *   m: marcaje ({pulsosPorCompas, subdivision, pistas, acentos, etiquetas}); pulsos: los .pulso de la vista
 *   en fila (dicen la fuerza real de cada número en data-f); nombres: nombre de cada pista. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 340, C = W / 2, R = 140;
  const t = s => (window.I18N && window.I18N.t ? window.I18N.t(s) : s);

  function crear(m, o) {
    o = o || {};
    const nT = m.pulsosPorCompas, sub = m.subdivision, total = nT * sub;
    const acentos = m.acentos || [1];
    const etiqueta = i => (m.etiquetas ? m.etiquetas[i] : i + 1);
    const insts = Object.keys(m.pistas || {});
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${W}`);
    svg.setAttribute('class', 'circulo' + (nT > 6 ? ' muchos' : ''));
    svg.setAttribute('aria-hidden', 'true');
    const el = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; };
    const ang = i => (i / total) * 2 * Math.PI - Math.PI / 2;
    const pt = (i, r) => [C + r * Math.cos(ang(i)), C + r * Math.sin(ang(i))];
    const r1 = v => Math.round(v * 10) / 10;

    el('circle', { cx: C, cy: C, r: R + 22, class: 'c-fondo' });
    el('circle', { cx: C, cy: C, r: R - 24, class: 'c-dentro' });

    // Un anillo por instrumento, de fuera a dentro en el orden de la vista en fila
    const golpesPorPaso = Array.from({ length: total }, () => []);
    const rIn = R - 40, sep = insts.length > 1 ? Math.min(20, (rIn - 50) / (insts.length - 1)) : 0;
    const anillos = {};
    insts.forEach((inst, k) => {
      const r = rIn - k * sep;
      const g = el('g', { class: 'c-anillo c' + (k % 4), 'data-inst': inst });
      anillos[inst] = g;
      el('circle', { cx: C, cy: C, r, class: 'c-guia' }, g);
      m.pistas[inst].forEach((v, i) => {
        if (!(v > 0)) return;
        const [x, y] = pt(i, r);
        const d = el('circle', { cx: r1(x), cy: r1(y), r: r1(2.5 + v * 3.5), class: 'c-golpe', style: `opacity:${r1(0.3 + v * 0.7)}` }, g);
        golpesPorPaso[i].push(d);
      });
    });

    // Forma del compás: los acentos unidos (con dos acentos, una línea)
    const ac = [];
    for (let i = 0; i < nT; i++) if (acentos.includes(etiqueta(i))) ac.push(i * sub);
    if (ac.length > 1) el('polygon', { points: ac.map(i => pt(i, R - 24).map(r1).join(',')).join(' '), class: 'c-forma' });

    // Aguja (gira con un transform: un solo cambio por paso)
    const aguja = el('g', { class: 'c-aguja' });
    el('line', { x1: C, y1: C, x2: C, y2: C - (R - 30) }, aguja);
    el('circle', { cx: C, cy: C - (R - 30), r: 4 }, aguja);

    // Centro: número de compás
    el('circle', { cx: C, cy: C, r: 34, class: 'c-centro' });
    const tc = el('text', { x: C, y: C - 8, class: 'c-centro-t' }); tc.textContent = t('Compás').toUpperCase();
    const nc = el('text', { x: C, y: C + 18, class: 'c-centro-n' }); nc.textContent = o.compas != null ? o.compas : '0';

    // Puntitos de las partes de cada tiempo
    const partes = [];
    for (let i = 0; i < total; i++) {
      if (i % sub === 0) { partes.push(null); continue; }
      const [x, y] = pt(i, R);
      partes.push(el('circle', { cx: r1(x), cy: r1(y), r: 2.4, class: 'c-parte' }));
    }

    // Números de los tiempos
    const rr = nT > 6 ? 17 : 22, nums = [];
    for (let i = 0; i < nT; i++) {
      const [x, y] = pt(i * sub, R), n = etiqueta(i);
      const p = o.pulsos && o.pulsos[i];
      const g = el('g', { class: 'c-num' + (acentos.includes(n) ? ' fuerte' : ''), 'data-f': (p && p.dataset.f) || 'medio' });
      el('circle', { cx: r1(x), cy: r1(y), r: rr + 7, class: 'c-halo' }, g);
      el('circle', { cx: r1(x), cy: r1(y), r: rr, class: 'c-bola' }, g);
      const tx = el('text', { x: r1(x), y: r1(y + (nT > 6 ? 6.5 : 8)) }, g); tx.textContent = n;
      g.style.transformOrigin = `${r1(x)}px ${r1(y)}px`;
      nums.push(g);
    }

    // Leyenda de anillos: cada nombre abre el mismo ajuste de sonido que en la vista en fila
    const caja = document.createElement('div'); caja.className = 'vista-circulo';
    caja.appendChild(svg);
    if (insts.length) {
      const ley = document.createElement('div'); ley.className = 'anillos';
      const b = document.createElement('span'); b.className = 'anillos-tit'; b.textContent = t('De fuera a dentro:');
      ley.appendChild(b);
      insts.forEach((inst, k) => {
        const bt = document.createElement('button'); bt.type = 'button';
        bt.className = 'inst c' + (k % 4); bt.dataset.inst = inst;
        bt.setAttribute('aria-haspopup', 'dialog');
        bt.innerHTML = '<i aria-hidden="true"></i>';
        bt.append((o.nombres && o.nombres[inst]) || inst);
        bt.appendChild(document.createElement('small'));
        ley.appendChild(bt);
      });
      caja.appendChild(ley);
    }

    let ultPaso = null, ultPulso = null;
    return {
      el: caja,
      marcar(paso, pulso) {
        if (ultPaso != null) { golpesPorPaso[ultPaso].forEach(d => d.classList.remove('ahora')); if (partes[ultPaso]) partes[ultPaso].classList.remove('ahora'); }
        if (paso != null && paso >= 0 && paso < total) {
          golpesPorPaso[paso].forEach(d => d.classList.add('ahora'));
          if (partes[paso]) partes[paso].classList.add('ahora');
          aguja.setAttribute('transform', `rotate(${r1(paso * 360 / total)} ${C} ${C})`);
          aguja.classList.add('va');
          ultPaso = paso;
        }
        if (pulso !== ultPulso) { nums.forEach((g, i) => g.classList.toggle('on', i === pulso)); ultPulso = pulso; }
      },
      compas(n) { nc.textContent = n; },
      apagar() {
        this.marcar(null, null);
        if (ultPaso != null) { golpesPorPaso[ultPaso].forEach(d => d.classList.remove('ahora')); if (partes[ultPaso]) partes[ultPaso].classList.remove('ahora'); }
        ultPaso = null; aguja.classList.remove('va'); aguja.removeAttribute('transform');
      },
      mudos(estaMudo) { insts.forEach(inst => anillos[inst].classList.toggle('mudo', !!estaMudo(inst))); },
    };
  }

  window.CompasCirculo = { crear };

  // Textos nuevos en los 62 idiomas (clave en español, como en i18n/*.js)
  const TEXTOS = {
    'en': ['In a row', 'In a circle', 'From outside in:', ((window.MusicaApp || {}).compasEn || 'Bar') + ' view'],
    'zh': ['横排', '圆形', '由外到内：', '节拍视图'],
    'zh-TW': ['橫排', '圓形', '由外到內：', '節拍檢視'],
    'hi': ['पंक्ति में', 'वृत्त में', 'बाहर से अंदर:', 'ताल का दृश्य'],
    'ar': ['في صف', 'في دائرة', 'من الخارج إلى الداخل:', 'عرض الإيقاع'],
    'fr': ['En ligne', 'En cercle', 'De l’extérieur vers l’intérieur :', 'Affichage du compás'],
    'bn': ['সারিতে', 'বৃত্তে', 'বাইরে থেকে ভেতরে:', 'তালের দৃশ্য'],
    'pt': ['Em fila', 'Em círculo', 'De fora para dentro:', 'Vista do compás'],
    'ru': ['В ряд', 'По кругу', 'Снаружи внутрь:', 'Вид такта'],
    'ur': ['قطار میں', 'دائرے میں', 'باہر سے اندر:', 'تال کا منظر'],
    'id': ['Berderet', 'Melingkar', 'Dari luar ke dalam:', 'Tampilan ketukan'],
    'de': ['In einer Reihe', 'Im Kreis', 'Von außen nach innen:', 'Compás-Ansicht'],
    'ja': ['横一列', '円形', '外側から内側へ：', 'コンパスの表示'],
    'mr': ['ओळीत', 'वर्तुळात', 'बाहेरून आत:', 'तालाचे दृश्य'],
    'te': ['వరుసలో', 'వృత్తంలో', 'బయటి నుండి లోపలికి:', 'తాళ వీక్షణ'],
    'tr': ['Sıra halinde', 'Daire şeklinde', 'Dıştan içe:', 'Ölçü görünümü'],
    'ta': ['வரிசையில்', 'வட்டத்தில்', 'வெளியிலிருந்து உள்ளே:', 'தாளக் காட்சி'],
    'vi': ['Theo hàng', 'Theo vòng tròn', 'Từ ngoài vào trong:', 'Kiểu xem nhịp'],
    'ko': ['한 줄로', '원형으로', '바깥에서 안쪽으로:', '박자 보기'],
    'tl': ['Nakahanay', 'Pabilog', 'Mula labas papasok:', 'Tanaw ng kumpas'],
    'fa': ['در یک ردیف', 'دایره‌ای', 'از بیرون به درون:', 'نمای ضرب'],
    'ha': ['A jere', 'A da’ira', 'Daga waje zuwa ciki:', 'Duba bugun kida'],
    'sw': ['Kwa mstari', 'Kwa duara', 'Kutoka nje kwenda ndani:', 'Mwonekano wa mdundo'],
    'jv': ['Urut baris', 'Bunder', 'Saka njaba menyang njero:', 'Tampilan ketukan'],
    'it': ['In fila', 'In cerchio', 'Dall’esterno all’interno:', 'Vista del compás'],
    'pa': ['ਕਤਾਰ ਵਿੱਚ', 'ਚੱਕਰ ਵਿੱਚ', 'ਬਾਹਰੋਂ ਅੰਦਰ:', 'ਤਾਲ ਦਾ ਦ੍ਰਿਸ਼'],
    'gu': ['હરોળમાં', 'વર્તુળમાં', 'બહારથી અંદર:', 'તાલનું દૃશ્ય'],
    'th': ['เป็นแถว', 'เป็นวงกลม', 'จากนอกเข้าใน:', 'มุมมองจังหวะ'],
    'kn': ['ಸಾಲಿನಲ್ಲಿ', 'ವೃತ್ತದಲ್ಲಿ', 'ಹೊರಗಿನಿಂದ ಒಳಗೆ:', 'ತಾಳದ ನೋಟ'],
    'bho': ['लाइन में', 'गोला में', 'बाहर से भीतर:', 'ताल के दृश्य'],
    'am': ['በረድፍ', 'በክብ', 'ከውጭ ወደ ውስጥ፦', 'የምት እይታ'],
    'yo': ['Ní ìlà', 'Ní òbìrí', 'Láti òde sí inú:', 'Ìwò ìlù'],
    'ms': ['Dalam baris', 'Dalam bulatan', 'Dari luar ke dalam:', 'Paparan rentak'],
    'ps': ['په کتار کې', 'په کړۍ کې', 'له بهر نه دننه:', 'د تال لید'],
    'my': ['တန်းစီ', 'စက်ဝိုင်း', 'အပြင်မှ အတွင်းသို့:', 'စည်းချက် မြင်ကွင်း'],
    'or': ['ଧାଡ଼ିରେ', 'ବୃତ୍ତରେ', 'ବାହାରୁ ଭିତରକୁ:', 'ତାଳର ଦୃଶ୍ୟ'],
    'pl': ['W rzędzie', 'W kole', 'Od zewnątrz do środka:', 'Widok taktu'],
    'ml': ['വരിയിൽ', 'വൃത്തത്തിൽ', 'പുറത്തുനിന്ന് അകത്തേക്ക്:', 'താള കാഴ്ച'],
    'mai': ['पाँतिमे', 'गोलामे', 'बाहरसँ भीतर:', 'तालक दृश्य'],
    'uz': ['Qatorda', 'Doirada', 'Tashqaridan ichkariga:', 'Taktni ko‘rish'],
    'sd': ['قطار ۾', 'دائري ۾', 'ٻاهران اندر:', 'تال جو منظر'],
    'uk': ['У ряд', 'По колу', 'Ззовні всередину:', 'Вигляд такту'],
    'su': ['Ngajajar', 'Buleud', 'Ti luar ka jero:', 'Tampilan ketukan'],
    'ig': ['N’ahịrị', 'N’okirikiri', 'Site n’èzí ruo n’ime:', 'Nlele ụda'],
    'ne': ['पङ्क्तिमा', 'वृत्तमा', 'बाहिरबाट भित्र:', 'तालको दृश्य'],
    'az': ['Sırada', 'Dairədə', 'Çöldən içəriyə:', 'Ölçü görünüşü'],
    'zu': ['Ngomugqa', 'Ngendilinga', 'Kusukela ngaphandle kuya ngaphakathi:', 'Ukubuka isigqi'],
    'ceb': ['Sa linya', 'Sa lingin', 'Gikan sa gawas paingon sa sulod:', 'Tan-aw sa kumpas'],
    'nl': ['Op een rij', 'In een cirkel', 'Van buiten naar binnen:', 'Compás-weergave'],
    'ca': ['En fila', 'En cercle', 'De fora cap a dins:', 'Vista del compàs'],
    'eu': ['Lerroan', 'Zirkuluan', 'Kanpotik barrura:', 'Konpasaren ikuspegia'],
    'gl': ['En fila', 'En círculo', 'De fóra cara a dentro:', 'Vista do compás'],
    'sv': ['På rad', 'I en cirkel', 'Utifrån och in:', 'Compás-vy'],
    'fi': ['Rivissä', 'Ympyrässä', 'Ulkoa sisään:', 'Compás-näkymä'],
    'da': ['På række', 'I en cirkel', 'Udefra og ind:', 'Compás-visning'],
    'no': ['På rad', 'I en sirkel', 'Utenfra og inn:', 'Compás-visning'],
    'el': ['Σε σειρά', 'Σε κύκλο', 'Από έξω προς τα μέσα:', 'Προβολή compás'],
    'cs': ['V řadě', 'V kruhu', 'Zvenku dovnitř:', 'Zobrazení compásu'],
    'hu': ['Sorban', 'Körben', 'Kívülről befelé:', 'Compás-nézet'],
    'ro': ['În rând', 'În cerc', 'Din exterior spre interior:', 'Vizualizare compás'],
    'he': ['בשורה', 'במעגל', 'מבחוץ פנימה:', 'תצוגת הקצב'],
  };
  (function traducir() {
    const I = window.I18N, tx = I && TEXTOS[I.lang];
    if (!tx || !I.add) return;
    I.add({ 'En fila': tx[0], 'En círculo': tx[1], 'De fuera a dentro:': tx[2], 'Vista del compás': tx[3] });
  })();
})();
