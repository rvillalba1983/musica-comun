/*
 * sello.js — Sello de cera «Creada por Lito» al arrancar (nivel 1: todas las apps).
 *
 * Se carga en <head>, justo después de i18n.js:
 *   <script src="/musica-comun/v1/base/sello.js"></script>
 *
 * Dos sitios (lo pidió Lito):
 * 1. Página de carga: pantalla de papel con el sello estampándose mientras la app carga.
 *    Una vez por visita (sessionStorage); dura lo que tarde en cargar, mínimo ~1,3 s y máximo 4 s;
 *    un toque o una tecla la quita. ?sello=1 la fuerza; ?sello=0 la salta.
 * 2. Pie: un sello pequeño con «Creada por Lito» y enlaces a las demás apps de Lito con su icono
 *    (img/iconos/icono-192.png de cada app; lista APPS, común a todas: una app nueva se añade solo aquí)
 *    y los enlaces «Créditos» y «Privacidad y aviso legal», al final del <footer> de la página (siempre).
 * 3. Créditos: el enlace pone #creditos y carga creditos.js (no hace falta cargarlo en las webs).
 * 5. Rutinas: el enlace «Rutinas» pone #rutinas y carga rutina.js; también se carga si llega ?rutina= o hay
 *    una rutina en curso en esta pestaña (pasos de práctica entre apps; ver ese archivo).
 *    Además (20-dic) un botón «Rutinas» con icono ARRIBA, junto al selector de idioma, en todas las apps.
 * 7. Diario de práctica: carga diario.js al terminar de cargar la app; «Mi práctica» (#mi-practica) está en el pie y
 *    ARRIBA, un botón redondo con un calendario al lado de «Rutinas».
 * 8. Copia de seguridad: el enlace «Copia de seguridad» del pie pone #copia y carga copia.js (también si llega
 *    #copia=…, el enlace de su código QR).
 * 10. Cuaderno de alumnos: el enlace «Cuaderno de alumnos» del pie pone #cuaderno y carga cuaderno.js.
 * 11. Audición de alumnos: #audicion carga audicion.js (botón en Directo y en el cuaderno) y #audicion-pantalla, solo la pantalla para la sala.
 * 9. Atajos del icono: si llega ?atajo= (los shortcuts del manifest de cada app), carga atajos.js.
 * 4. Métricas: carga metricas.js al terminar de cargar la app (uso anónimo; ver ese archivo).
 * 12. Micrófono: carga micro.js con la página (en iPhone, poder abrir el micro después de haber sonado).
 * 6. Enlace corto (?e=código): si la app no carga enlaces.js, lo carga para que salte a la dirección entera.
 * El anillo del sello dice «CREADA POR LITO» (es la marca); la frase de debajo va en el idioma de la app.
 */
(function () {
  'use strict';
  const NOMBRE = 'Lito';
  // «Creada por Lito» en los 62 idiomas de i18n.js ({n} = el nombre)
  const FRASE = {
    en: 'Created by {n}', zh: '由{n}创作', 'zh-TW': '由{n}創作', hi: '{n} द्वारा निर्मित',
    ar: 'من إبداع {n}', fr: 'Créée par {n}', bn: '{n} দ্বারা নির্মিত', pt: 'Criada por {n}',
    ru: 'Создано: {n}', ur: '{n} کی تخلیق', id: 'Dibuat oleh {n}', de: 'Erstellt von {n}',
    ja: '制作：{n}', mr: '{n} यांनी बनवले', te: '{n} రూపొందించారు', tr: '{n} tarafından yapıldı',
    ta: '{n} உருவாக்கியது', vi: 'Tạo bởi {n}', ko: '{n} 제작', tl: 'Ginawa ni {n}',
    fa: 'ساختهٔ {n}', ha: '{n} ne ya ƙirƙira', sw: 'Imetengenezwa na {n}', jv: 'Digawe dening {n}',
    it: 'Creata da {n}', pa: '{n} ਵੱਲੋਂ ਬਣਾਈ', gu: '{n} દ્વારા બનાવેલ', th: 'สร้างโดย {n}',
    kn: '{n} ರಚಿಸಿದ್ದು', bho: '{n} के बनावल', am: 'በ{n} የተሰራ', yo: 'Láti ọwọ́ {n}',
    ms: 'Dicipta oleh {n}', ps: 'د {n} جوړونه', my: '{n} ဖန်တီးသည်', or: '{n} ଦ୍ୱାରା ନିର୍ମିତ',
    pl: 'Stworzone przez {n}', ml: '{n} നിർമ്മിച്ചത്', mai: '{n} द्वारा निर्मित',
    uz: '{n} tomonidan yaratilgan', sd: '{n} جي ٺاهيل', uk: 'Створено: {n}', su: 'Dijieun ku {n}',
    ig: '{n} mere ya', ne: '{n} द्वारा निर्मित', az: '{n} tərəfindən yaradılıb', zu: 'Kwenziwe ngu-{n}',
    ceb: 'Gihimo ni {n}', nl: 'Gemaakt door {n}', ca: 'Creada per {n}', eu: '{n}k sortua',
    gl: 'Creada por {n}', sv: 'Skapad av {n}', fi: 'Tekijä: {n}', da: 'Skabt af {n}',
    no: 'Laget av {n}', el: 'Δημιουργία: {n}', cs: 'Vytvořil {n}', hu: 'Készítette: {n}',
    ro: 'Creată de {n}', he: 'נוצר על ידי {n}'
  };
  // [«Créditos», «Privacidad y aviso legal»] en los 62 idiomas
  const PIE = {
    es: ['Créditos', 'Privacidad y aviso legal'], am: ['ምስጋና', 'ግላዊነት እና ሕጋዊ ማስታወቂያ'],
    ar: ['الشكر والتراخيص', 'الخصوصية والإشعار القانوني'], az: ['Təşəkkürlər', 'Məxfilik və hüquqi bildiriş'],
    bho: ['श्रेय', 'गोपनीयता आ कानूनी सूचना'], bn: ['কৃতজ্ঞতা', 'গোপনীয়তা ও আইনি বিজ্ঞপ্তি'],
    ca: ['Crèdits', 'Privacitat i avís legal'], ceb: ['Mga kredito', 'Privacy ug legal nga pahibalo'],
    cs: ['Poděkování a licence', 'Soukromí a právní upozornění'],
    da: ['Kreditering', 'Privatliv og juridisk meddelelse'], de: ['Credits', 'Datenschutz und Impressum'],
    el: ['Συντελεστές', 'Απόρρητο και νομική σημείωση'], en: ['Credits', 'Privacy and legal notice'],
    eu: ['Kredituak', 'Pribatutasuna eta lege-oharra'], fa: ['دست‌اندرکاران', 'حریم خصوصی و اطلاعیهٔ حقوقی'],
    fi: ['Tekijät', 'Tietosuoja ja oikeudelliset tiedot'],
    fr: ['Crédits', 'Confidentialité et mentions légales'], gl: ['Créditos', 'Privacidade e aviso legal'],
    gu: ['શ્રેય', 'ગોપનીયતા અને કાનૂની સૂચના'], ha: ['Godiya', 'Sirri da sanarwar doka'],
    he: ['קרדיטים', 'פרטיות והודעה משפטית'], hi: ['श्रेय', 'गोपनीयता और कानूनी सूचना'],
    hu: ['Közreműködők', 'Adatvédelem és jogi nyilatkozat'], id: ['Kredit', 'Privasi dan pemberitahuan hukum'],
    ig: ['Ekele', 'Nzuzo na ọkwa iwu'], it: ['Crediti', 'Privacy e note legali'], ja: ['クレジット', 'プライバシーと法的通知'],
    jv: ['Kredit', 'Privasi lan pemberitahuan hukum'], kn: ['ಕೃತಜ್ಞತೆಗಳು', 'ಗೌಪ್ಯತೆ ಮತ್ತು ಕಾನೂನು ಸೂಚನೆ'],
    ko: ['크레딧', '개인정보 및 법적 고지'], mai: ['श्रेय', 'गोपनीयता आ कानूनी सूचना'],
    ml: ['കടപ്പാട്', 'സ്വകാര്യതയും നിയമ അറിയിപ്പും'], mr: ['श्रेय', 'गोपनीयता आणि कायदेशीर सूचना'],
    ms: ['Kredit', 'Privasi dan notis undang-undang'],
    my: ['ကျေးဇူးတင်လွှာ', 'ကိုယ်ရေးအချက်အလက်နှင့် ဥပဒေဆိုင်ရာ အသိပေးချက်'],
    ne: ['श्रेय', 'गोपनीयता र कानुनी सूचना'], nl: ['Credits', 'Privacy en juridische kennisgeving'],
    no: ['Kreditering', 'Personvern og juridisk informasjon'], or: ['ଶ୍ରେୟ', 'ଗୋପନୀୟତା ଓ ଆଇନଗତ ସୂଚନା'],
    pa: ['ਸਿਹਰਾ', 'ਪਰਦੇਦਾਰੀ ਅਤੇ ਕਾਨੂੰਨੀ ਨੋਟਿਸ'], pl: ['Twórcy i licencje', 'Prywatność i nota prawna'],
    ps: ['کرېډټونه', 'محرمیت او قانوني خبرتیا'], pt: ['Créditos', 'Privacidade e aviso legal'],
    ro: ['Credite', 'Confidențialitate și aviz juridic'],
    ru: ['Авторы и лицензии', 'Конфиденциальность и правовая информация'],
    sd: ['ڪريڊٽس', 'رازداري ۽ قانوني نوٽيس'], su: ['Kredit', 'Privasi sareng béwara hukum'],
    sv: ['Medverkande', 'Integritet och juridisk information'],
    sw: ['Shukrani', 'Faragha na ilani ya kisheria'], ta: ['நன்றிகள்', 'தனியுரிமை மற்றும் சட்ட அறிவிப்பு'],
    te: ['క్రెడిట్స్', 'గోప్యత మరియు చట్టపరమైన నోటీసు'], th: ['เครดิต', 'ความเป็นส่วนตัวและประกาศทางกฎหมาย'],
    tl: ['Mga kredito', 'Privacy at legal na abiso'], tr: ['Emeği geçenler', 'Gizlilik ve yasal uyarı'],
    uk: ['Автори та ліцензії', 'Конфіденційність і правова інформація'],
    ur: ['کریڈٹس', 'رازداری اور قانونی نوٹس'], uz: ['Mualliflar', 'Maxfiylik va huquqiy ma’lumot'],
    vi: ['Ghi công', 'Quyền riêng tư và thông báo pháp lý'], yo: ['Ìmoore', 'Àṣírí àti àkíyèsí òfin'],
    zh: ['致谢', '隐私与法律声明'], 'zh-TW': ['致謝', '隱私與法律聲明'], zu: ['Ukubonga', 'Ubumfihlo nesaziso somthetho']
  };
  // «Rutinas» (rutina.js: pasos de práctica entre apps, se comparten por enlace) en los 62 idiomas
  const RUTINAS = {
    es: 'Rutinas', en: 'Routines', zh: '练习计划', 'zh-TW': '練習計畫', hi: 'अभ्यास दिनचर्या', ar: 'روتين التمرين', fr: 'Routines',
    bn: 'অনুশীলনের রুটিন', pt: 'Rotinas', ru: 'Распорядок занятий', ur: 'مشق کے معمولات', id: 'Rutinitas', de: 'Übungsroutinen',
    ja: '練習メニュー', mr: 'सराव दिनक्रम', te: 'సాధన దినచర్యలు', tr: 'Çalışma rutinleri', ta: 'பயிற்சி வழக்கங்கள்',
    vi: 'Lịch tập', ko: '연습 루틴', tl: 'Mga routine', fa: 'برنامهٔ تمرین', ha: 'Tsarin atisaye', sw: 'Ratiba za mazoezi',
    jv: 'Rutinitas latihan', it: 'Routine', pa: 'ਅਭਿਆਸ ਰੁਟੀਨ', gu: 'અભ્યાસ દિનચર્યા', th: 'ตารางฝึกซ้อม', kn: 'ಅಭ್ಯಾಸ ದಿನಚರಿ',
    bho: 'अभ्यास दिनचर्या', am: 'የልምምድ መርሃ ግብሮች', yo: 'Ètò ìdánrawò', ms: 'Rutin latihan', ps: 'د تمرین ورځنی کارونه',
    my: 'လေ့ကျင့်ရေး အစီအစဉ်များ', or: 'ଅଭ୍ୟାସ ଦିନଚର୍ଯ୍ୟା', pl: 'Plany ćwiczeń', ml: 'പരിശീലന ദിനചര്യകൾ', mai: 'अभ्यास दिनचर्या',
    uz: 'Mashq tartiblari', sd: 'مشق جا معمول', uk: 'Плани занять', su: 'Rutinitas latihan', ig: 'Usoro mmega',
    ne: 'अभ्यास दिनचर्या', az: 'Məşq rejimləri', zu: 'Izinhlelo zokuzilolonga', ceb: 'Mga rutina', nl: 'Oefenroutines',
    ca: 'Rutines', eu: 'Errutinak', gl: 'Rutinas', sv: 'Övningsrutiner', fi: 'Harjoitusrutiinit', da: 'Øverutiner',
    no: 'Øverutiner', el: 'Ρουτίνες εξάσκησης', cs: 'Cvičební plány', hu: 'Gyakorlási rutinok', ro: 'Rutine de exersare',
    he: 'שגרות תרגול'
  };
  // «Mi práctica» (diario.js: diario de práctica automático) en los 62 idiomas
  const DIARIO = {
    es: 'Mi práctica', en: 'My practice', zh: '我的练习', 'zh-TW': '我的練習', hi: 'मेरा अभ्यास', ar: 'تمريني', fr: 'Ma pratique',
    bn: 'আমার অনুশীলন', pt: 'Minha prática', ru: 'Мои занятия', ur: 'میری مشق', id: 'Latihanku', de: 'Meine Übung', ja: 'わたしの練習',
    mr: 'माझा सराव', te: 'నా సాధన', tr: 'Çalışmalarım', ta: 'என் பயிற்சி', vi: 'Luyện tập của tôi', ko: '내 연습',
    tl: 'Ang ensayo ko', fa: 'تمرین من', ha: 'Atisayena', sw: 'Mazoezi yangu', jv: 'Latihanku', it: 'La mia pratica',
    pa: 'ਮੇਰਾ ਅਭਿਆਸ', gu: 'મારો અભ્યાસ', th: 'การฝึกของฉัน', kn: 'ನನ್ನ ಅಭ್ಯಾಸ', bho: 'हमार अभ्यास', am: 'ልምምዴ', yo: 'Ìdánrawò mi',
    ms: 'Latihan saya', ps: 'زما تمرین', my: 'ကျွန်ုပ်၏ လေ့ကျင့်မှု', or: 'ମୋ ଅଭ୍ୟାସ', pl: 'Moje ćwiczenia', ml: 'എന്റെ പരിശീലനം',
    mai: 'हमर अभ्यास', uz: 'Mening mashqim', sd: 'منهنجي مشق', uk: 'Мої заняття', su: 'Latihan kuring', ig: 'Mmega m',
    ne: 'मेरो अभ्यास', az: 'Məşqim', zu: 'Ukuzilolonga kwami', ceb: 'Akong pagbansay', nl: 'Mijn oefening', ca: 'La meva pràctica',
    eu: 'Nire praktika', gl: 'A miña práctica', sv: 'Min övning', fi: 'Harjoitteluni', da: 'Min øvning', no: 'Min øving',
    el: 'Η εξάσκησή μου', cs: 'Moje cvičení', hu: 'A gyakorlásom', ro: 'Exersarea mea', he: 'התרגול שלי'
  };
  // «Copia de seguridad» (copia.js) en los 62 idiomas
  const COPIA = {
    es: 'Copia de seguridad', en: 'Backup', zh: '备份', 'zh-TW': '備份', hi: 'बैकअप', ar: 'نسخة احتياطية', fr: 'Sauvegarde',
    bn: 'ব্যাকআপ', pt: 'Cópia de segurança', ru: 'Резервная копия', ur: 'بیک اپ', id: 'Cadangan', de: 'Sicherung', ja: 'バックアップ',
    mr: 'बॅकअप', te: 'బ్యాకప్', tr: 'Yedek', ta: 'காப்புப்பிரதி', vi: 'Sao lưu', ko: '백업', tl: 'Backup', fa: 'پشتیبان‌گیری',
    ha: 'Ajiyar tsaro', sw: 'Nakala rudufu', jv: 'Cadhangan', it: 'Copia di sicurezza', pa: 'ਬੈਕਅੱਪ', gu: 'બેકઅપ',
    th: 'สำรองข้อมูล', kn: 'ಬ್ಯಾಕಪ್', bho: 'बैकअप', am: 'ምትኬ', yo: 'Ẹ̀dà àfipamọ́', ms: 'Sandaran', ps: 'بک‌اپ',
    my: 'အရန်သိမ်းဆည်းမှု', or: 'ବ୍ୟାକଅପ୍', pl: 'Kopia zapasowa', ml: 'ബാക്കപ്പ്', mai: 'बैकअप', uz: 'Zaxira nusxa', sd: 'بيڪ اپ',
    uk: 'Резервна копія', su: 'Cadangan', ig: 'Ndabere', ne: 'ब्याकअप', az: 'Ehtiyat nüsxə', zu: 'Isipele', ceb: 'Backup',
    nl: 'Back-up', ca: 'Còpia de seguretat', eu: 'Segurtasun-kopia', gl: 'Copia de seguridade', sv: 'Säkerhetskopia',
    fi: 'Varmuuskopio', da: 'Sikkerhedskopi', no: 'Sikkerhetskopi', el: 'Αντίγραφο ασφαλείας', cs: 'Záloha',
    hu: 'Biztonsági mentés', ro: 'Copie de siguranță', he: 'גיבוי'
  };
  // «Cuaderno de alumnos» (cuaderno.js) en los 62 idiomas
  const CUADERNO = {
    es: 'Cuaderno de alumnos', en: 'Student notebook', zh: '学生记录本', 'zh-TW': '學生記錄本', hi: 'विद्यार्थी नोटबुक',
    ar: 'دفتر الطلاب', fr: 'Carnet d’élèves', bn: 'শিক্ষার্থীদের খাতা', pt: 'Caderno de alunos', ru: 'Тетрадь учеников',
    ur: 'طلبہ کی نوٹ بک', id: 'Buku catatan murid', de: 'Schülerheft', ja: '生徒ノート', mr: 'विद्यार्थ्यांची वही',
    te: 'విద్యార్థుల నోట్‌బుక్', tr: 'Öğrenci defteri', ta: 'மாணவர் குறிப்பேடு', vi: 'Sổ học viên', ko: '학생 노트',
    tl: 'Kuwaderno ng mga estudyante', fa: 'دفتر هنرجویان', ha: 'Littafin ɗalibai', sw: 'Daftari la wanafunzi',
    jv: 'Buku cathetan murid', it: 'Quaderno degli allievi', pa: 'ਵਿਦਿਆਰਥੀ ਕਾਪੀ', gu: 'વિદ્યાર્થીઓની નોટબુક',
    th: 'สมุดบันทึกนักเรียน', kn: 'ವಿದ್ಯಾರ್ಥಿಗಳ ಪುಸ್ತಕ', bho: 'विद्यार्थी लोग के कॉपी', am: 'የተማሪዎች ማስታወሻ',
    yo: 'Ìwé àkọsílẹ̀ akẹ́kọ̀ọ́', ms: 'Buku catatan pelajar', ps: 'د زده کوونکو کتابچه', my: 'ကျောင်းသားမှတ်စု',
    or: 'ଛାତ୍ରଛାତ୍ରୀଙ୍କ ଖାତା', pl: 'Zeszyt uczniów', ml: 'വിദ്യാർത്ഥികളുടെ നോട്ട്ബുക്ക്', mai: 'विद्यार्थी सभक कॉपी',
    uz: 'O‘quvchilar daftari', sd: 'شاگردن جي ڪاپي', uk: 'Зошит учнів', su: 'Buku catetan murid',
    ig: 'Akwụkwọ ụmụ akwụkwọ', ne: 'विद्यार्थी कापी', az: 'Şagird dəftəri', zu: 'Incwadi yabafundi',
    ceb: 'Kuwaderno sa mga estudyante', nl: 'Leerlingenschrift', ca: 'Quadern d’alumnes', eu: 'Ikasleen koadernoa',
    gl: 'Caderno de alumnos', sv: 'Elevbok', fi: 'Oppilasvihko', da: 'Elevbog', no: 'Elevbok', el: 'Τετράδιο μαθητών',
    cs: 'Sešit žáků', hu: 'Tanulói füzet', ro: 'Caietul elevilor', he: 'מחברת תלמידים'
  };
  const CLAVE = 'musica-sello-visto';
  // Todas las apps de Lito: [carpeta en rvillalba1983.github.io, nombre en español, nombre en los demás idiomas].
  // La app actual no sale en su pie.
  const APPS = [
    ['metronomo-flamenco', 'Metrónomo flamenco', 'Flamenco metronome'],
    ['metronomo-latino', 'Metrónomo latino', 'Latin metronome'],
    ['metronomo-cancion-autor', 'Metrónomo de canción de autor', 'Singer-songwriter metronome'],
    ['metronomo-estilos', 'Metrónomo de estilos', 'Styles metronome'],
    ['afina', 'Afina', 'Afina'],
    ['practica', 'Practica', 'Practica'],
    ['directo', 'Directo', 'Directo'],
    ['aprende', 'Aprende', 'Aprende']
  ];
  const q = new URLSearchParams(location.search).get('sello');
  const lang = (window.I18N && I18N.lang) || document.documentElement.lang || 'es';
  const frase = FRASE[lang] ? FRASE[lang].replace('{n}', NOMBRE) : '';
  // Borde del lacre: un círculo irregular (siempre el mismo) con dos goterones
  function borde() {
    const n = 72, pts = [];
    let s = 7;
    const azar = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let r = 92 + Math.sin(a * 5 + 1) * 2.2 + Math.sin(a * 11) * 1.4 + (azar() - 0.5) * 2.6;
      r += 9 * Math.exp(-Math.pow((a - 0.75) / 0.13, 2));   // goterón abajo a la derecha
      r += 6 * Math.exp(-Math.pow((a - 3.75) / 0.11, 2));   // otro arriba a la izquierda
      r += 4 * Math.exp(-Math.pow((a - 2.2) / 0.09, 2));
      pts.push([100 + r * Math.cos(a), 100 + r * Math.sin(a)]);
    }
    // Curva suave (Catmull-Rom → Bézier)
    let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + c1.map(v => v.toFixed(1)).join(' ') + ' ' + c2.map(v => v.toFixed(1)).join(' ') +
        ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + 'Z';
  }

  function sello(id) {
    return `
<svg viewBox="-6 -6 212 212" width="100%" height="100%" aria-hidden="true">
  <defs>
    <radialGradient id="${id}-cera" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="#C8323A"/>
      <stop offset=".45" stop-color="#9A1622"/>
      <stop offset="1" stop-color="#5C0A12"/>
    </radialGradient>
    <radialGradient id="${id}-hueco" cx="60%" cy="66%" r="70%">
      <stop offset="0" stop-color="#8E1622"/>
      <stop offset="1" stop-color="#650A13"/>
    </radialGradient>
    <filter id="${id}-textura" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="ruido"/>
      <feColorMatrix in="ruido" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .16 0" result="grano"/>
      <feComposite in="grano" in2="SourceGraphic" operator="in" result="g2"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g2"/></feMerge>
    </filter>
    <filter id="${id}-relieve" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation=".7" result="b"/>
      <feOffset in="b" dx="-1" dy="-1" result="luz"/>
      <feOffset in="b" dx="1.3" dy="1.5" result="sombra"/>
      <feFlood flood-color="#FFB4A8" flood-opacity=".85"/><feComposite in2="luz" operator="in" result="L"/>
      <feFlood flood-color="#2A0306" flood-opacity=".75"/><feComposite in2="sombra" operator="in" result="S"/>
      <feMerge><feMergeNode in="S"/><feMergeNode in="L"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <path id="${id}-anillo" d="M100 100m-58 0a58 58 0 1 1 116 0a58 58 0 1 1-116 0"/>
  </defs>
  <path d="${borde()}" fill="url(#${id}-cera)" filter="url(#${id}-textura)"/>
  <ellipse cx="72" cy="58" rx="34" ry="16" fill="#fff" opacity=".10" transform="rotate(-30 72 58)"/>
  <g filter="url(#${id}-relieve)">
    <circle cx="100" cy="100" r="74" fill="url(#${id}-hueco)"/>
    <circle cx="100" cy="100" r="70" fill="none" stroke="#B42C38" stroke-width="1.6"/>
    <circle cx="100" cy="100" r="46" fill="none" stroke="#B42C38" stroke-width="1.4"/>
    <text font-family="'Cormorant Garamond','Young Serif',Georgia,'Times New Roman',serif" font-size="15.5"
      font-weight="700" letter-spacing="2.2" fill="#C23440">
      <textPath href="#${id}-anillo" startOffset="25%" text-anchor="middle">✦ CREADA POR LITO ✦</textPath>
    </text>
    <text font-family="Georgia,'Times New Roman',serif" font-size="12" fill="#C23440">
      <textPath href="#${id}-anillo" startOffset="75%" text-anchor="middle">❦</textPath>
    </text>
    <text x="100" y="121" text-anchor="middle" font-family="Georgia,'Times New Roman',serif"
      font-style="italic" font-weight="700" font-size="62" fill="#C23440">L</text>
    <path d="M70 128q30 10 60 0" fill="none" stroke="#C23440" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;
  }

  // Los usa marca.js: el icono de la app y este sello en las fotos y los vídeos
  window.SelloSvg = sello;
  window.AppsLito = APPS;

  const frasePie = frase || 'Creada por ' + NOMBRE;
  const quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = `
.sello-carga{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:18px;background:radial-gradient(ellipse at 50% 45%,#FBF5EA 0,#F1E6D2 55%,#DCCAA9 100%);
  transition:opacity .45s ease}
.sello-carga::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;
  background:repeating-linear-gradient(0deg,rgba(120,90,50,.05) 0 1px,transparent 1px 3px)}
.sello-carga .sello-cera{width:min(48vmin,230px);aspect-ratio:1;opacity:0;transform-origin:50% 50%;
  filter:drop-shadow(0 8px 12px rgba(60,20,10,.35))}
.sello-carga.estampa .sello-cera{animation:sello-cae .75s cubic-bezier(.2,.9,.3,1.15) forwards}
.sello-carga .sello-frase{font:600 italic clamp(16px,3.8vmin,21px)/1.2 Georgia,'Times New Roman',serif;color:#5A2A1C;
  letter-spacing:.02em;opacity:0}
.sello-carga.estampa .sello-frase{animation:sello-frase .5s .45s ease forwards}
.sello-carga.fuera{opacity:0;pointer-events:none}
@keyframes sello-cae{0%{transform:scale(1.8) rotate(-16deg);opacity:0}60%{transform:scale(.95) rotate(-8deg);opacity:1}
  80%{transform:scale(1.02) rotate(-8deg);opacity:1}100%{transform:scale(1) rotate(-8deg);opacity:1}}
@keyframes sello-frase{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sello-carga.estampa .sello-cera,.sello-carga.estampa .sello-frase{animation:none;opacity:1}
  .sello-carga .sello-cera{transform:rotate(-8deg)}}
.sello-firma{margin:18px auto 6px;clear:both;text-align:center}
.sello-apps{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 18px;margin:12px 0 0;padding:0 8px}
.sello-apps a{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:inherit;font-weight:700;
  text-decoration:none;opacity:.9;line-height:1.15;text-align:start}
.sello-apps a span{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
.sello-apps a:hover{opacity:1}
.sello-apps img{width:32px;height:32px;flex:none;border-radius:23%;box-shadow:0 0 0 1px rgba(128,128,128,.35),0 1px 3px rgba(0,0,0,.28)}
@media (max-width:520px){.sello-apps{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;justify-items:start;
  max-width:440px;margin-inline:auto}.sello-apps a{font-size:.92em}}
.sello-creditos{margin:10px 0 0;font-size:.92em}
.sello-creditos a{color:inherit;opacity:.8;text-decoration:underline;text-underline-offset:3px}
.sello-creditos a:hover{opacity:1}
.sello-pie{display:flex;align-items:center;justify-content:center;gap:10px;margin:0;text-decoration:none;color:inherit}
.sello-pie .sello-cera{width:64px;height:64px;flex:none;transform:rotate(-8deg);filter:drop-shadow(0 3px 4px rgba(0,0,0,.3))}
.sello-pie span{font:italic 600 15px/1.2 Georgia,'Times New Roman',serif;opacity:.85}`;
  const estilo = document.createElement('style');
  estilo.textContent = css;
  (document.head || document.documentElement).appendChild(estilo);

  // 1. Página de carga
  let ver = q !== '0';
  try {
    if (q !== '1' && sessionStorage.getItem(CLAVE)) ver = false;
    sessionStorage.setItem(CLAVE, '1');
  } catch (e) { /* sin sessionStorage: se muestra siempre */ }
  if (ver) {
    const capa = document.createElement('div');
    capa.className = 'sello-carga';
    capa.setAttribute('role', 'img');
    capa.setAttribute('aria-label', frasePie);
    capa.innerHTML = '<div class="sello-cera">' + sello('slc') + '</div><div class="sello-frase" dir="auto"></div>';
    capa.lastChild.textContent = frasePie;
    document.documentElement.appendChild(capa);
    let t0 = 0, ido = false, cargada = document.readyState === 'complete';
    const MIN = quieto ? 900 : 1300, MAX = 4000;
    const quitar = () => {
      if (ido) return;
      ido = true;
      ['pointerdown', 'keydown'].forEach(t => removeEventListener(t, quitar, true));
      capa.classList.add('fuera');
      setTimeout(() => capa.remove(), 480);
    };
    const quizas = () => { if (cargada && t0 && performance.now() - t0 >= MIN) quitar(); };
    // La animación empieza con el primer fotograma que se pinta (no antes, con la pantalla en blanco)
    requestAnimationFrame(() => {
      t0 = performance.now();
      capa.classList.add('estampa');
      setTimeout(quizas, MIN);
      setTimeout(quitar, MAX);
    });
    addEventListener('load', () => { cargada = true; quizas(); });
    ['pointerdown', 'keydown'].forEach(t => addEventListener(t, quitar, true));
  }

  // Nombre de una app por su carpeta; en España, el nombre en español. Lo usan el pie y avisos.js
  const nombreDe = a => (/^(es|ca|gl|eu)$/.test(lang) ? a[1] : a[2]);
  window.NombreApp = id => { const a = APPS.find(q => q[0] === id); return a ? nombreDe(a) : ''; };

  // 2. Sello pequeño al pie de la página
  function pie() {
    if (document.querySelector('.sello-firma')) return;
    const f = document.querySelector('footer');
    const sitio = (f && (f.querySelector('.pie') || f)) || document.body;
    const caja = document.createElement('div');
    caja.className = 'sello-firma';
    const d = document.createElement('p');
    d.className = 'sello-pie';
    d.innerHTML = '<span class="sello-cera" aria-hidden="true">' + sello('slp') + '</span><span dir="auto"></span>';
    d.lastChild.textContent = frasePie;
    caja.appendChild(d);
    const aqui = location.pathname.split('/').filter(Boolean)[0] || '';
    const nav = document.createElement('nav');
    nav.className = 'sello-apps';
    nav.setAttribute('aria-label', frasePie);
    APPS.filter(a => a[0] !== aqui).forEach(a => {
      const e = document.createElement('a');
      e.href = '/' + a[0] + '/';
      // El icono de cada app (el mismo de su manifest) y su nombre; en España, el nombre en español
      const icono = document.createElement('img');
      icono.src = '/' + a[0] + '/img/iconos/icono-192.png';
      icono.alt = '';
      icono.width = icono.height = 32;
      icono.loading = 'lazy';
      icono.decoding = 'async';
      const nombre = document.createElement('span');
      nombre.textContent = nombreDe(a);
      e.append(icono, nombre);
      nav.appendChild(e);
    });
    caja.appendChild(nav);
    // Créditos: todo lo que usa la app (creditos.js, se carga al abrirlo)
    const c = document.createElement('p');
    c.className = 'sello-creditos';
    // y la página legal común (legal.html, en español o inglés según el idioma)
    const txt = PIE[lang] || PIE.es;
    c.innerHTML = '<a href="#mi-practica"></a> · <a href="#rutinas"></a> · <a href="#cuaderno"></a> · <a href="#copia"></a> · <a href="#creditos"></a> · <a></a>';
    c.firstChild.textContent = DIARIO[lang] || DIARIO.es;
    c.children[1].textContent = RUTINAS[lang] || RUTINAS.es;
    c.children[2].textContent = CUADERNO[lang] || CUADERNO.es;
    c.children[3].textContent = COPIA[lang] || COPIA.es;
    c.children[4].textContent = txt[0];
    c.lastChild.href = '/musica-comun/v1/base/legal.html?lang=' + encodeURIComponent(lang);
    c.lastChild.textContent = txt[1];
    caja.appendChild(c);
    sitio.appendChild(caja);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pie, { once: true });
  else pie();

  // 3. Créditos (#creditos): carga creditos.js la primera vez. Si este sello.js llega sin creditos.js, el
  //    enlace solo pone #creditos en la dirección; nada falla.
  const DIR = ((document.currentScript && document.currentScript.src) || '').replace(/[^/]*$/, '');
  // 12. Micrófono: tiene que estar antes que lo demás (sin document.write, justo después)
  if (DIR && !window.SesionAudio) {
    if (document.readyState === 'loading') document.write('<script charset="utf-8" src="' + DIR + 'micro.js"><\/script>');
    else { const s = document.createElement('script'); s.src = DIR + 'micro.js'; document.head.appendChild(s); }
  }
  let cargando = false;
  function creditos(historia) {
    if (window.Creditos) return window.Creditos.abrir(historia);
    if (cargando || !DIR) return;
    cargando = true;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'creditos.js';
    s.onload = () => { if (window.Creditos && location.hash === '#creditos') window.Creditos.abrir(historia); };
    s.onerror = () => { cargando = false; };
    document.head.appendChild(s);
  }
  addEventListener('hashchange', () => { if (location.hash === '#creditos' && !window.Creditos) creditos(true); });
  if (location.hash === '#creditos') {
    if (document.readyState === 'complete') creditos(false);
    else addEventListener('load', () => creditos(false), { once: true });
  }

  // 5. Rutinas (#rutinas, ?rutina= o una rutina en curso en esta pestaña): carga rutina.js. Si falta el
  //    archivo, el enlace solo pone #rutinas en la dirección; nada falla.
  let rutinaPedida = false;
  function rutina() {
    if (window.Rutina || rutinaPedida || !DIR) return;
    rutinaPedida = true;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'rutina.js';
    s.onerror = () => { rutinaPedida = false; };
    document.head.appendChild(s);
  }
  let enCurso = false;
  try { enCurso = !!sessionStorage.getItem('musica-comun:rutina-curso'); } catch (e) {}
  if (location.hash === '#rutinas' || /[?&]rutina=/.test(location.search) || enCurso) {
    if (document.readyState === 'complete') rutina();
    else addEventListener('load', rutina, { once: true });
  }
  addEventListener('hashchange', () => { if (location.hash === '#rutinas') rutina(); });

  // 5b. Botón «Rutinas» ARRIBA (20-dic, Lito: en el pie nadie llega): pastilla con icono de lista con checks
  //     pegada al selector de idioma (.idioma de i18n.js), con el mismo aspecto que ese selector en cada app
  //     (en los metrónomos la pastilla es .idioma; en las utilidades, .idioma-ico). Va al lado del idioma que
  //     mira hacia dentro de la pantalla y se recoloca al cambiar el tamaño. Sin .idioma: arriba a la derecha.
  const ICONO_RUTINAS = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="18" rx="2.5"/><path d="M9 2.5h6v3H9z"/><path d="M7.5 11l1.6 1.6 2.6-2.8M14 11.2h3M7.5 16.5l1.6 1.6 2.6-2.8M14 16.7h3"/></svg>';
  const ICONO_DIARIO = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="16.5" rx="2.5"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4M8.5 15l2.5 2.5 4.5-4.5"/></svg>';
  function botonArriba() {
    if (document.querySelector('.rutinas-arriba')) return;
    const b = document.createElement('a');
    b.className = 'rutinas-arriba';
    b.href = '#rutinas';
    b.setAttribute('translate', 'no');
    b.innerHTML = ICONO_RUTINAS + '<span></span>';
    const txt = RUTINAS[lang] || RUTINAS.es;
    b.lastChild.textContent = txt;
    b.title = txt;
    b.setAttribute('aria-label', txt);
    b.addEventListener('click', ev => {
      // ya en #rutinas (panel cerrado a mano): volver a abrirlo
      if (location.hash === '#rutinas') { ev.preventDefault(); if (window.Rutina) window.Rutina.abrir(); else rutina(); }
    });
    // «Mi práctica»: solo el icono, para que quepan los dos en un móvil estrecho
    const m = document.createElement('a');
    m.className = 'rutinas-arriba practica-arriba';
    m.href = '#mi-practica';
    m.innerHTML = ICONO_DIARIO;
    m.title = DIARIO[lang] || DIARIO.es;
    m.setAttribute('aria-label', m.title);
    m.addEventListener('click', ev => {
      if (location.hash === '#mi-practica') { ev.preventDefault(); if (window.Diario) window.Diario.abrir(); else diario(); }
    });
    const est = document.createElement('style');
    est.textContent = '.rutinas-arriba{position:absolute;z-index:50;display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;' +
      'text-decoration:none;white-space:nowrap;cursor:pointer;line-height:1;max-width:calc(100vw - 24px)}' +
      '.rutinas-arriba span{overflow:hidden;text-overflow:ellipsis}' +
      '.rutinas-arriba svg{flex:none}' +
      '.practica-arriba{justify-content:center}' +
      '.rutinas-arriba:hover{filter:brightness(1.15)}' +
      '.rutinas-arriba:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
      '@media print{.rutinas-arriba{display:none}}';
    document.head.appendChild(est);
    const idioma = document.querySelector('.idioma');
    if (!idioma || !idioma.parentNode) {
      Object.assign(b.style, { position: 'fixed', top: '10px', right: '12px', padding: '6px 12px', borderRadius: '999px',
        border: '1px solid currentColor', background: 'rgba(0,0,0,.35)', color: '#fff', font: '600 .8rem system-ui,sans-serif' });
      document.body.appendChild(b);
      m.style.cssText = b.style.cssText;
      m.style.padding = '6px 9px'; m.style.right = (b.offsetWidth + 20) + 'px';
      document.body.appendChild(m);
      return;
    }
    idioma.parentNode.insertBefore(b, idioma.nextSibling);
    b.parentNode.insertBefore(m, b.nextSibling);
    // aspecto: copia la pastilla del idioma
    const ico = idioma.querySelector('.idioma-ico');
    const ci = getComputedStyle(idioma);
    const pastilla = (parseFloat(ci.borderTopWidth) > 0 || !ico) ? idioma : ico;
    const cp = getComputedStyle(pastilla);
    ['borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderRadius', 'backgroundColor', 'backdropFilter',
      'webkitBackdropFilter', 'fontFamily', 'fontWeight', 'fontSize', 'letterSpacing'].forEach(k => { if (cp[k]) b.style[k] = cp[k]; });
    b.style.borderStyle = cp.borderTopStyle; b.style.borderWidth = cp.borderTopWidth; b.style.borderColor = cp.borderTopColor;
    b.style.color = ci.color;
    const pad = getComputedStyle(ico || idioma);
    b.style.padding = pad.paddingTop + ' 12px ' + pad.paddingBottom + ' 10px';
    // el icono, del color de acento de la app (el de la línea pequeña sobre el título) para que se vea
    const kicker = document.querySelector('.hero-texto .kicker');
    if (kicker) b.firstChild.style.color = getComputedStyle(kicker).color;
    m.style.cssText = b.style.cssText;
    m.style.padding = '0';
    m.firstChild.style.color = b.firstChild.style.color;
    const texto = document.querySelector('.hero-texto');
    function colocar() {
      const st = getComputedStyle(idioma);
      b.style.position = st.position === 'fixed' ? 'fixed' : 'absolute';
      b.style.height = idioma.offsetHeight + 'px';
      b.style.top = idioma.offsetTop + 'px';
      const ancho = document.documentElement.clientWidth;
      const izq = idioma.offsetLeft, der = izq + idioma.offsetWidth;
      const lado = Math.max(36, idioma.offsetHeight), hueco = lado + 8;   // el botón redondo de «Mi práctica»
      m.style.position = b.style.position; m.style.top = b.style.top; m.style.height = b.style.height; m.style.width = lado + 'px';
      // el idioma pegado a la izquierda → botón a su derecha; pegado a la derecha → a su izquierda
      if (izq + idioma.offsetWidth / 2 < ancho / 2) {
        b.style.left = (der + 8) + 'px'; b.style.right = 'auto';
        b.style.maxWidth = Math.max(90, ancho - der - 20 - hueco) + 'px';
        // «Entrar» (sesion.js) está en la otra punta: si no caben los dos, «Rutinas» se queda en su icono
        const caja = document.querySelector('.sesion'), nom = b.lastChild;
        nom.style.display = '';
        if (caja && caja.offsetWidth && der + 8 + b.offsetWidth + hueco + 8 > caja.getBoundingClientRect().left) nom.style.display = 'none';
        m.style.left = (der + 8 + b.offsetWidth + 8) + 'px'; m.style.right = 'auto';
      } else {
        b.style.right = (ancho - izq + 8) + 'px'; b.style.left = 'auto';
        b.style.maxWidth = Math.max(90, izq - 20 - hueco) + 'px';
        m.style.right = (ancho - izq + 8 + b.offsetWidth + 8) + 'px'; m.style.left = 'auto';
      }
      // si la pastilla pisa el principio de la cabecera (metrónomos en ordenador), baja un poco el texto
      if (texto && texto.firstElementChild) {
        texto.style.paddingTop = '';
        const r1 = b.getBoundingClientRect(), r2 = m.getBoundingClientRect();
        const br = { left: Math.min(r1.left, r2.left), right: Math.max(r1.right, r2.right), top: r1.top, bottom: r1.bottom };
        const kr = texto.firstElementChild.getBoundingClientRect();
        if (br.right > kr.left && br.left < kr.right && br.bottom + 8 > kr.top && br.top < kr.bottom) {
          texto.style.paddingTop = (parseFloat(getComputedStyle(texto).paddingTop) + br.bottom + 8 - kr.top) + 'px';
        }
      }
    }
    colocar();
    addEventListener('resize', colocar);
    addEventListener('cabecera:cambia', colocar);
    if (window.ResizeObserver) new ResizeObserver(colocar).observe(idioma);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(colocar);
    addEventListener('load', colocar, { once: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', botonArriba, { once: true });
  else botonArriba();

  // 6. Enlace corto (/app/?e=código, ver enlaces.js): las apps que no cargan enlaces.js (Afina) lo cargan aquí.
  //    Se espera a «load» para no adelantarse al enlaces.js propio de las demás apps.
  function enlaceCorto() {
    if (window.Enlaces || !DIR) return;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'enlaces.js';
    document.head.appendChild(s);
  }
  if (/[?&]e=/.test(location.search)) {
    if (document.readyState === 'complete') enlaceCorto();
    else addEventListener('load', enlaceCorto, { once: true });
  }

  // 7. Diario de práctica (diario.js): apunta en este aparato cuánto se practica. Si falta el archivo, nada falla.
  let diarioPedido = false;
  function diario() {
    if (!DIR || window.Diario || diarioPedido) return;
    diarioPedido = true;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'diario.js';
    s.onerror = () => { diarioPedido = false; };
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') diario();
  else addEventListener('load', diario, { once: true });

  // 8. Copia de seguridad (#copia, #copia=…): carga copia.js, que se abre solo. Si falta el archivo, nada falla.
  let copiaPedida = false;
  function copia() {
    if (!DIR || window.Copia || copiaPedida || !/^#copia(=|$)/.test(location.hash)) return;
    copiaPedida = true;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'copia.js';
    s.onerror = () => { copiaPedida = false; };
    document.head.appendChild(s);
  }
  addEventListener('hashchange', copia);
  if (document.readyState === 'complete') copia();
  else addEventListener('load', copia, { once: true });

  // 10. Cuaderno de alumnos (#cuaderno) y 11. Audición de alumnos (#audicion): cargan su archivo, que se abre solo.
  //     Si falta el archivo, nada falla.
  function alAncla(archivo, anclas) {
    let pedido = false;
    const mirar = () => {
      if (!DIR || pedido || !anclas.includes(location.hash)) return;
      pedido = true;
      const s = document.createElement('script');
      s.charset = 'utf-8';
      s.src = DIR + archivo;
      s.onerror = () => { pedido = false; };
      document.head.appendChild(s);
    };
    addEventListener('hashchange', mirar);
    if (document.readyState === 'complete') mirar();
    else addEventListener('load', mirar, { once: true });
  }
  alAncla('cuaderno.js', ['#cuaderno']);
  alAncla('audicion.js', ['#audicion', '#audicion-pantalla']);

  // 9. Atajos del icono de la app (?atajo=…, ver atajos.js)
  function atajo() {
    if (!DIR) return;
    const s = document.createElement('script');
    s.charset = 'utf-8';
    s.src = DIR + 'atajos.js';
    document.head.appendChild(s);
  }
  if (/[?&]atajo=/.test(location.search)) {
    if (document.readyState === 'complete') atajo();
    else addEventListener('load', atajo, { once: true });
  }

  // 4. Métricas de uso anónimas (metricas.js): se cargan cuando la app ya ha arrancado. Si falta el
  //    archivo o el SQL en Supabase, no pasa nada.
  function metricas() {
    if (!DIR || window.Metricas) return;
    const s = document.createElement('script');
    s.src = DIR + 'metricas.js';
    s.async = true;
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') metricas();
  else addEventListener('load', metricas, { once: true });
})();
