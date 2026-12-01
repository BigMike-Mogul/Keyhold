// Safe email building and sending. Every user-controlled string that ends up in an email goes through here.
import { decrypt } from './crypto.ts';
import { admin, HttpError } from './util.ts';

const EMAIL_RE = /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[a-z]{2,}$/i;

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value);
}

/** For headers (subject, display names): no line breaks or control characters, so nobody can inject headers. */
export function cleanHeader(value: string, max = 150) {
  return value
    .replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** For body text: keep line breaks, drop other control characters, cap the length. */
export function cleanBody(value: string, max = 5000) {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .slice(0, max);
}

/** Names typed by users (tenant names) must not smuggle in links or HTML when shown inside our system emails. */
export function cleanName(value: string) {
  return cleanHeader(value, 80).replace(/[<>"'`]/g, '').replace(/https?:\/\/\S+/gi, '').replace(/\b\S+\.(com|net|org|io|app|co|ru|xyz)\b/gi, '');
}

function base64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeHeaderWord(text: string) {
  // RFC 2047 so non-ASCII subjects are safe.
  return /^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}?=`;
}

// ---------------- Gmail (landlord's own address) ----------------
const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? '';
const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '';

export async function gmailAccessToken(userId: string): Promise<{ token: string; email: string } | null> {
  const { data } = await admin.from('gmail_connections').select('google_email, refresh_token_enc').eq('user_id', userId).maybeSingle();
  if (!data) return null;
  const refresh = await decrypt(data.refresh_token_enc);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    // Revoked or expired: forget the connection so the app shows "Connect" again.
    if (res.status === 400 || res.status === 401) await admin.from('gmail_connections').delete().eq('user_id', userId);
    return null;
  }
  const json = await res.json();
  return { token: json.access_token, email: data.google_email };
}

/** Send through the landlord's own Gmail. The From address is always their connected account. */
export async function sendViaGmail(userId: string, to: string, subject: string, body: string) {
  if (!isEmail(to)) throw new HttpError(400, 'That email address does not look right.');
  const access = await gmailAccessToken(userId);
  if (!access) throw new HttpError(409, 'Connect your Gmail first.');
  const raw = [
    `From: ${access.email}`,
    `To: ${to}`,
    `Subject: ${encodeHeaderWord(cleanHeader(subject))}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    cleanBody(body),
  ].join('\r\n');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${access.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: base64Url(raw) }),
  });
  if (!res.ok) {
    console.error('Gmail send failed', res.status);
    throw new HttpError(502, 'Gmail did not accept the message. Try reconnecting Gmail.');
  }
  return access.email;
}

// ---------------- System email (Resend) ----------------
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const SYSTEM_FROM = Deno.env.get('SYSTEM_FROM_EMAIL') ?? 'Keyhold <reminders@keyhold.app>';

/**
 * Send from Keyhold's fixed address. User input can never change the From.
 * Replies go to the landlord's verified account email.
 */
export async function sendSystemEmail(to: string, subject: string, body: string, replyTo?: string | null) {
  if (!RESEND_API_KEY) throw new HttpError(503, 'Email sending is not set up yet (missing RESEND_API_KEY).');
  if (!isEmail(to)) throw new HttpError(400, 'That email address does not look right.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: SYSTEM_FROM,
      to: [to],
      subject: cleanHeader(subject),
      text: cleanBody(body),
      ...(replyTo && isEmail(replyTo) ? { reply_to: replyTo } : {}),
    }),
  });
  if (!res.ok) {
    console.error('Resend failed', res.status);
    throw new HttpError(502, 'The email could not be sent. Please try again.');
  }
}
