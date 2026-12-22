/*
 * volver-arriba.js — Botón redondo, fijo abajo en el lado final, para volver arriba del todo (nivel 1: no necesita nada).
 * Se ve siempre. La app que lo quiere solo carga este archivo; los colores se cambian con las variables
 * --volver-fondo, --volver-tinta y --volver-borde.
 */
(function () {
  'use strict';
  const TEXTO = {
    es: 'Volver arriba', en: 'Back to top', zh: '回到顶部', 'zh-TW': '回到頂端', hi: 'ऊपर लौटें', ar: 'العودة إلى الأعلى',
    fr: 'Revenir en haut', bn: 'উপরে ফিরে যান', pt: 'Voltar ao topo', ru: 'Наверх', ur: 'اوپر واپس جائیں', id: 'Kembali ke atas',
    de: 'Nach oben', ja: '一番上へ戻る', mr: 'वर परत जा', te: 'పైకి తిరిగి వెళ్ళు', tr: 'Başa dön', ta: 'மேலே செல்',
    vi: 'Lên đầu trang', ko: '맨 위로', tl: 'Bumalik sa itaas', fa: 'بازگشت به بالا', ha: 'Koma sama', sw: 'Rudi juu',
    jv: 'Bali menyang ndhuwur', it: 'Torna su', pa: 'ਉੱਪਰ ਵਾਪਸ ਜਾਓ', gu: 'ઉપર પાછા જાઓ', th: 'กลับขึ้นด้านบน',
    kn: 'ಮೇಲಕ್ಕೆ ಹಿಂತಿರುಗಿ', bho: 'ऊपर लौटीं', am: 'ወደ ላይ ተመለስ', yo: 'Padà sókè', ms: 'Kembali ke atas', ps: 'پورته ته ستنېدل',
    my: 'အပေါ်သို့ ပြန်သွားရန်', or: 'ଉପରକୁ ଫେରନ୍ତୁ', pl: 'Wróć na górę', ml: 'മുകളിലേക്ക് മടങ്ങുക', mai: 'ऊपर घुरू',
    uz: 'Yuqoriga qaytish', sd: 'مٿي واپس وڃو', uk: 'Нагору', su: 'Balik ka luhur', ig: 'Laghachi n’elu', ne: 'माथि फर्कनुहोस्',
    az: 'Yuxarı qayıt', zu: 'Buyela phezulu', ceb: 'Balik sa ibabaw', nl: 'Terug naar boven', ca: 'Torna a dalt',
    eu: 'Itzuli gora', gl: 'Volver arriba', sv: 'Till toppen', fi: 'Takaisin ylös', da: 'Til toppen', no: 'Til toppen',
    el: 'Επιστροφή στην κορυφή', cs: 'Zpět nahoru', hu: 'Vissza a tetejére', ro: 'Înapoi sus', he: 'חזרה למעלה'
  };
  function poner() {
    if (document.querySelector('.volver-arriba')) return;
    const lang = (window.I18N && I18N.lang) || document.documentElement.lang || 'es';
    const est = document.createElement('style');
    est.textContent =
      '.volver-arriba{position:fixed;z-index:45;inset-inline-end:max(12px,env(safe-area-inset-right,0px));' +
      'bottom:max(12px,env(safe-area-inset-bottom,0px));width:48px;height:48px;padding:0;display:flex;align-items:center;' +
      'justify-content:center;border-radius:50%;cursor:pointer;background:var(--volver-fondo,rgba(20,20,20,.9));' +
      'color:var(--volver-tinta,#fff);border:2px solid var(--volver-borde,rgba(255,255,255,.55));box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
      '.volver-arriba:focus-visible{outline:3px solid var(--volver-tinta,#fff);outline-offset:2px}' +
      /* hueco al final de la página: el botón no tapa lo último del pie */
      'body{padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))}' +
      '@media print{.volver-arriba{display:none}}';
    document.head.appendChild(est);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'volver-arriba';
    b.setAttribute('translate', 'no');
    b.title = TEXTO[lang] || TEXTO.en;
    b.setAttribute('aria-label', b.title);
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" ' +
      'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14M12 20V9M6.5 14 12 8.5 17.5 14"/></svg>';
    b.addEventListener('click', () => {
      const quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' });
    });
    document.body.appendChild(b);
  }
  if (document.body) poner(); else addEventListener('DOMContentLoaded', poner, { once: true });
})();
