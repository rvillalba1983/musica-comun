/*
 * micro.js — Que el micrófono se pueda abrir aunque la app haya sonado antes (nivel 1: todas las apps).
 *
 * iPhone y iPad (Safari 17+): para sonar con el interruptor de silencio puesto, movil.js pide la sesión de
 * audio 'playback'. Con ella Safari no deja abrir el micrófono («AudioSession category is not compatible
 * with audio capture», 23-dic), y si se pone con el micro abierto, lo corta. Aquí se lleva la cuenta:
 * - al pedir el micro (getUserMedia con audio, lo pida quien lo pida) la sesión pasa a 'play-and-record';
 * - mientras el micro se está pidiendo o está abierto, 'playback' queda apuntada y no se aplica;
 * - al apagar la última pista vuelve la que había.
 * Si aun así no se abre, el error sale con un texto claro en el idioma de la app en vez del del navegador.
 * En navegadores sin navigator.audioSession solo cambia el texto del error.
 *
 * Lo carga sello.js. window.SesionAudio:
 *   reproducir()   sesión de reproducción (o en cuanto se apague el micro)
 */
(function () {
  'use strict';
  if (window.SesionAudio) return;
  const TEXTO = 'No se ha podido encender el micrófono. Cierra otras apps que lo estén usando y prueba otra vez.';
  const TEXTOS = {
    am: "ማይክሮፎኑን ማብራት አልተቻለም። እየተጠቀሙበት ያሉ ሌሎች መተግበሪያዎችን ዘግተው እንደገና ይሞክሩ።",
    ar: "تعذّر تشغيل الميكروفون. أغلق التطبيقات الأخرى التي تستخدمه وحاول مرة أخرى.",
    az: "Mikrofonu açmaq olmadı. Ondan istifadə edən digər tətbiqləri bağlayın və yenidən cəhd edin.",
    bho: "माइक चालू ना हो सकल। एकरा के इस्तेमाल करत दोसर ऐप बंद करीं आ फेर कोसिस करीं।",
    bn: "মাইক্রোফোন চালু করা যায়নি। এটি ব্যবহার করছে এমন অন্য অ্যাপ বন্ধ করে আবার চেষ্টা করুন।",
    ca: "No s’ha pogut engegar el micròfon. Tanca altres apps que l’estiguin fent servir i torna-ho a provar.",
    ceb: "Dili maablihan ang mikropono. Sirad-i ang ubang app nga naggamit niini ug sulayi pag-usab.",
    cs: "Mikrofon se nepodařilo zapnout. Zavřete ostatní aplikace, které ho používají, a zkuste to znovu.",
    da: "Mikrofonen kunne ikke tændes. Luk andre apps, der bruger den, og prøv igen.",
    de: "Das Mikrofon ließ sich nicht einschalten. Schließen Sie andere Apps, die es benutzen, und versuchen Sie es erneut.",
    el: "Δεν ήταν δυνατό να ανοίξει το μικρόφωνο. Κλείστε άλλες εφαρμογές που το χρησιμοποιούν και δοκιμάστε ξανά.",
    en: "The microphone could not be turned on. Close other apps that are using it and try again.",
    eu: "Ezin izan da mikrofonoa piztu. Itxi erabiltzen ari diren beste aplikazioak eta saiatu berriro.",
    fa: "میکروفون روشن نشد. برنامه‌های دیگری را که از آن استفاده می‌کنند ببندید و دوباره امتحان کنید.",
    fi: "Mikrofonia ei voitu käynnistää. Sulje muut sitä käyttävät sovellukset ja yritä uudelleen.",
    fr: "Impossible d’activer le micro. Fermez les autres applis qui l’utilisent et réessayez.",
    gl: "Non se puido acender o micrófono. Pecha outras apps que o estean usando e proba outra vez.",
    gu: "માઇક્રોફોન ચાલુ થઈ શક્યો નહીં. તેનો ઉપયોગ કરતી બીજી ઍપ્સ બંધ કરીને ફરી પ્રયાસ કરો.",
    ha: "Ba a iya kunna makirufo ba. Rufe sauran manhajojin da ke amfani da shi ka sake gwadawa.",
    he: "לא ניתן היה להפעיל את המיקרופון. יש לסגור אפליקציות אחרות שמשתמשות בו ולנסות שוב.",
    hi: "माइक्रोफ़ोन चालू नहीं हो सका। इसे इस्तेमाल कर रहे दूसरे ऐप बंद करें और फिर कोशिश करें।",
    hu: "Nem sikerült bekapcsolni a mikrofont. Zárd be az azt használó többi alkalmazást, és próbáld újra.",
    id: "Mikrofon tidak bisa dinyalakan. Tutup aplikasi lain yang memakainya lalu coba lagi.",
    ig: "Enweghị ike ịgbanye igwe okwu. Mechie ngwa ndị ọzọ na-eji ya ma nwaa ọzọ.",
    it: "Non è stato possibile accendere il microfono. Chiudi le altre app che lo stanno usando e riprova.",
    ja: "マイクを起動できませんでした。マイクを使っている他のアプリを閉じて、もう一度お試しください。",
    jv: "Mikropon ora bisa diuripake. Tutupen aplikasi liya sing nganggo banjur coba maneh.",
    kn: "ಮೈಕ್ರೋಫೋನ್ ಆನ್ ಆಗಲಿಲ್ಲ. ಅದನ್ನು ಬಳಸುತ್ತಿರುವ ಇತರ ಆ್ಯಪ್‌ಗಳನ್ನು ಮುಚ್ಚಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    ko: "마이크를 켤 수 없습니다. 마이크를 사용 중인 다른 앱을 닫고 다시 시도해 주세요.",
    mai: "माइक चालू नहि भऽ सकल। एकरा उपयोग कऽ रहल आन ऐप बन्न करू आ फेर प्रयास करू।",
    ml: "മൈക്രോഫോൺ ഓണാക്കാനായില്ല. അത് ഉപയോഗിക്കുന്ന മറ്റ് ആപ്പുകൾ അടച്ച് വീണ്ടും ശ്രമിക്കുക.",
    mr: "मायक्रोफोन चालू करता आला नाही. तो वापरणारी इतर ॲप्स बंद करा आणि पुन्हा प्रयत्न करा.",
    ms: "Mikrofon tidak dapat dihidupkan. Tutup aplikasi lain yang menggunakannya dan cuba lagi.",
    my: "မိုက်ခရိုဖုန်းကို ဖွင့်၍မရပါ။ ၎င်းကို သုံးနေသော အခြားအက်ပ်များကို ပိတ်ပြီး ထပ်စမ်းကြည့်ပါ။",
    ne: "माइक्रोफोन खोल्न सकिएन। यसलाई प्रयोग गरिरहेका अरू एप बन्द गरेर फेरि प्रयास गर्नुहोस्।",
    nl: "De microfoon kon niet worden ingeschakeld. Sluit andere apps die hem gebruiken en probeer het opnieuw.",
    no: "Mikrofonen kunne ikke slås på. Lukk andre apper som bruker den, og prøv igjen.",
    or: "ମାଇକ୍ରୋଫୋନ୍ ଚାଲୁ ହୋଇପାରିଲା ନାହିଁ। ଏହାକୁ ବ୍ୟବହାର କରୁଥିବା ଅନ୍ୟ ଆପ ବନ୍ଦ କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    pa: "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਚਾਲੂ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਇਸਨੂੰ ਵਰਤ ਰਹੀਆਂ ਹੋਰ ਐਪਾਂ ਬੰਦ ਕਰੋ ਅਤੇ ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    pl: "Nie udało się włączyć mikrofonu. Zamknij inne aplikacje, które go używają, i spróbuj ponownie.",
    ps: "مایکروفون چالان نه شو. نور اپونه چې کاروي یې وتړئ او بیا هڅه وکړئ.",
    pt: "Não foi possível ligar o microfone. Feche outros apps que o estejam usando e tente de novo.",
    ro: "Microfonul nu a putut fi pornit. Închide celelalte aplicații care îl folosesc și încearcă din nou.",
    ru: "Не удалось включить микрофон. Закройте другие приложения, которые его используют, и попробуйте снова.",
    sd: "مائڪروفون آن نه ٿي سگهيو. ان کي استعمال ڪندڙ ٻيون ايپون بند ڪريو ۽ وري ڪوشش ڪريو.",
    su: "Mikropon teu bisa dihurungkeun. Tutup aplikasi séjén nu maké éta tuluy cobaan deui.",
    sv: "Mikrofonen kunde inte slås på. Stäng andra appar som använder den och försök igen.",
    sw: "Maikrofoni haikuweza kuwashwa. Funga programu nyingine zinazoitumia kisha ujaribu tena.",
    ta: "மைக்ரோஃபோனை இயக்க முடியவில்லை. அதைப் பயன்படுத்தும் மற்ற செயலிகளை மூடிவிட்டு மீண்டும் முயலவும்.",
    te: "మైక్రోఫోన్ ఆన్ కాలేదు. దాన్ని వాడుతున్న ఇతర యాప్‌లను మూసి మళ్లీ ప్రయత్నించండి.",
    th: "เปิดไมโครโฟนไม่ได้ ปิดแอปอื่นที่กำลังใช้ไมโครโฟนแล้วลองอีกครั้ง",
    tl: "Hindi mabuksan ang mikropono. Isara ang ibang app na gumagamit nito at subukang muli.",
    tr: "Mikrofon açılamadı. Onu kullanan diğer uygulamaları kapatıp yeniden deneyin.",
    uk: "Не вдалося ввімкнути мікрофон. Закрийте інші застосунки, які його використовують, і спробуйте ще раз.",
    ur: "مائیکروفون آن نہیں ہو سکا۔ اسے استعمال کرنے والی دوسری ایپس بند کریں اور دوبارہ کوشش کریں۔",
    uz: "Mikrofonni yoqib bo‘lmadi. Undan foydalanayotgan boshqa ilovalarni yoping va qayta urinib ko‘ring.",
    vi: "Không bật được micrô. Hãy đóng các ứng dụng khác đang dùng nó rồi thử lại.",
    yo: "A kò lè tan gbohùngbohùn. Pa àwọn áàpù míràn tó ń lò ó, kí o sì tún gbìyànjú.",
    'zh-TW': "無法開啟麥克風。請關閉正在使用它的其他應用程式，然後再試一次。",
    zh: "无法打开麦克风。请关闭正在使用它的其他应用，然后重试。",
    zu: "Imakrofoni ayikwazanga ukuvulwa. Vala ezinye izinhlelo zokusebenza eziyisebenzisayo bese uzama futhi."
  };

  const sesion = navigator.audioSession;
  let quiere = 'auto', pidiendo = 0;
  const vivas = new Set();     // pistas de micro abiertas
  function poner(t) { try { if (sesion && sesion.type !== t) sesion.type = t; } catch (e) {} }
  function ajustar() { poner(pidiendo || vivas.size ? 'play-and-record' : quiere); }
  function vigilar(pista) {
    vivas.add(pista);
    const fin = () => { if (vivas.delete(pista)) ajustar(); };
    pista.addEventListener('ended', fin);
    // stop() no avisa con 'ended'
    const parar = pista.stop;
    pista.stop = function () { parar.call(pista); fin(); };
  }

  window.SesionAudio = { reproducir() { quiere = 'playback'; ajustar(); } };

  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia) return;
  const original = md.getUserMedia.bind(md);
  md.getUserMedia = async function (pide) {
    if (!pide || !pide.audio) return original(pide);
    pidiendo++;
    ajustar();
    try {
      const flujo = await original(pide);
      if (sesion) flujo.getAudioTracks().forEach(vigilar);
      return flujo;
    } catch (e) {
      // sin permiso o sin micro: quien lo pide ya tiene su texto. Lo demás llega en inglés y no se entiende
      if (e && /^(InvalidStateError|NotReadableError|AbortError|UnknownError|OperationError)$/.test(e.name)) {
        console.warn('micro:', e);
        const claro = new Error(TEXTOS[(window.I18N && window.I18N.lang) || 'es'] || TEXTO);
        claro.name = e.name;
        throw claro;
      }
      throw e;
    } finally { pidiendo--; ajustar(); }
  };
})();
