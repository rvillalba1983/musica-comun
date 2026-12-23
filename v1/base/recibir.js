/*
 * recibir.js — Recibir un audio compartido desde otra app del móvil (WhatsApp, Telegram, Archivos…)
 * y dejarlo en «Mis grabaciones». Nivel 1 (todas las apps que quieran recibir audio).
 *
 * Cómo llega (solo Android con la app instalada; Chrome/Edge/Samsung Internet):
 *   1. El manifest.webmanifest de la app declara un share_target:
 *        "share_target": { "action": "./?compartir", "method": "POST", "enctype": "multipart/form-data",
 *                          "params": { "files": [{ "name": "audio", "accept": ["audio/*", ".opus", …] }] } }
 *      y la app aparece en el menú Compartir del móvil.
 *   2. El service worker común (sw-base.js) recoge ese POST, guarda los archivos en la caché
 *      'musica-compartido' (clave <app>/__compartido/<n>) y salta a ./?compartido=<n>.
 *   3. Este archivo (cargado DESPUÉS de grabacion.js) los lee, los pasa a mono, los guarda en
 *      «Mis grabaciones» (máximo 10 minutos, Grabacion.MAX_SEG) y los borra de la caché.
 *
 * window.Recibir:
 *   alRecibir(fn)  fn({id, file, nombre}) por cada audio recibido (también los que ya llegaron).
 *                  Si nadie se apunta, se avisa y se lleva la vista a la utilidad Grabaciones (#h-grabaciones).
 *   pendientes()   -> Promise<n>  revisa la caché otra vez (por si el aviso llegó sin ?compartido)
 *
 * Sin Grabacion (grabacion.js) no hace nada: el audio espera en la caché a la siguiente visita.
 */
(function () {
  'use strict';
  if (window.Recibir) return;
  const tr = t => (window.I18N && t ? window.I18N.t(t) : t);
  const CACHE = 'musica-compartido';
  const DIR = new URL('./', location.href).href;           // la carpeta de esta app
  const PREF = DIR + '__compartido/';

  // Textos (los demás, como «No se pudo abrir ese audio.», ya están en grabacion-i18n/)
  const K = ['Audio recibido. Está en Mis grabaciones.', 'Duraba más de 10 minutos: se han guardado los 10 primeros.', 'Recibido'];
  const T = {
    en: ['Audio received. It is in My recordings.', 'It was longer than 10 minutes: the first 10 have been saved.', 'Received'],
    zh: ['已收到音频，在“我的录音”里。', '超过 10 分钟：已保存前 10 分钟。', '已接收'],
    'zh-TW': ['已收到音訊，在「我的錄音」裡。', '超過 10 分鐘：已儲存前 10 分鐘。', '已接收'],
    hi: ['ऑडियो मिल गया। यह मेरी रिकॉर्डिंग में है।', 'यह 10 मिनट से लंबा था: पहले 10 मिनट सहेजे गए हैं।', 'प्राप्त'],
    ar: ['تم استلام الصوت. إنه في تسجيلاتي.', 'كان أطول من 10 دقائق: تم حفظ أول 10 دقائق.', 'مستلَم'],
    fr: ['Audio reçu. Il est dans Mes enregistrements.', 'Il durait plus de 10 minutes : les 10 premières ont été enregistrées.', 'Reçu'],
    bn: ['অডিও পাওয়া গেছে। এটি আমার রেকর্ডিং-এ আছে।', 'এটি ১০ মিনিটের বেশি ছিল: প্রথম ১০ মিনিট সংরক্ষণ করা হয়েছে।', 'প্রাপ্ত'],
    pt: ['Áudio recebido. Está em Minhas gravações.', 'Tinha mais de 10 minutos: foram guardados os 10 primeiros.', 'Recebido'],
    ru: ['Аудио получено. Оно в разделе «Мои записи».', 'Запись длиннее 10 минут: сохранены первые 10.', 'Получено'],
    ur: ['آڈیو موصول ہو گئی۔ یہ میری ریکارڈنگز میں ہے۔', 'یہ 10 منٹ سے لمبی تھی: پہلے 10 منٹ محفوظ کر لیے گئے ہیں۔', 'موصول'],
    id: ['Audio diterima. Ada di Rekaman saya.', 'Durasinya lebih dari 10 menit: 10 menit pertama telah disimpan.', 'Diterima'],
    de: ['Audio empfangen. Es ist in Meine Aufnahmen.', 'Es war länger als 10 Minuten: Die ersten 10 wurden gespeichert.', 'Empfangen'],
    ja: ['音声を受け取りました。「私の録音」にあります。', '10 分を超えていたため、最初の 10 分を保存しました。', '受信'],
    mr: ['ऑडिओ मिळाला. तो माझे रेकॉर्डिंग मध्ये आहे.', 'तो 10 मिनिटांपेक्षा मोठा होता: पहिली 10 मिनिटे जतन केली आहेत.', 'मिळालेले'],
    te: ['ఆడియో అందింది. ఇది నా రికార్డింగ్‌లు లో ఉంది.', 'ఇది 10 నిమిషాల కంటే పొడవుగా ఉంది: మొదటి 10 నిమిషాలు సేవ్ అయ్యాయి.', 'అందినది'],
    tr: ['Ses alındı. Kayıtlarım içinde.', '10 dakikadan uzundu: ilk 10 dakika kaydedildi.', 'Alındı'],
    ta: ['ஆடியோ கிடைத்தது. இது எனது பதிவுகள் இல் உள்ளது.', 'இது 10 நிமிடங்களுக்கு மேல் இருந்தது: முதல் 10 நிமிடங்கள் சேமிக்கப்பட்டன.', 'பெறப்பட்டது'],
    vi: ['Đã nhận âm thanh. Nó nằm trong Bản ghi âm của tôi.', 'Dài hơn 10 phút: đã lưu 10 phút đầu.', 'Đã nhận'],
    ko: ['오디오를 받았습니다. 내 녹음에 있습니다.', '10분보다 길어서 처음 10분을 저장했습니다.', '받음'],
    tl: ['Natanggap ang audio. Nasa Mga recording ko ito.', 'Mas mahaba ito sa 10 minuto: na-save ang unang 10.', 'Natanggap'],
    fa: ['صدا دریافت شد. در ضبط های من است.', 'بیشتر از ۱۰ دقیقه بود: ۱۰ دقیقهٔ اول ذخیره شد.', 'دریافتی'],
    ha: ['An karɓi sauti. Yana cikin Rikodi na.', 'Ya fi minti 10 tsawo: an ajiye minti 10 na farko.', 'An karɓa'],
    sw: ['Sauti imepokelewa. Iko katika Rekodi zangu.', 'Ilikuwa ndefu kuliko dakika 10: dakika 10 za kwanza zimehifadhiwa.', 'Imepokelewa'],
    jv: ['Audio ditampa. Ana ing Rekamanku.', 'Luwih saka 10 menit: 10 menit kapisan wis disimpen.', 'Ditampa'],
    it: ['Audio ricevuto. È in Le mie registrazioni.', 'Durava più di 10 minuti: sono stati salvati i primi 10.', 'Ricevuto'],
    pa: ['ਆਡੀਓ ਮਿਲ ਗਿਆ। ਇਹ ਮੇਰੀਆਂ ਰਿਕਾਰਡਿੰਗਾਂ ਵਿੱਚ ਹੈ।', 'ਇਹ 10 ਮਿੰਟਾਂ ਤੋਂ ਲੰਮਾ ਸੀ: ਪਹਿਲੇ 10 ਮਿੰਟ ਸੰਭਾਲੇ ਗਏ ਹਨ।', 'ਮਿਲਿਆ'],
    gu: ['ઑડિયો મળ્યો. તે મારા રેકોર્ડિંગ્સ માં છે.', 'તે 10 મિનિટથી લાંબો હતો: પહેલી 10 મિનિટ સાચવી છે.', 'મળેલું'],
    th: ['ได้รับเสียงแล้ว อยู่ใน บันทึกของฉัน', 'ยาวเกิน 10 นาที: บันทึก 10 นาทีแรกไว้แล้ว', 'ได้รับ'],
    kn: ['ಆಡಿಯೋ ಬಂದಿದೆ. ಇದು ನನ್ನ ರೆಕಾರ್ಡಿಂಗ್‌ಗಳು ನಲ್ಲಿದೆ.', 'ಇದು 10 ನಿಮಿಷಕ್ಕಿಂತ ಉದ್ದವಿತ್ತು: ಮೊದಲ 10 ನಿಮಿಷ ಉಳಿಸಲಾಗಿದೆ.', 'ಬಂದದ್ದು'],
    bho: ['ऑडियो मिल गइल। ई हमार रिकार्डिंग में बा।', 'ई 10 मिनट से लंबा रहे: पहिला 10 मिनट सहेजल गइल बा।', 'मिलल'],
    am: ['ድምፅ ደርሷል። በየእኔ ቅጂዎች ውስጥ ነው።', 'ከ10 ደቂቃ በላይ ነበር፦ የመጀመሪያዎቹ 10 ደቂቃዎች ተቀምጠዋል።', 'የደረሰ'],
    yo: ['A ti gba ohùn náà. Ó wà nínú Awọn igbasilẹ mi.', 'Ó gùn ju ìṣẹ́jú 10 lọ: a ti fi ìṣẹ́jú 10 àkọ́kọ́ pamọ́.', 'Ti gbà'],
    ms: ['Audio diterima. Ia ada dalam Rakaman saya.', 'Ia lebih panjang daripada 10 minit: 10 minit pertama telah disimpan.', 'Diterima'],
    ps: ['غږ ترلاسه شو. دا په زما ریکارډونه کې دی.', 'له ۱۰ دقیقو اوږد و: لومړۍ ۱۰ دقیقې خوندي شوې.', 'ترلاسه شوی'],
    my: ['အသံ ရရှိပါပြီ။ ငါ့အသံသွင်း ထဲတွင် ရှိသည်။', '၁၀ မိနစ်ထက် ရှည်သဖြင့် ပထမ ၁၀ မိနစ်ကို သိမ်းထားသည်။', 'ရရှိသည်'],
    or: ['ଅଡିଓ ମିଳିଲା। ଏହା ମୋର ରେକର୍ଡିଂ ରେ ଅଛି।', 'ଏହା 10 ମିନିଟରୁ ଲମ୍ବା ଥିଲା: ପ୍ରଥମ 10 ମିନିଟ ସଞ୍ଚୟ ହୋଇଛି।', 'ମିଳିଛି'],
    pl: ['Odebrano nagranie. Jest w Moje nagrania.', 'Trwało ponad 10 minut: zapisano pierwsze 10.', 'Odebrane'],
    ml: ['ഓഡിയോ ലഭിച്ചു. ഇത് എൻ്റെ റെക്കോർഡിംഗുകൾ എന്നതിലുണ്ട്.', 'ഇത് 10 മിനിറ്റിൽ കൂടുതലായിരുന്നു: ആദ്യ 10 മിനിറ്റ് സംരക്ഷിച്ചു.', 'ലഭിച്ചത്'],
    mai: ['ऑडियो भेटल। ई हमर रिकार्डिंग मे अछि।', 'ई 10 मिनट सँ बेसी छल: पहिल 10 मिनट सहेजल गेल अछि।', 'भेटल'],
    uz: ['Audio qabul qilindi. U Mening yozuvlarim ichida.', '10 daqiqadan uzun edi: dastlabki 10 daqiqa saqlandi.', 'Qabul qilingan'],
    sd: ['آڊيو ملي وئي. اها منهنجي رڪارڊنگ ۾ آهي.', 'اها 10 منٽن کان ڊگهي هئي: پهريان 10 منٽ محفوظ ڪيا ويا.', 'مليل'],
    uk: ['Аудіо отримано. Воно в розділі «Мої записи».', 'Запис довший за 10 хвилин: збережено перші 10.', 'Отримано'],
    su: ['Audio katampi. Aya dina Rekaman kuring.', 'Langkung ti 10 menit: 10 menit kahiji parantos disimpen.', 'Katampi'],
    ig: ['Anatara ụda. Ọ dị na Ndekọ m.', 'Ọ karịrị nkeji 10: echekwala nkeji 10 mbụ.', 'Anatara'],
    ne: ['अडियो प्राप्त भयो। यो मेरो रेकर्डिङ मा छ।', 'यो 10 मिनेटभन्दा लामो थियो: पहिलो 10 मिनेट सुरक्षित गरियो।', 'प्राप्त'],
    az: ['Audio alındı. Mənim qeydlərim bölməsindədir.', '10 dəqiqədən uzun idi: ilk 10 dəqiqə saxlanıldı.', 'Alınıb'],
    zu: ['Umsindo wamukelwe. Usku-Okurekhodiwe kwami.', 'Ubude obungaphezu kwemizuzu eyi-10: kugcinwe imizuzu eyi-10 yokuqala.', 'Kwamukelwe'],
    ceb: ['Nadawat ang audio. Anaa kini sa Akong mga rekording.', 'Kapin kini sa 10 minutos: natipigan ang unang 10.', 'Nadawat'],
    nl: ['Audio ontvangen. Het staat in Mijn opnames.', 'Het duurde langer dan 10 minuten: de eerste 10 zijn bewaard.', 'Ontvangen'],
    ca: ['Àudio rebut. És a Els meus enregistraments.', 'Durava més de 10 minuts: s\'han desat els 10 primers.', 'Rebut'],
    eu: ['Audioa jaso da. Nire grabaketak atalean dago.', '10 minutu baino luzeagoa zen: lehen 10ak gorde dira.', 'Jasoa'],
    gl: ['Audio recibido. Está en As miñas gravacións.', 'Duraba máis de 10 minutos: gardáronse os 10 primeiros.', 'Recibido'],
    sv: ['Ljud mottaget. Det finns i Mina inspelningar.', 'Det var längre än 10 minuter: de första 10 har sparats.', 'Mottaget'],
    fi: ['Ääni vastaanotettu. Se on kohdassa Omat tallenteet.', 'Se kesti yli 10 minuuttia: ensimmäiset 10 tallennettiin.', 'Vastaanotettu'],
    da: ['Lyd modtaget. Den ligger i Mine optagelser.', 'Den var længere end 10 minutter: de første 10 er gemt.', 'Modtaget'],
    no: ['Lyd mottatt. Den ligger i Mine opptak.', 'Den var lengre enn 10 minutter: de første 10 er lagret.', 'Mottatt'],
    el: ['Ο ήχος παραλήφθηκε. Βρίσκεται στις Οι ηχογραφήσεις μου.', 'Διαρκούσε πάνω από 10 λεπτά: αποθηκεύτηκαν τα πρώτα 10.', 'Ληφθέν'],
    cs: ['Zvuk přijat. Je v Moje nahrávky.', 'Byl delší než 10 minut: uložilo se prvních 10.', 'Přijato'],
    hu: ['Hang fogadva. A Felvételeim között van.', '10 percnél hosszabb volt: az első 10 percet mentettük.', 'Fogadott'],
    ro: ['Audio primit. Este în Înregistrările mele.', 'Dura mai mult de 10 minute: au fost salvate primele 10.', 'Primit'],
    he: ['השמע התקבל. הוא נמצא בההקלטות שלי.', 'הוא היה ארוך מ־10 דקות: נשמרו 10 הדקות הראשונות.', 'התקבל']
  };
  const L = window.I18N && window.I18N.lang;
  if (L && L !== 'es' && T[L] && window.I18N.add) { const d = {}; K.forEach((k, i) => { d[k] = T[L][i]; }); window.I18N.add(d); }

  const oyentes = [], recibidos = [];
  let ocupado = null;

  function alRecibir(fn) {
    oyentes.push(fn);
    recibidos.forEach(r => { try { fn(r); } catch (e) { console.warn('Recibir:', e); } });
  }

  function avisar(texto, ms) {
    const G = window.Grabacion, M = window.Musica;
    if (G && G.aviso) G.aviso(texto, ms); else if (M && M.aviso) M.aviso(texto, ms);
  }

  async function decodificarMono(file) {
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
    try {
      const ab = await file.arrayBuffer();
      const b = await new Promise((ok, mal) => { const p = ac.decodeAudioData(ab, ok, mal); if (p && p.then) p.then(ok, mal); });
      const max = Math.round(((window.Grabacion && window.Grabacion.MAX_SEG) || 600) * b.sampleRate);
      const n = Math.min(b.length, max);
      const pcm = new Float32Array(n);
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) pcm[i] += d[i] / b.numberOfChannels; }
      return { pcm, sr: b.sampleRate, cortado: b.length > max };
    } finally { ac.close().catch(() => {}); }
  }

  function nombreDe(file) {
    const n = (file.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').trim();
    return n || tr('Grabación');
  }

  async function revisar() {
    const G = window.Grabacion;
    if (!G || !G.biblioteca || !('caches' in window)) return 0;
    const c = await caches.open(CACHE);
    const claves = (await c.keys()).filter(r => r.url.startsWith(PREF));
    let hechos = 0, videos = 0, cortado = false, fallo = false;
    for (const req of claves) {
      const r = await c.match(req);
      if (!r) continue;
      const blob = await r.blob();
      let nombre = 'audio';
      try { nombre = decodeURIComponent(r.headers.get('X-Nombre') || '') || nombre; } catch (e) {}
      const file = new File([blob], nombre, { type: blob.type || r.headers.get('Content-Type') || '' });
      // un vídeo, si la app sabe abrirlo (Practica): se le da tal cual, sin guardar su sonido en Mis grabaciones
      if (window.Video && window.Video.es(file) && oyentes.length) {
        const rec = { id: null, file, nombre: nombreDe(file) };
        recibidos.push(rec); videos++;
        oyentes.forEach(fn => { try { fn(rec); } catch (e) { console.warn('Recibir:', e); } });
        await c.delete(req);
        continue;
      }
      try {
        const a = await decodificarMono(file);
        const id = await G.biblioteca.guardar({ nombre: nombreDe(file), app: tr('Recibido'), pcm: a.pcm, sr: a.sr, datos: { recibido: true } });
        cortado = cortado || a.cortado;
        const rec = { id, file, nombre: nombreDe(file) };
        recibidos.push(rec); hechos++;
        oyentes.forEach(fn => { try { fn(rec); } catch (e) { console.warn('Recibir:', e); } });
      } catch (e) { console.warn('Recibir: no se pudo abrir', nombre, e); fallo = true; }
      await c.delete(req);
    }
    if (hechos) {
      avisar(tr('Audio recibido. Está en Mis grabaciones.') + (cortado ? ' ' + tr('Duraba más de 10 minutos: se han guardado los 10 primeros.') : ''), 6000);
      if (!oyentes.length) {
        const s = document.getElementById('h-grabaciones');
        const M = window.Musica;
        if (s) setTimeout(() => { if (M && M.abrirSeccion) M.abrirSeccion('grabaciones'); else s.scrollIntoView({ behavior: 'smooth' }); }, 300);
      }
    } else if (fallo) avisar(tr('No se pudo abrir ese audio.'), 6000);
    return hechos + videos;
  }

  function pendientes() { ocupado = ocupado || revisar().finally(() => { ocupado = null; }); return ocupado; }

  window.Recibir = { alRecibir, pendientes };

  // Solo se mira la caché al llegar desde el menú Compartir (?compartido) y se limpia la dirección
  const q = new URLSearchParams(location.search);
  if (q.has('compartido')) {
    q.delete('compartido');
    const s = q.toString();
    try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) {}
    const ir = () => setTimeout(() => pendientes().catch(e => console.warn('Recibir:', e)), 0);
    if (document.readyState === 'complete') ir(); else window.addEventListener('load', ir, { once: true });
  }
})();
