// Google redirects here after the landlord approves Gmail access. Public endpoint (deploy with --no-verify-jwt):
// the signed `state` is what proves which Keyhold user started the connection.
import { encrypt, verify } from '../_shared/crypto.ts';
import { isEmail } from '../_shared/email.ts';
import { admin } from '../_shared/util.ts';

const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? '';
const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/gmail-callback`;
const APP_RETURN = 'keyhold://email';

function back(result: 'connected' | 'error' | 'denied') {
  return new Response(null, { status: 302, headers: { Location: `${APP_RETURN}?gmail=${result}` } });
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const url = new URL(req.url);
  if (url.searchParams.get('error')) return back('denied');

  const state = await verify<{ uid: string }>(url.searchParams.get('state') ?? '').catch(() => null);
  const code = url.searchParams.get('code');
  if (!state?.uid || !code) return back('error');

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) return back('error');
    const tokens = await res.json();
    if (!tokens.refresh_token || !tokens.id_token) return back('error');
    if (!String(tokens.scope ?? '').includes('gmail.send')) return back('denied');

    // The id_token came straight from Google over TLS, so its claims can be read directly.
    const claims = JSON.parse(atob(tokens.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!isEmail(claims.email) || claims.email_verified === false) return back('error');

    const { error } = await admin.from('gmail_connections').upsert({
      user_id: state.uid,
      google_email: claims.email,
      refresh_token_enc: await encrypt(tokens.refresh_token),
      created_at: new Date().toISOString(),
    });
    if (error) return back('error');
    return back('connected');
  } catch (e) {
    console.error('Gmail callback failed', e instanceof Error ? e.message : 'unknown');
    return back('error');
  }
});
