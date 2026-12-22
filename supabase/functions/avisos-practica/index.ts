/*
 * avisos-practica — Función de Supabase (Edge Function) que manda los avisos para practicar.
 * La llama pg_cron cuando toca (supabase/avisos.sql). Sin librerías ni secretos que poner a mano:
 * - la clave de firma (VAPID, P-256) la crea ella la primera vez y la guarda en la tabla avisos_clave;
 * - SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase.
 * Los envíos van vacíos: el texto lo pone el service worker de la app (sw-base.js), en el idioma del aparato.
 */
const BD = Deno.env.get('SUPABASE_URL') + '/rest/v1/';
const CLAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CONTACTO = 'https://rvillalba1983.github.io/musica-comun/';
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
const TANDA = 200, A_LA_VEZ = 20;

type Clave = { publica: string; privada: JsonWebKey; fichas: Record<string, { t: string; hasta: number }> };

async function bd(ruta: string, metodo = 'GET', cuerpo?: unknown, prefer = '') {
  const r = await fetch(BD + ruta, {
    method: metodo,
    headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE, 'Content-Type': 'application/json', Prefer: prefer },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(ruta + ': ' + r.status + ' ' + texto);
  return texto ? JSON.parse(texto) : null;
}

const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64t = (t: string) => b64(new TextEncoder().encode(t));

async function clave(): Promise<Clave> {
  const leer = async () => (await bd('avisos_clave?id=eq.1&select=publica,privada,fichas'))[0];
  const hay = await leer();
  if (hay) return hay;
  const par = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair;
  // si dos llamadas coinciden, vale la primera
  await bd('avisos_clave?on_conflict=id', 'POST', {
    id: 1,
    publica: b64(await crypto.subtle.exportKey('raw', par.publicKey)),
    privada: await crypto.subtle.exportKey('jwk', par.privateKey),
  }, 'resolution=ignore-duplicates');
  return await leer();
}

// Una ficha firmada por servicio (Google, Apple…), válida 12 horas. Apple pide no hacer más de una por hora.
async function firmar(k: Clave, origenes: string[]) {
  const ahora = Math.floor(Date.now() / 1000);
  const faltan = origenes.filter((o) => !(k.fichas[o] && k.fichas[o].hasta > ahora + 600));
  if (!faltan.length) return;
  const llave = await crypto.subtle.importKey('jwk', k.privada, EC, false, ['sign']);
  for (const aud of faltan) {
    const hasta = ahora + 12 * 3600;
    const cuerpo = b64t('{"typ":"JWT","alg":"ES256"}') + '.' + b64t(JSON.stringify({ aud, exp: hasta, sub: CONTACTO }));
    const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llave, new TextEncoder().encode(cuerpo));
    k.fichas[aud] = { t: cuerpo + '.' + b64(firma), hasta };
  }
  for (const o in k.fichas) if (k.fichas[o].hasta < ahora) delete k.fichas[o];
  await bd('avisos_clave?id=eq.1', 'PATCH', { fichas: k.fichas });
}

async function mandar(k: Clave, punto: string): Promise<string> {
  try {
    const r = await fetch(punto, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        TTL: '3600',              // si el aparato está apagado más de una hora, ya no hace falta
        Urgency: 'normal',
        Topic: 'practica',        // si se juntan dos, solo queda el último
        Authorization: `vapid t=${k.fichas[new URL(punto).origin].t}, k=${k.publica}`,
      },
    });
    const motivo = await r.text();
    if (r.ok) return 'enviados';
    if (r.status === 404 || r.status === 410) {   // avisos quitados desde el navegador o app desinstalada
      await bd('rpc/avisos_quitar', 'POST', { p_punto: punto });
      return 'quitados';
    }
    console.error(new URL(punto).host, r.status, motivo.slice(0, 200));
  } catch (e) { console.error(new URL(punto).host, String(e)); }
  return 'fallos';
}

Deno.serve(async () => {
  const cuenta: Record<string, number> = { enviados: 0, quitados: 0, fallos: 0 };
  try {
    const k = await clave();
    for (let vuelta = 0; vuelta < 10; vuelta++) {
      const puntos: string[] = await bd('rpc/avisos_tomar', 'POST', { p_max: TANDA });
      if (!puntos.length) break;
      await firmar(k, [...new Set(puntos.map((p) => new URL(p).origin))]);
      for (let i = 0; i < puntos.length; i += A_LA_VEZ) {
        for (const q of await Promise.all(puntos.slice(i, i + A_LA_VEZ).map((p) => mandar(k, p)))) cuenta[q]++;
      }
    }
  } catch (e) {
    console.error(String(e));
    return new Response('error', { status: 500 });
  }
  if (cuenta.enviados + cuenta.quitados + cuenta.fallos) console.log(JSON.stringify(cuenta));
  return new Response('ok');
});
