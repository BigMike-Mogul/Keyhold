// Stripe -> Keyhold. Deploy with --no-verify-jwt; every request is verified with the Stripe signature instead.
// Access is granted ONLY here, after Stripe confirms payment and the amount matches what we expected.
import { grantPurchase, revokePurchase } from '../_shared/billing.ts';
import { hmacSha256Hex, safeEqual } from '../_shared/crypto.ts';
import { admin, json } from '../_shared/util.ts';

const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
const TOLERANCE_SECONDS = 300;

async function verifySignature(raw: string, header: string) {
  const parts = Object.fromEntries(
    header.split(',').map((kv) => {
      const [k, ...v] = kv.split('=');
      return [k.trim(), v.join('=')];
    }),
  );
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > TOLERANCE_SECONDS) return false;
  const expected = await hmacSha256Hex(WEBHOOK_SECRET, `${t}.${raw}`);
  const signatures = header
    .split(',')
    .filter((p) => p.trim().startsWith('v1='))
    .map((p) => p.trim().slice(3));
  return signatures.some((s) => safeEqual(s, expected));
}

type Obj = Record<string, any>; // Stripe payloads

function periodEnd(sub: Obj): number | null {
  return sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
}

async function notify(type: string, title: string, message: string, userId: string | null, ref: string) {
  await admin.from('admin_notifications').insert({ type, title, message, user_id: userId, ref_id: ref });
}

async function handle(event: Obj) {
  const o = event.data.object as Obj;

  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const { data: purchase } = await admin.from('purchases').select('*').eq('checkout_session_id', o.id).maybeSingle();
      if (!purchase) return; // not a session we created
      if (purchase.status === 'paid') return; // already handled
      if (o.payment_status !== 'paid') return; // e.g. bank transfer still pending

      // The amount and currency must match what the server priced when the checkout started.
      const total = o.amount_subtotal ?? o.amount_total;
      if (total !== purchase.amount || String(o.currency).toLowerCase() !== String(purchase.currency).toLowerCase()) {
        await admin.from('purchases').update({ status: 'failed' }).eq('id', purchase.id);
        await notify('payment_failed', 'Checkout amount mismatch', `Session ${o.id}: expected ${purchase.amount}, got ${total}`, purchase.app_user_id, o.id);
        return;
      }

      const email: string | null = o.customer_details?.email ?? o.customer_email ?? purchase.buyer_email;
      const userId: string | null = purchase.app_user_id; // set by our server from the buyer's login

      let subEnd: number | null = null;
      if (o.subscription) {
        const subRes = await fetch(`https://api.stripe.com/v1/subscriptions/${o.subscription}`, {
          headers: { Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}` },
        });
        if (subRes.ok) subEnd = periodEnd(await subRes.json());
      }

      const { data: updated } = await admin
        .from('purchases')
        .update({ status: 'paid', paid_at: new Date().toISOString(), buyer_email: email, subscription_id: o.subscription ?? null })
        .eq('id', purchase.id)
        .eq('status', 'pending') // only one webhook delivery wins
        .select()
        .maybeSingle();
      if (!updated) return;

      if (userId) await grantPurchase(updated, userId, subEnd);
      else await notify('other', 'Paid checkout without an account', `Session ${o.id} needs manual review.`, null, o.id);
      return;
    }

    case 'invoice.paid': {
      const subId = o.subscription ?? o.parent?.subscription_details?.subscription;
      if (!subId) return;
      const end = o.lines?.data?.[0]?.period?.end ?? null;
      const { data: purchase } = await admin.from('purchases').select('id, app_user_id').eq('subscription_id', subId).maybeSingle();
      if (purchase && end) {
        await admin
          .from('entitlements')
          .update({ expires_at: new Date((end + 2 * 86_400) * 1000).toISOString(), revoked: false, updated_at: new Date().toISOString() })
          .eq('purchase_id', purchase.id);
      }
      return;
    }

    case 'invoice.payment_failed': {
      const subId = o.subscription ?? o.parent?.subscription_details?.subscription;
      const { data: purchase } = subId
        ? await admin.from('purchases').select('app_user_id').eq('subscription_id', subId).maybeSingle()
        : { data: null };
      await notify('payment_failed', 'Payment failed', `${o.customer_email ?? 'A customer'}'s renewal failed. Stripe will retry.`, purchase?.app_user_id ?? null, o.id);
      return;
    }

    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const { data: purchase } = await admin.from('purchases').select('id, app_user_id').eq('subscription_id', o.id).maybeSingle();
      if (!purchase) return;
      const ended = event.type === 'customer.subscription.deleted' || ['canceled', 'unpaid', 'incomplete_expired'].includes(o.status);
      if (ended) {
        await admin.from('purchases').update({ status: 'canceled', canceled_at: new Date().toISOString() }).eq('id', purchase.id);
        await revokePurchase(purchase.id);
      } else {
        const end = periodEnd(o);
        if (end) {
          await admin
            .from('entitlements')
            .update({ expires_at: new Date((end + 2 * 86_400) * 1000).toISOString(), updated_at: new Date().toISOString() })
            .eq('purchase_id', purchase.id);
        }
      }
      return;
    }

    case 'charge.refunded': {
      // Find the checkout this charge belongs to and take access back.
      const piId = o.payment_intent;
      if (!piId) return;
      const sessions = await fetch(`https://api.stripe.com/v1/checkout/sessions?payment_intent=${piId}&limit=1`, {
        headers: { Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}` },
      }).then((r) => (r.ok ? r.json() : null));
      const sessionId = sessions?.data?.[0]?.id;
      if (!sessionId) {
        await notify('refund', 'Refund issued', `Charge ${o.id} refunded. Review access manually.`, null, o.id);
        return;
      }
      const { data: purchase } = await admin.from('purchases').select('id, app_user_id').eq('checkout_session_id', sessionId).maybeSingle();
      if (purchase) {
        await admin.from('purchases').update({ status: 'refunded' }).eq('id', purchase.id);
        await revokePurchase(purchase.id);
        await notify('refund', 'Refund issued', `Access removed for checkout ${sessionId}.`, purchase.app_user_id, o.id);
      }
      return;
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!WEBHOOK_SECRET) return new Response('Not configured', { status: 503 });

  const raw = await req.text();
  if (!(await verifySignature(raw, req.headers.get('stripe-signature') ?? ''))) {
    return new Response('Bad signature', { status: 400 });
  }
  const event = JSON.parse(raw);

  // Idempotency: each Stripe event is processed once even if Stripe retries.
  const { error: dup } = await admin.from('stripe_events').insert({ id: event.id, type: event.type });
  if (dup) return json({ received: true, duplicate: true });

  try {
    await handle(event);
  } catch (e) {
    // Let Stripe retry: forget the event id so the retry is processed.
    await admin.from('stripe_events').delete().eq('id', event.id);
    console.error('Stripe webhook failed', event.type, e instanceof Error ? e.message : 'unknown');
    return new Response('Error', { status: 500 });
  }
  return json({ received: true });
});
