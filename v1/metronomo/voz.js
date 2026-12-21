/* Voz que cuenta el compás (opcional, apagada por defecto).
   Dice el número de cada pulso al ritmo (según las etiquetas del marcaje: bulerías 12, 1, 2 … 11),
   más fuerte en los pulsos con acento. Las voces son muestras pregrabadas por idioma en voz/<idioma>.json
   (números 1-16, μ-law en base64, con el instante en que empieza la vocal para que caiga a tiempo).
   API: window.VozCuenta { activo, idioma(), poner(bool), alCambiar(fn) } */
(function () {
  'use strict';
  const VERSION = 5;   // súbelo si se regeneran las voces
  // Las voces viven junto a este archivo (musica-comun/v1/metronomo/voz/), compartidas por todas las webs
  const DIR = ((document.currentScript && document.currentScript.src) || '').replace(/[^/]*$/, '') + 'voz/';
  const CLAVE = 'metronomo-voz:' + (location.pathname.split('/').filter(Boolean)[0] || 'local');
  // Idiomas con voz pregrabada (voz/<código>.json). Los que no tienen cuentan con uno cercano.
  const CON_VOZ = ['am', 'ar', 'az', 'bn', 'ca', 'cs', 'da', 'de', 'el', 'en', 'es', 'eu', 'fa', 'fi', 'fr', 'gl', 'gu', 'ha', 'he', 'hi', 'hu', 'id', 'ig', 'it', 'ja', 'jv', 'kn', 'ko', 'ml', 'mr', 'ms', 'my', 'ne', 'nl', 'no', 'pa', 'pl', 'ps', 'pt', 'ro', 'ru', 'su', 'sv', 'sw', 'ta', 'te', 'th', 'tl', 'tr', 'uk', 'ur', 'uz', 'vi', 'yo', 'zh-TW', 'zh', 'zu'];
  // Sin voz masculina en su idioma: cuentan en el más cercano que sus hablantes suelen conocer
  const CERCANO = { or: 'hi', bho: 'hi', mai: 'hi', sd: 'ur', ceb: 'tl' };
  const pref = Object.assign({ activo: false }, (() => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch (e) { return {}; } })());
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(pref)); } catch (e) {} };

  const cache = {};        // idioma -> Promise<{n: {num: {b, o}}}>
  let cargado = null;      // voces listas del idioma actual
  let ultima = null;       // la última voz programada (se corta al llegar la siguiente)
  const oyentes = [];

  // Idioma de la web: js/i18n.js deja window.I18N.lang (al cambiarlo la página se recarga)
  function idiomaWeb() { return (window.I18N && window.I18N.lang) || 'es'; }
  function idiomaVoz() {
    const l = idiomaWeb();
    if (CON_VOZ.includes(l)) return l;
    if (CERCANO[l] && CON_VOZ.includes(CERCANO[l])) return CERCANO[l];
    const parecido = CON_VOZ.find(c => c.split('-')[0] === l.split('-')[0]);
    return parecido || 'es';
  }
  // Texto del botón en cada idioma (el sistema de idiomas de la web traduce el resto de la página)
  const TEXTOS = {
    'en': ['Count out loud', 'A voice says the beat numbers in time, louder on the accents'],
    'zh': ['大声数拍', '语音按节奏报出拍号，重音处更响'],
    'zh-TW': ['大聲數拍', '語音按節奏報出拍號，重音處更響'],
    'hi': ['ज़ोर से गिनती', 'एक आवाज़ ताल पर बीट की संख्या बोलती है, लहजे पर ज़्यादा ज़ोर से'],
    'ar': ['العدّ بصوت عالٍ', 'صوت ينطق أرقام النبضات مع الإيقاع، وبصوت أعلى عند النبرات'],
    'fr': ['Compter à voix haute', 'Une voix compte les temps en rythme, plus fort sur les accents'],
    'bn': ['জোরে গোনা', 'একটি কণ্ঠ তালে তালে বিটের সংখ্যা বলে, অ্যাকসেন্টে আরও জোরে'],
    'pt': ['Contar em voz alta', 'Uma voz diz os números do compasso no ritmo, mais forte nos acentos'],
    'ru': ['Счёт вслух', 'Голос называет доли такта в ритме, громче на акцентах'],
    'ur': ['بلند آواز سے گنتی', 'ایک آواز تال پر بیٹ کے نمبر بولتی ہے، لہجے پر زیادہ زور سے'],
    'id': ['Hitung dengan suara', 'Suara menyebut nomor ketukan sesuai irama, lebih keras pada aksen'],
    'de': ['Laut mitzählen', 'Eine Stimme zählt die Schläge im Takt mit, lauter auf den Akzenten'],
    'ja': ['声でカウント', '拍の番号をリズムに合わせて声で数え、アクセントは強めに'],
    'mr': ['मोठ्याने मोजणे', 'एक आवाज तालात ठोक्यांचे आकडे म्हणतो, आघातावर जास्त जोरात'],
    'te': ['బిగ్గరగా లెక్కించు', 'ఒక స్వరం లయలో బీట్ సంఖ్యలను చెబుతుంది, ఉచ్ఛారణలపై గట్టిగా'],
    'tr': ['Sesli say', 'Bir ses vuruş numaralarını ritimle söyler, vurgularda daha yüksek'],
    'ta': ['சத்தமாக எண்ணு', 'ஒரு குரல் தாளத்தில் துடிப்பு எண்களைச் சொல்லும், அழுத்தங்களில் உரக்க'],
    'vi': ['Đếm thành tiếng', 'Một giọng đọc số phách theo nhịp, to hơn ở phách nhấn'],
    'ko': ['소리 내어 세기', '음성이 박자에 맞춰 박 번호를 말하고, 강세에서 더 크게'],
    'tl': ['Magbilang nang malakas', 'Isang boses ang nagbibilang ng mga kumpas sa tiyempo, mas malakas sa mga diin'],
    'fa': ['شمارش با صدای بلند', 'صدایی شماره ضرب‌ها را هم‌گام با ریتم می‌گوید، روی تأکیدها بلندتر'],
    'ha': ['Ƙirga da babbar murya', 'Murya tana faɗin lambobin bugun daidai da kari, da ƙarfi a wuraren nanatawa'],
    'sw': ['Hesabu kwa sauti', 'Sauti inataja namba za mapigo kwa mdundo, kwa nguvu zaidi kwenye mkazo'],
    'jv': ['Ngitung kanthi swara', 'Swara nyebut nomer ketukan miturut irama, luwih banter ing aksen'],
    'it': ['Conta ad alta voce', 'Una voce conta i tempi a ritmo, più forte sugli accenti'],
    'pa': ['ਉੱਚੀ ਗਿਣਤੀ', 'ਇੱਕ ਆਵਾਜ਼ ਤਾਲ ਵਿੱਚ ਬੀਟ ਦੇ ਨੰਬਰ ਬੋਲਦੀ ਹੈ, ਲਹਿਜ਼ੇ ਉੱਤੇ ਜ਼ਿਆਦਾ ਉੱਚੀ'],
    'gu': ['મોટેથી ગણો', 'એક અવાજ તાલમાં ધબકારાના આંકડા બોલે છે, ભાર પર વધુ જોરથી'],
    'th': ['นับออกเสียง', 'เสียงพูดนับจังหวะตามจังหวะดนตรี ดังขึ้นตรงจังหวะเน้น'],
    'kn': ['ಜೋರಾಗಿ ಎಣಿಸು', 'ಒಂದು ಧ್ವನಿ ತಾಳದಲ್ಲಿ ಬೀಟ್ ಸಂಖ್ಯೆಗಳನ್ನು ಹೇಳುತ್ತದೆ, ಒತ್ತುಗಳಲ್ಲಿ ಜೋರಾಗಿ'],
    'pl': ['Licz na głos', 'Głos odlicza numery uderzeń w rytmie, głośniej na akcentach'],
    'uk': ['Рахувати вголос', 'Голос називає долі такту в ритмі, гучніше на акцентах'],
    'nl': ['Hardop tellen', 'Een stem telt de tellen mee in de maat, harder op de accenten'],
    'ro': ['Numără cu voce tare', 'O voce spune numerele timpilor în ritm, mai tare pe accente'],
    'el': ['Μέτρημα φωναχτά', 'Μια φωνή λέει τους αριθμούς των χτύπων στον ρυθμό, πιο δυνατά στους τονισμούς'],
    'hu': ['Hangos számolás', 'Egy hang ütemre mondja a számokat, a hangsúlyokon erősebben'],
    'cs': ['Počítat nahlas', 'Hlas říká čísla dob v rytmu, silněji na přízvucích'],
    'sv': ['Räkna högt', 'En röst räknar slagen i takt, starkare på betoningarna'],
    'he': ['ספירה בקול', 'קול אומר את מספרי הפעמות בקצב, חזק יותר בהטעמות'],
    'ms': ['Kira dengan suara', 'Suara menyebut nombor ketukan mengikut rentak, lebih kuat pada aksen'],
    'ml': ['ഉറക്കെ എണ്ണുക', 'ഒരു ശബ്ദം താളത്തിൽ ബീറ്റുകളുടെ എണ്ണം പറയുന്നു, ഊന്നലുകളിൽ ഉറക്കെ'],
    'or': ['ଜୋରରେ ଗଣନା', 'ଏକ ସ୍ୱର ତାଳରେ ବିଟ୍‌ର ସଂଖ୍ୟା କହେ, ଜୋରଦାର ସ୍ଥାନରେ ଅଧିକ ଜୋରରେ'],
    'my': ['အသံထွက်ရေတွက်ရန်', 'အသံတစ်ခုက စည်းချက်အလိုက် နံပါတ်များကို ရွတ်ပြီး အသံထားသည့်နေရာတွင် ပိုကျယ်သည်'],
    'uz': ['Ovoz chiqarib sanash', 'Ovoz zarb raqamlarini ritmda aytadi, urg‘ularda balandroq'],
    'am': ['ጮክ ብሎ መቁጠር', 'ድምፅ የምቱን ቁጥሮች በምት ይናገራል፣ በአጽንዖቶቹ ላይ ጮክ ብሎ'],
    'yo': ['Ka ní ohùn rara', 'Ohùn kan ń ka nọ́mbà ìlù ní ìlànà, ó ń dún ga jù lórí àwọn ìtẹnumọ́'],
    'ig': ['Gụọ n’olu dara ụda', 'Otu olu na-agụ nọmba iti n’usoro, na-ada ụda karịa n’ebe a na-emesi ike'],
    'ne': ['ठूलो स्वरमा गन्ती', 'एउटा आवाजले तालमा बिटका अङ्क भन्छ, जोड दिइएको ठाउँमा अझ ठूलो'],
    'si': ['හයියෙන් ගණන් කරන්න', 'හඬක් රිද්මයට අනුව තාල අංක කියයි, අවධාරණවලදී වඩා හයියෙන්'],
    'ca': ['Comptar en veu alta', 'Una veu diu els números del compàs a ritme, més fort als accents'],
    'bho': ['जोर से गिनती', 'एगो आवाज ताल पर बीट के गिनती बोलेले, जोर वाला जगह पर अउरी तेज'],
    'ps': ['په لوړ غږ شمېرل', 'یو غږ د ټکانونو شمېرې په ریتم کې وايي، په ټینګار ځایونو کې لوړ'],
    'mai': ['जोरसँ गनती', 'एकटा आवाज तालमे बीटक संख्या बजैत अछि, जोर देल ठाम बेसी जोरसँ'],
    'sd': ['وڏي آواز ۾ ڳڻپ', 'هڪ آواز تال سان ڌڪن جا نمبر چوي ٿو، زور واري هنڌ وڌيڪ زور سان'],
    'su': ['Ngitung kalawan sora', 'Sora nyebut nomer ketukan nurutkeun wirahma, leuwih tarik dina aksen'],
    'az': ['Ucadan say', 'Səs ritmlə vuruşların nömrələrini deyir, vurğularda daha ucadan'],
    'zu': ['Bala ngezwi eliphezulu', 'Izwi lisho izinombolo zesigqi ngesikhathi, kakhulu ezindaweni ezigcizelelwe'],
    'ceb': ['Pag-ihap sa kusog', 'Usa ka tingog ang moihap sa mga kumpas subay sa ritmo, mas kusog sa mga diin'],
    'eu': ['Ozen zenbatu', 'Ahots batek konpasaren zenbakiak erritmoan esaten ditu, azentuetan ozenago'],
    'gl': ['Contar en voz alta', 'Unha voz di os números do compás ao ritmo, máis forte nos acentos'],
    'fi': ['Laske ääneen', 'Ääni sanoo iskujen numerot tahdissa, painotuksissa voimakkaammin'],
    'da': ['Tæl højt', 'En stemme siger slagenes numre i takt, kraftigere på accenterne'],
    'no': ['Tell høyt', 'En stemme sier slagnumrene i takt, kraftigere på aksentene'],
  };
  (function traducir() {
    const I = window.I18N, tx = I && TEXTOS[I.lang];
    if (!tx || !I.add) return;
    const d = {};
    d['Contar en voz alta'] = tx[0]; d['🗣 Contar en voz alta'] = '🗣 ' + tx[0];
    d['Una voz dice los números del compás al ritmo, más fuerte en los acentos'] = tx[1];
    I.add(d);
  })();


  function aBuffers(lista, sr) {
    const n = {};
    Object.keys(lista || {}).forEach(k => {
      const [o, b64] = lista[k];
      const bin = atob(b64), len = bin.length;
      const b = new AudioBuffer({ numberOfChannels: 1, length: len, sampleRate: sr });
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const c = bin.charCodeAt(i), mag = (Math.pow(256, (c & 0x7f) / 127) - 1) / 255;
        d[i] = c & 0x80 ? -mag : mag;
      }
      n[k] = { b, o: o / 1000 };
    });
    return n;
  }
  // n: números a velocidad normal; r: los mismos dichos más deprisa por la propia voz, para tempos rápidos.
  // Sin procesar la voz en el navegador: el susurro artificial sonaba a robot (Lito, 13-dic).
  function decodificar(json) { return { n: aBuffers(json.n, json.sr), r: aBuffers(json.r, json.sr) }; }
  function cargar() {
    if (!pref.activo || typeof AudioBuffer === 'undefined') return;
    const l = idiomaVoz();
    if (cargado && cargado.idioma === l) return;
    if (!cache[l]) {
      cache[l] = fetch(DIR + l + '.json?v=' + VERSION).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(decodificar)
        .catch(e => { delete cache[l]; console.warn('Voz que cuenta: no se pudo cargar', l, e); return null; });
    }
    cache[l].then(v => { if (v && idiomaVoz() === l) cargado = Object.assign({ idioma: l }, v); });
  }

  function marcajeDe(item) {
    const M = window.FlamencoMotor;
    if (item.marcaje === '__editor' && M.borrador) return M.borrador;
    const lista = (window.FlamencoMarcajes || {})[item.palo] || [];
    return lista.find(m => m.id === item.marcaje) || lista[0];
  }
  function intervalo(item, m) {
    const M = window.FlamencoMotor, Mc = window.FlamencoMarcajes;
    const pt = m.pulsosPorTiempo || (Mc && Mc.pulsosPorTiempo ? Mc.pulsosPorTiempo(item.palo) : 1);
    return 60 / ((M.estado().bpm || 100) * pt);
  }

  function decir(item) {
    if (!pref.activo || !cargado || item.callado) return;   // silencios al azar: la voz también calla
    const M = window.FlamencoMotor, S = window.FlamencoSonidos, ctx = M.ctx;
    if (!ctx || item.t < ctx.currentTime) return;
    const m = marcajeDe(item);
    if (!m) return;
    ultima = decirEn(ctx, (S.destino && S.destino()) || ctx.destination, item, m, intervalo(item, m), ultima) || ultima;
  }
  // Programa el número de un pulso en cualquier AudioContext (también fuera de línea: exportar.js).
  // previa: lo que devolvió la llamada anterior (se corta al llegar esta). null si este paso no lleva voz.
  function decirEn(ctx, destino, item, m, dt, previa) {
    if (!cargado || item.paso % m.subdivision !== 0) return null;
    const num = m.etiquetas ? m.etiquetas[item.pulso] : item.pulso + 1;
    // Si el número no cabe en su pulso se usa la versión rápida (misma voz y mismo tono, sin pitufos)
    const acento = (m.acentos || []).includes(num);
    let v = cargado.n[String(num)];
    const rapida = cargado.r[String(num)];
    if (v && rapida && v.b.duration - v.o > dt * 0.9) v = rapida;
    if (!v) return null;
    const rate = 1;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = v.b; src.playbackRate.value = rate;
    // La salida general refuerza ~10 dB y redondea los picos: con 0,6 el acento no llega a aplastarse
    const vol = (acento ? 0.6 : 0.17) * (item.entrada ? 0.8 : 1);   // el resto, bajito
    g.gain.value = vol;
    src.connect(g).connect(destino);
    // Las consonantes largas de delante («s» de seis, siete) se recortan a 60 ms como mucho:
    // así la voz no se adelanta a la luz y la vocal sigue cayendo justo en el golpe
    const recorte = Math.max(0, v.o - 0.06);
    const inicio = item.t - (v.o - recorte) / rate;
    const salto = Math.max(0, ctx.currentTime - inicio);
    src.start(inicio + salto, recorte + salto * rate);
    if (recorte || salto) { g.gain.setValueAtTime(0, inicio + salto); g.gain.linearRampToValueAtTime(vol, inicio + salto + 0.006); }
    if (previa && previa.fin > item.t - 0.01) {
      // la anterior se apaga justo antes de que empiece la vocal de esta
      previa.g.gain.setTargetAtTime(0, Math.max(ctx.currentTime, inicio - 0.02), 0.008);
      previa.src.stop(item.t + 0.05);
    }
    return { src, g, fin: inicio + (v.b.duration - recorte) / rate };
  }

  const API = {
    get activo() { return pref.activo; },
    _voces() { return cargado; },   // para pruebas
    _decirEn: decirEn,
    // Espera a que estén las voces del idioma (exportar.js): true si se puede contar
    async _lista() { cargar(); if (cache[idiomaVoz()]) await cache[idiomaVoz()]; return !!cargado; },
    idioma: idiomaVoz,
    poner(on) {
      pref.activo = !!on; guardar(); cargar();
      oyentes.forEach(fn => { try { fn(pref.activo); } catch (e) {} });
    },
    alCambiar(fn) { oyentes.push(fn); },
  };
  window.VozCuenta = API;

  function enganchar() {
    const M = window.FlamencoMotor;
    if (!M) return setTimeout(enganchar, 50);
    M.on('start', cargar);
    M.on('programado', decir);
  }
  enganchar();
  cargar();   // si ya estaba encendida, las voces se preparan antes de darle a empezar

  // Botón (si la página lo tiene)
  function boton() {
    const b = document.getElementById('contarVoz');
    if (!b) return;
    const pintar = () => b.setAttribute('aria-pressed', String(pref.activo));
    b.addEventListener('click', () => { API.poner(!pref.activo); pintar(); });
    pintar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boton); else boton();
})();
