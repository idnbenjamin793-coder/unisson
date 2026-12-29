// Multichat — verrouiller l'appli sur cet appareil : un code (4 à 8 chiffres) et, si l'appareil le permet, son empreinte
// ou son visage (WebAuthn, vérifié ici même : pas de serveur). C'est un verrou de l'écran : ce qui est rangé sur
// l'appareil n'est pas chiffré par lui (quelqu'un qui ouvre les outils du navigateur peut le lire).
//
// Le code n'est jamais gardé : seulement son empreinte PBKDF2 (sel tiré au hasard, 150 000 tours). Après 5 essais faux,
// il faut attendre (30 s, puis le double à chaque erreur, une heure au plus).

const te = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const b64url = u => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64url = s => unb64(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));

export const PIN_OK = /^\d{4,8}$/;
export const LOCK_AFTER = [0, 60, 300]; // verrouiller en revenant après : tout de suite, 1 minute, 5 minutes
const ITER = 150000;

async function derive(pin, salt, it) {
  const k = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, 256));
}
// un nouveau code → ce qui est gardé : { salt, hash, it }
export async function pinRecord(pin) {
  if (!PIN_OK.test(pin)) throw new Error('pin');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await derive(pin, salt, ITER), it: ITER };
}
export async function pinCheck(rec, pin) {
  if (!rec?.salt || !rec?.hash || !PIN_OK.test(String(pin))) return false;
  const h = await derive(pin, unb64(rec.salt), rec.it || ITER);
  // comparaison sans raccourci (le temps ne dit pas combien de caractères étaient justes)
  let d = h.length ^ rec.hash.length;
  for (let i = 0; i < Math.min(h.length, rec.hash.length); i++) d |= h.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return d === 0;
}
// combien de temps attendre (ms) après n essais faux de suite
export const waitFor = n => n < 5 ? 0 : Math.min(3600e3, 30e3 * 2 ** (n - 5));

/* ----- L'empreinte ou le visage (WebAuthn) : la clé publique est gardée, la signature est vérifiée ici ----- */
// signature ECDSA au format DER → r||s (64 octets), ce que WebCrypto attend
export function derToRaw(der) {
  const d = new Uint8Array(der);
  if (d[0] !== 0x30) return null;
  let p = 2;
  if (d[1] & 0x80) p = 2 + (d[1] & 0x7f);
  const part = () => {
    if (d[p++] !== 0x02) return null;
    const n = d[p++]; let v = d.slice(p, p + n); p += n;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) return null;
    const o = new Uint8Array(32); o.set(v, 32 - v.length); return o;
  };
  const r = part(), s = r && part();
  if (!r || !s) return null;
  const out = new Uint8Array(64); out.set(r); out.set(s, 32); return out;
}
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// vérifie une réponse de navigator.credentials.get : la bonne clé, le bon défi, ce site, et une vraie vérification
// de la personne (empreinte, visage ou code de l'appareil : drapeau UV)
export async function verifyAssertion({ spki, challenge, origin, rpId, authData, clientData, sig, lastCount = 0 }) {
  try {
    const cd = JSON.parse(new TextDecoder().decode(clientData));
    if (cd.type !== 'webauthn.get' || cd.origin !== origin || cd.challenge !== b64url(challenge)) return null;
    const ad = new Uint8Array(authData);
    if (ad.length < 37) return null;
    const rpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(rpId)));
    if (!eq(ad.slice(0, 32), rpHash)) return null;
    if ((ad[32] & 0x05) !== 0x05) return null; // présence (UP) et vérification (UV) de la personne
    const count = new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0);
    if (count && lastCount && count <= lastCount) return null; // une clé recopiée
    const raw = derToRaw(sig); if (!raw) return null;
    const key = await crypto.subtle.importKey('spki', unb64(spki), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const msg = new Uint8Array(ad.length + 32);
    msg.set(ad); msg.set(new Uint8Array(await crypto.subtle.digest('SHA-256', clientData)), ad.length);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, raw, msg) ? { count } : null;
  } catch { return null; }
}
export const canBio = async () => {
  try { return !!globalThis.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
};
// enregistrer l'empreinte (ou le visage) de cet appareil : rend { id, spki } à garder
export async function bioCreate(user, name) {
  const c = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Multichat', id: location.hostname }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: user, displayName: name },
    challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none',
  } });
  const r = c?.response;
  if (!r?.getPublicKey || r.getPublicKeyAlgorithm?.() !== -7) throw new Error('alg');
  return { id: b64url(c.rawId), spki: b64(r.getPublicKey()) };
}
export async function bioCheck(cred) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const a = await navigator.credentials.get({ publicKey: { challenge, rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: unb64url(cred.id) }], userVerification: 'required', timeout: 60000 } });
  const r = a?.response; if (!r) return null;
  return verifyAssertion({ spki: cred.spki, challenge, origin: location.origin, rpId: location.hostname, authData: r.authenticatorData, clientData: r.clientDataJSON, sig: r.signature, lastCount: cred.count || 0 });
}
