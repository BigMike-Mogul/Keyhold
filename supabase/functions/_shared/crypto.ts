// AES-GCM encryption for stored OAuth tokens, and HMAC-signed values for OAuth state.
const KEY_B64 = Deno.env.get('TOKEN_ENCRYPTION_KEY') ?? ''; // 32 random bytes, base64 (openssl rand -base64 32)

function b64ToBytes(b64: string) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
function bytesToB64(bytes: Uint8Array) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64url(bytes: Uint8Array) {
  return bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function aesKey() {
  if (!KEY_B64) throw new Error('TOKEN_ENCRYPTION_KEY is not set');
  return await crypto.subtle.importKey('raw', b64ToBytes(KEY_B64), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encrypt(plain: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), new TextEncoder().encode(plain)));
  return `${bytesToB64(iv)}.${bytesToB64(data)}`;
}

export async function decrypt(stored: string) {
  const [iv, data] = stored.split('.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await aesKey(), b64ToBytes(data));
  return new TextDecoder().decode(plain);
}

async function hmacKey() {
  if (!KEY_B64) throw new Error('TOKEN_ENCRYPTION_KEY is not set');
  return await crypto.subtle.importKey('raw', b64ToBytes(KEY_B64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** Signed, expiring token like "payload.signature". */
export async function sign(payload: Record<string, unknown>, ttlSeconds = 600) {
  const body = b64url(new TextEncoder().encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), new TextEncoder().encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verify<T extends Record<string, unknown>>(token: string): Promise<T | null> {
  const [body, sig] = (token ?? '').split('.');
  if (!body || !sig) return null;
  const sigBytes = b64ToBytes(sig.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((sig.length + 3) % 4));
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(), sigBytes, new TextEncoder().encode(body));
  if (!ok) return null;
  const json = JSON.parse(new TextDecoder().decode(b64ToBytes(body.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((body.length + 3) % 4))));
  if (typeof json.exp !== 'number' || json.exp < Date.now() / 1000) return null;
  return json as T;
}

/** Constant-time compare for secrets. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, message: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
}
