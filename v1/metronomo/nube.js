/*
 * nube.js — Jaleos guardados en Supabase (proyecto compartido con Siguiente Capítulo).
 *
 * window.JaleosNube:
 *   disponible            hay cliente de Supabase
 *   listar()              -> [{id, instrumento, texto, ruta, duracion}]   (público)
 *   descargar(j)          -> {pcm, sr}                       (público)
 *   sesion()              -> usuario o null
 *   esAdmin()             -> true si es el autor de la web (puede borrar lo de todos)
 *   yo()                  -> {id, nombre, admin} o null
 *   esOficial(fila)       -> true si lo subió el autor de la web
 *   entrar(), salir()     login con Google
 *   subir({pcm, sr, texto, instrumento}), borrar(j)           (con sesión; borrar: lo tuyo, o todo si eres el autor)
 * Cada fila trae autor (id) y autor_nombre. Ver supabase/comunidad.sql.
 * window.SecuenciasNube: listar(), guardar(nombre, tramos), borrar(nombre) (supabase/secuencias.sql)
 * window.MarcajesNube: listar(), guardar(marcaje), borrar(clave) (supabase/marcajes.sql)
 * Lo que se puede hacer lo deciden las reglas de la base de datos (supabase/jaleos.sql).
 */
(function () {
  'use strict';
  const SB_URL = 'https://dfxnudfolvtlbkoypxav.supabase.co';
  // Clave pública (anon): segura en el navegador; las reglas de la base de datos deciden quién sube y borra.
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmeG51ZGZvbHZ0bGJrb3lweGF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NTk0NDAsImV4cCI6MjEwODUzNTQ0MH0.hdorCO3yrXRBRZ-B-P_caZwDVW1gW1-5QJ0a7C_rvig';
  const BUCKET = 'jaleos';
  // Las webs del metrónomo (flamenco, latino, autor, estilos…) comparten Supabase: cada fila lleva su web
  // (MusicaApp.web; columna web de supabase/webs.sql). Si el SQL de una web aún no se ha ejecutado, el
  // flamenco funciona como antes y las otras webs no usan la nube (todo queda en el navegador).
  const WEB = (window.MusicaApp || {}).web || 'flamenco';
  let sinColumnaWeb = false;
  const faltaWeb = e => !!e && (e.code === '42703' || e.code === 'PGRST204' || e.code === '42P10' || /\bweb\b|web_ok/.test(e.message || ''));
  async function consultar(conWeb, sinWeb) {
    if (!sinColumnaWeb) {
      const r = await conWeb();
      if (!faltaWeb(r.error)) return r;
      sinColumnaWeb = true;
    }
    if (WEB !== 'flamenco') return { data: null, error: new Error('La nube de esta web aún no está preparada (falta el SQL de esta web en supabase/). Se guarda en tu navegador.'), preparando: true };
    return sinWeb();
  }

  const sb = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SB_URL, SB_KEY, { auth: { storageKey: 'metronomo-flamenco-auth' } })   // misma sesión en las tres webs (mismo dominio)
    : null;

  // PCM mono -> WAV 16 bits
  function aWav(pcm, sr) {
    const b = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(b);
    const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    txt(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); txt(8, 'WAVE');
    txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    txt(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) {
      const x = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([b], { type: 'audio/wav' });
  }

  // Tope de cada audio en la web: 250 KB (bucket 'jaleos', supabase/audio-250kb.sql).
  // Se pasa a 22 050 Hz (como los sonidos de serie: sobra para palmas y voces) y, si aun así no cabe,
  // se corta con un final suave. 250 KB son unos 5,8 s.
  const MAX_BYTES = 256000, SR_WEB = 22050;
  function encoger(pcm, sr) {
    if (sr > SR_WEB) {
      const k = sr / SR_WEB, n = Math.floor(pcm.length / k), out = new Float32Array(n);
      for (let i = 0; i < n; i++) {               // media de las muestras que caen en cada hueco (filtro sencillo)
        const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k));
        let t = 0; for (let j = a; j < b && j < pcm.length; j++) t += pcm[j];
        out[i] = t / (b - a);
      }
      pcm = out; sr = SR_WEB;
    }
    const cabe = Math.floor((MAX_BYTES - 44) / 2);
    if (pcm.length > cabe) {
      pcm = pcm.slice(0, cabe);
      const f = Math.min(cabe, Math.floor(sr * 0.05));
      for (let i = 0; i < f; i++) pcm[cabe - 1 - i] *= i / f;
    }
    return { pcm, sr };
  }

  let ctxDecod = null;
  async function decodificar(buf) {
    ctxDecod = ctxDecod || new (window.AudioContext || window.webkitAudioContext)();
    const a = await ctxDecod.decodeAudioData(buf);
    return { pcm: a.getChannelData(0).slice(), sr: a.sampleRate };
  }

  let idsAdmin = null, listaAdmin = [];
  const registros = {};
  // Privacidad: lo que se sube es público, así que solo se guarda el nombre de pila (nunca el completo ni el correo).
  function nombrePila(u, siNo = 'Anónimo') {
    const m = (u && u.user_metadata) || {};
    const n = String(m.given_name || m.full_name || m.name || '').trim().split(/\s+/)[0];
    return n ? n.slice(0, 40) : siNo;
  }

  const API = {
    disponible: !!sb,
    async listar() {
      if (!sb) return [];
      const { data, error, preparando } = await consultar(
        () => sb.from('jaleos').select('*').eq('web', WEB).order('creado'),
        () => sb.from('jaleos').select('*').order('creado'));
      if (preparando) return [];
      if (error) throw error;
      await API.admins();
      // el instrumento va en la carpeta del archivo: 123.wav (jaleo), palmaClara/123.wav, <usuario>/palmaClara/123.wav
      return (data || []).map(j => {
        const c = j.ruta.split('/');
        return Object.assign({ instrumento: c.length === 1 ? 'jaleo' : c[c.length - 2] }, j);
      });
    },
    async descargar(j) {
      const url = sb.storage.from(BUCKET).getPublicUrl(j.ruta).data.publicUrl;
      const r = await fetch(url);
      if (!r.ok) throw new Error('No se pudo bajar ' + j.ruta);
      return decodificar(await r.arrayBuffer());
    },
    async sesion() {
      if (!sb) return null;
      const { data } = await sb.auth.getSession();
      return data.session ? data.session.user : null;
    },
    // ids del autor de la web (lo «oficial»); se piden una vez
    admins() {
      if (!sb) return Promise.resolve([]);
      return idsAdmin = idsAdmin || sb.rpc('metronomo_admin_ids').then(r => (r.data || []).map(x => typeof x === 'string' ? x : Object.values(x)[0]), () => []).then(ids => (listaAdmin = ids));
    },
    esOficial(f) { return !!f && (!f.autor || listaAdmin.includes(f.autor)); },
    // null si no hay sesión o si la web está llena (200 usuarios): entonces todo se guarda en el navegador
    async yo() {
      const u = await API.sesion().catch(() => null);
      if (!u) return null;
      const nombre = nombrePila(u);
      if ((await API.registro()) === 'lleno') return null;
      return { id: u.id, nombre, admin: await API.esAdmin() };
    },
    // Alta en el metrónomo y último acceso (supabase/limites.sql): 'ok' | 'lleno'. Una vez por usuario y carga.
    async registro() {
      const u = await API.sesion().catch(() => null);
      if (!u) return null;
      if (registros[u.id]) return registros[u.id];
      const nombre = nombrePila(u, null);
      return registros[u.id] = sb.rpc('metronomo_entrar', { p_nombre: nombre })
        .then(r => r.error ? 'ok' : r.data, () => 'ok');   // sin limites.sql todavía: como antes
    },
    // Cuánto lleva guardado quien ha entrado: {admin, usuarios, marcajes, secuencias, audios: {instrumento: n}}
    async cuentas() {
      let r = await sb.rpc('metronomo_mis_cuentas', { p_web: WEB });
      if (r.error && WEB === 'flamenco') r = await sb.rpc('metronomo_mis_cuentas');
      return r.error ? null : r.data;
    },
    LIMITES: { usuarios: 200, audios: 2, marcajes: 20, secuencias: 20 },
    async esAdmin() {
      if (!sb || !(await API.sesion())) return false;
      const { data, error } = await sb.rpc('es_admin_metronomo');
      return !error && data === true;
    },
    entrar(volverA) {
      return sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: volverA || location.origin + location.pathname + '?autor', queryParams: { prompt: 'select_account' } }
      });
    },
    salir() { return sb.auth.signOut(); },
    // Ojo: supabase-js espera a los avisos de onAuthStateChange mientras tiene el candado de la sesión.
    // Si el aviso llama otra vez a Supabase (getSession, rpc…) se queda bloqueado para siempre
    // (Entrar/Salir no hacían nada). Por eso se lanza fuera, en el siguiente turno, y sin devolver la promesa.
    alCambiarSesion(fn) { if (sb) sb.auth.onAuthStateChange(() => { setTimeout(() => { Promise.resolve(fn()).catch(() => {}); }, 0); }); },
    async subir({ pcm, sr, texto, instrumento }) {
      ({ pcm, sr } = encoger(pcm, sr));
      const yo = await API.yo();
      if (!yo) throw new Error('Entra con Google para subir a la web');
      const ruta = `${yo.id}/${instrumento || 'jaleo'}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`;
      const up = await sb.storage.from(BUCKET).upload(ruta, aWav(pcm, sr), { contentType: 'audio/wav' });
      if (up.error) throw up.error;
      const fila = { texto, ruta, duracion: +(pcm.length / sr).toFixed(2), autor: yo.id, autor_nombre: yo.nombre };
      const { error } = await consultar(() => sb.from('jaleos').insert(Object.assign({ web: WEB }, fila)), () => sb.from('jaleos').insert(fila));
      if (error) { await sb.storage.from(BUCKET).remove([ruta]); throw error; }
    },
    async borrar(j) {
      const { data, error } = await sb.from('jaleos').delete().eq('id', j.id).select('id');
      if (error) throw error;
      if (!data || !data.length) throw new Error('Solo puedes borrar lo que has subido tú');
      const rm = await sb.storage.from(BUCKET).remove([j.ruta]);
      if (rm.error || !(rm.data && rm.data.length)) console.warn('El archivo de audio no se borró del almacén (¿falta supabase/jaleos-borrar-archivos.sql?)', j.ruta, rm.error);
    },
    // Solo autor: borra del almacén los .wav que ya no están en la tabla (restos de borrados antiguos)
    async limpiarHuerfanos() {
      const { data: filas, error } = await sb.from('jaleos').select('ruta');   // todas las webs: el almacén es común
      if (error) throw error;
      const usadas = new Set(filas.map(f => f.ruta)), sobran = [];
      const raiz = await sb.storage.from(BUCKET).list('', { limit: 1000 });
      if (raiz.error) throw raiz.error;
      for (const x of raiz.data) {
        if (x.id) { if (!usadas.has(x.name)) sobran.push(x.name); continue; }   // archivo suelto (jaleo)
        const sub = await sb.storage.from(BUCKET).list(x.name, { limit: 1000 });  // carpeta de instrumento
        if (sub.error) throw sub.error;
        sub.data.forEach(y => { const r = x.name + '/' + y.name; if (y.id && !usadas.has(r)) sobran.push(r); });
      }
      if (sobran.length) { const rm = await sb.storage.from(BUCKET).remove(sobran); if (rm.error) throw rm.error; }
      return sobran;
    },
    // «Borrar mis datos»: quita de las webs del metrónomo todo lo que subió quien ha entrado (sonidos, marcajes,
    // secuencias y su alta) y cierra la sesión. Ver supabase/privacidad.sql (metronomo-flamenco).
    async borrarMisDatos() {
      const u = await API.sesion();
      if (!u) throw new Error('No has entrado');
      if (await API.esAdmin()) throw new Error('La cuenta del autor no se borra desde aquí');
      const { data: mias, error } = await sb.from('jaleos').select('ruta').eq('autor', u.id);   // todas las webs
      if (error) throw error;
      const rutas = (mias || []).map(f => f.ruta).filter(Boolean);
      if (rutas.length) {
        const rm = await sb.storage.from(BUCKET).remove(rutas);
        if (rm.error) console.warn('Algunos audios no se borraron del almacén', rm.error);
      }
      const r = await sb.rpc('metronomo_borrar_mis_datos');
      if (r.error) throw new Error(/function|does not exist|PGRST202/i.test(r.error.message || r.error.code || '')
        ? 'El borrado aún no está preparado en la web. Escribe al contacto de la página de privacidad.' : (r.error.message || r.error));
      delete registros[u.id];
      await sb.auth.signOut();
      return r.data;
    },
    _aWav: aWav, _encoger: encoger, MAX_BYTES, WEB
  };
  window.JaleosNube = API;

  // Secuencias por minutos (supabase/secuencias.sql): todos leen, solo el administrador guarda o borra.
  window.SecuenciasNube = {
    disponible: !!sb,
    esAdmin: API.esAdmin,
    async listar() {
      if (!sb) return [];
      const { data, error, preparando } = await consultar(
        () => sb.from('metronomo_secuencias').select('*').eq('web', WEB).order('nombre'),
        () => sb.from('metronomo_secuencias').select('*').order('nombre'));
      if (preparando) return [];
      if (error) throw error;
      await API.admins();
      return data || [];
    },
    async guardar(nombre, tramos) {
      const yo = await API.yo();
      if (!yo) throw new Error('Entra con Google para guardar en la web');
      const fila = { nombre, tramos, autor: yo.id, autor_nombre: yo.nombre, actualizado: new Date().toISOString() };
      const { error } = await consultar(
        () => sb.from('metronomo_secuencias').upsert(Object.assign({ web: WEB }, fila), { onConflict: 'autor,web,nombre' }),
        () => sb.from('metronomo_secuencias').upsert(fila, { onConflict: 'autor,nombre' }));
      if (error) throw error;
    },
    // s: fila de listar() (o el nombre, para las tuyas)
    async borrar(s) {
      let q = sb.from('metronomo_secuencias').delete();
      if (s && s.id) q = q.eq('id', s.id);
      else { const yo = await API.yo(); q = q.eq('nombre', s).eq('autor', yo && yo.id); if (!sinColumnaWeb) q = q.eq('web', WEB); }
      const { data, error } = await q.select('id');
      if (error) throw error;
      if (!data || !data.length) throw new Error('Solo puedes borrar lo que has guardado tú');
    },
    yo: API.yo, esOficial: f => API.esOficial(f),
    alCambiarSesion: API.alCambiarSesion,
  };
  // Marcajes propios (supabase/marcajes.sql): todos leen, solo el administrador guarda o borra.
  window.MarcajesNube = {
    disponible: !!sb,
    esAdmin: API.esAdmin,
    async listar() {
      if (!sb) return [];
      const { data, error, preparando } = await consultar(
        () => sb.from('metronomo_marcajes').select('clave,datos,autor,autor_nombre').eq('web', WEB).order('nombre'),
        () => sb.from('metronomo_marcajes').select('clave,datos,autor,autor_nombre').order('nombre'));
      if (preparando) return [];
      if (error) throw error;
      await API.admins();
      return (data || []).map(r => Object.assign({}, r.datos, { id: r.clave, autor: r.autor || null, autorNombre: r.autor_nombre || '', oficial: API.esOficial(r) }));
    },
    async guardar(m) {
      const yo = await API.yo();
      if (!yo) throw new Error('Entra con Google para guardar en la web');
      const datos = Object.assign({}, m); delete datos.autor; delete datos.autorNombre; delete datos.oficial; delete datos.origen;
      const fila = { clave: m.id, palo: m.palo, nombre: m.nombre, datos, autor: yo.id, autor_nombre: yo.nombre, actualizado: new Date().toISOString() };
      const { error } = await consultar(
        () => sb.from('metronomo_marcajes').upsert(Object.assign({ web: WEB }, fila), { onConflict: 'clave' }),
        () => sb.from('metronomo_marcajes').upsert(fila, { onConflict: 'clave' }));
      if (error) throw error;
    },
    async borrar(clave) {
      const { data, error } = await sb.from('metronomo_marcajes').delete().eq('clave', clave).select('clave');
      if (error) throw error;
      if (!data || !data.length) throw new Error('Solo puedes borrar lo que has guardado tú');
    },
    yo: API.yo,
    alCambiarSesion: API.alCambiarSesion,
  };
})();
