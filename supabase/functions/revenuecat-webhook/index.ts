// RevenueCat -> Keyhold entitlements. The ONLY way a store purchase turns into access.
// Configure in RevenueCat: Project settings -> Integrations -> Webhooks
//   URL: https://<project>.supabase.co/functions/v1/revenuecat-webhook
//   Authorization header: Bearer <REVENUECAT_WEBHOOK_SECRET>
// Deploy with --no-verify-jwt (RevenueCat does not send a Supabase JWT).
import { admin, HttpError, json, serve } from '../_shared/util.ts';

const SECRET = Deno.env.get('REVENUECAT_WEBHOOK_SECRET') ?? '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GRANT = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_EXTENDED']);
const REVOKE = new Set(['EXPIRATION']);
// CANCELLATION only turns off auto-renew; access continues until expiration_at, which we already store.
const KEEP_EXPIRY = new Set(['CANCELLATION', 'BILLING_ISSUE', 'SUBSCRIPTION_PAUSED']);

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

serve(async (req) => {
  if (!SECRET) throw new HttpError(503, 'Webhook secret not configured.');
  const auth = req.headers.get('Authorization') ?? '';
  if (!safeEqual(auth, `Bearer ${SECRET}`)) throw new HttpError(401, 'Unauthorized');

  const payload = await req.json().catch(() => null);
  const event = payload?.event;
  if (!event || typeof event.type !== 'string') throw new HttpError(400, 'Bad payload');

  const userId: string = event.app_user_id;
  if (!UUID.test(userId ?? '')) {
    // Anonymous RevenueCat ids ($RCAnonymousID) can't be mapped to a Keyhold user. Acknowledge and skip.
    return json({ ok: true, skipped: 'unmapped user' });
  }

  const ids: string[] = event.entitlement_ids ?? (event.entitlement_id ? [event.entitlement_id] : []);
  const plan = ids.includes('portfolio') ? 'portfolio' : ids.includes('pro') ? 'pro' : null;
  const source = event.store === 'PLAY_STORE' ? 'play_store' : 'app_store';
  const eventAt = new Date(Number(event.event_timestamp_ms ?? Date.now())).toISOString();
  const expiresAt = event.expiration_at_ms ? new Date(Number(event.expiration_at_ms)).toISOString() : null;

  // Ignore events older than the last one we applied (RevenueCat can deliver out of order or retry).
  const { data: existing } = await admin.from('entitlements').select('last_event_at').eq('user_id', userId).eq('source', source).maybeSingle();
  if (existing?.last_event_at && existing.last_event_at >= eventAt) return json({ ok: true, skipped: 'stale or duplicate' });

  if (GRANT.has(event.type) && plan) {
    const { error } = await admin.from('entitlements').upsert(
      {
        user_id: userId,
        plan,
        source,
        external_id: event.original_transaction_id ?? event.transaction_id ?? null,
        expires_at: expiresAt,
        revoked: false,
        last_event_at: eventAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,source' },
    );
    if (error) throw error;
  } else if (REVOKE.has(event.type) || event.type === 'REFUND') {
    const { error } = await admin
      .from('entitlements')
      .update({ revoked: true, last_event_at: eventAt, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('source', source);
    if (error) throw error;
  } else if (KEEP_EXPIRY.has(event.type)) {
    if (expiresAt) {
      await admin
        .from('entitlements')
        .update({ expires_at: expiresAt, last_event_at: eventAt, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('source', source);
    }
  }
  // TEST, TRANSFER and other events: acknowledged, no change.
  return json({ ok: true });
});
