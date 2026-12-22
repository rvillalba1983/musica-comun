/*
 * complejos.js — Marcajes complejos (nivel 2: los cuatro metrónomos). Va antes de js/marcajes.js, que pone los golpes de cada palo o estilo.
 *
 *   MusicaComplejos.poner(FlamencoMarcajes, { rumba: [['cruzado', { palmaClara: '..xx ..xx ..xx ..xx', … }], …], … })
 *
 * Añade a cada palo un marcaje de nivel 3 por cada par [clase, pistas]. La clase (tabla CLASES) da nombre, uso y descripción,
 * iguales en todas las webs: así se traducen una sola vez (complejos-i18n/). El compás, los acentos y la forma de contar
 * salen del marcaje de estudio del palo; la subdivisión, de lo que mide el patrón (se puede escribir el doble de fino).
 * Notación de siempre: X = 1 (acento)   x = 0.7   o = 0.4 (suave)   . = silencio   espacios: se ignoran.
 */
(function () {
  'use strict';
  const DIR = (document.currentScript && document.currentScript.src) || (location.origin + '/musica-comun/v1/metronomo/complejos.js');
  if (window.I18N && I18N.lang !== 'es' && document.readyState === 'loading') {
    document.write('<script charset="utf-8" src="' + new URL('complejos-i18n/' + I18N.lang + '.js', DIR).href + '"><\/script>');
  }
  const VALORES = { X: 1, x: 0.7, o: 0.4, '.': 0 };
  const CLASES = {
    cruzado:   ['Ritmos cruzados', 'estudio', 'Cada sonido toca en los huecos que deja el otro.'],
    relleno:   ['Relleno con golpes suaves', 'baile', 'Muchos golpes suaves alrededor de los acentos, que deben seguir destacando.'],
    remate:    ['Remate y silencio', 'baile', 'Sube con fuerza, corta en seco y deja un hueco antes de volver a empezar.'],
    tresvoces: ['A tres voces', 'cante', 'Tres sonidos, cada uno con su propio ritmo, que juntos forman el compás.'],
    cambiados: ['Acentos cambiados', 'estudio', 'Los acentos se salen de su sitio habitual y vuelven al empezar el compás.'],
    tresdos:   ['Tres contra dos', 'estudio', 'Un sonido va en grupos de tres y otro en grupos de dos, a la vez.'],
    dobles:    ['Golpes dobles', 'cante', 'Cada golpe principal lleva otro suave pegado detrás, como un eco.'],
    redoble:   ['Con redoble final', 'baile', 'El compás va normal y acaba con un redoble que empuja hacia el siguiente.'],
    primero:   ['El primer tiempo en silencio', 'estudio', 'El primer tiempo del compás no suena: lo tienes que sentir tú.'],
    contra:    ['Casi todo a contratiempo', 'estudio', 'Casi todos los golpes caen entre los tiempos. Marca el pulso con el pie.'],
    completo:  ['Conjunto completo', 'baile', 'Muchos sonidos a la vez, cada uno con su parte.'],
  };

  function poner(marcajes, porPalo) {
    Object.keys(porPalo).forEach(palo => {
      const lista = marcajes[palo];
      const ref = lista.find(m => m.uso === 'estudio') || lista[0], n = ref.pulsosPorCompas;
      const conJaleos = lista.find(m => m.jaleos);
      porPalo[palo].forEach(([clase, patrones]) => {
        const [nombre, uso, descripcion] = CLASES[clase], pistas = {};
        let largo = 0;
        Object.keys(patrones).forEach(inst => {
          const p = patrones[inst].replace(/\s/g, '');
          if (/[^Xxo.]/.test(p) || p.length % n || (largo && p.length !== largo)) throw new Error(`complejos: ${palo}/${clase}/${inst} no cuadra (${p.length})`);
          largo = p.length;
          pistas[inst] = [...p].map(c => VALORES[c]);
        });
        const m = { id: palo + '-complejo-' + clase, nombre, nivel: 3, uso, descripcion,
          pulsosPorCompas: n, subdivision: largo / n, acentos: ref.acentos.slice(), pistas };
        if (ref.etiquetas) m.etiquetas = ref.etiquetas.slice();
        // Jaleos o coros, en el mismo sitio y con la misma frecuencia que en los demás marcajes del palo; nunca en los de estudio
        if (conJaleos && uso !== 'estudio') {
          m.jaleos = { pasos: conJaleos.jaleos.pasos.map(i => Math.round(i * m.subdivision / conJaleos.subdivision)), probabilidad: conJaleos.jaleos.probabilidad };
        }
        lista.push(m);
      });
    });
  }

  window.MusicaComplejos = { poner, CLASES };
})();
