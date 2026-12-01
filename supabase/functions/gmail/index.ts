// Gmail for landlords: connect, check status, disconnect, and send email from their own address.
import { decrypt, sign } from '../_shared/crypto.ts';
import { cleanBody, cleanHeader, gmailAccessToken, isEmail, sendViaGmail } from '../_shared/email.ts';
import { admin, getUser, HttpError, json, rateLimit, recordUsage, serve, str } from '../_shared/util.ts';

const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
export const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/gmail-callback`;

serve(async (req) => {
  const { user } = await getUser(req);
  const body = await req.json().catch(() => ({}));

  switch (body.action) {
    case 'start': {
      if (!GOOGLE_CLIENT_ID) throw new HttpError(503, 'Gmail is not set up yet (missing GOOGLE_CLIENT_ID).');
      // Signed state ties the Google consent back to this user and expires in 10 minutes.
      const state = await sign({ uid: user.id, n: crypto.randomUUID() }, 600);
      const params = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: 'openid email https://www.googleapis.com/auth/gmail.send',
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        state,
      });
      return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
    }

    case 'status': {
      // A real token refresh against Google proves the connection still works.
      const access = await gmailAccessToken(user.id);
      return json({ connected: !!access, email: access?.email ?? null });
    }

    case 'disconnect': {
      const { data } = await admin.from('gmail_connections').select('refresh_token_enc').eq('user_id', user.id).maybeSingle();
      if (data) {
        try {
          const token = await decrypt(data.refresh_token_enc);
          await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' });
        } catch {
          // Revocation is best-effort; we still delete our copy.
        }
        await admin.from('gmail_connections').delete().eq('user_id', user.id);
      }
      return json({ connected: false });
    }

    case 'send': {
      await rateLimit(user.id, 'email_send', 20, 3600);
      const to = str(body.to, 254, 'Recipient', true);
      if (!isEmail(to)) throw new HttpError(400, 'That email address does not look right.');
      const subject = cleanHeader(str(body.subject, 200, 'Subject', true));
      const text = cleanBody(str(body.body, 5000, 'Message', true));
      const from = await sendViaGmail(user.id, to, subject, text);
      await admin.from('email_log').insert({ owner_id: user.id, to_email: to, subject, kind: 'manual', via: 'gmail' });
      await recordUsage(user.id, 'email_send');
      return json({ sent: true, from });
    }

    default:
      throw new HttpError(400, 'Unknown action.');
  }
});
