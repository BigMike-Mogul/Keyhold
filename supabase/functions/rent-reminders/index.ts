// Tenant rent reminders.
//  - manual: the landlord taps "Send reminder" on one overdue payment (signed-in request).
//  - cron:   a daily job (header x-cron-secret) creates this month's charges, then reminds every
//            tenant whose rent is a few days late, and pushes a heads-up to the landlord.
// Deploy with --no-verify-jwt; manual calls are still authenticated inside via getUser().
import { safeEqual } from '../_shared/crypto.ts';
import { cleanName, gmailAccessToken, isEmail, sendSystemEmail, sendViaGmail } from '../_shared/email.ts';
import { sendPush } from '../_shared/push.ts';
import { admin, getPlan, getUser, HttpError, json, serve } from '../_shared/util.ts';

const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

type Payment = {
  id: string;
  owner_id: string;
  property_id: string;
  tenant_name: string;
  tenant_email: string | null;
  amount: number;
  period: string;
  due_date: string;
  status: string;
  reminder_sent_at: string | null;
};

function usd(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function monthName(period: string) {
  const [y, m] = period.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/** The message is built only from our template + cleaned values. Landlord notes never go into it. */
function buildReminder(p: Payment, propertyName: string, landlordName: string) {
  const tenant = cleanName(p.tenant_name) || 'there';
  const property = cleanName(propertyName) || 'your rental';
  const landlord = cleanName(landlordName) || 'Your landlord';
  const subject = `Rent reminder: ${monthName(p.period)}`;
  const body = [
    `Hi ${tenant},`,
    '',
    `This is a friendly reminder that rent of ${usd(Number(p.amount))} for ${property} was due on ${new Date(p.due_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} and we have not received it yet.`,
    '',
    'If you have already paid, thank you, and please ignore this message. If you have any questions, just reply to this email.',
    '',
    `Thanks,`,
    landlord,
  ].join('\n');
  return { subject, body };
}

async function remind(p: Payment) {
  if (!isEmail(p.tenant_email)) return { sent: false, reason: 'no valid tenant email' };
  const [{ data: property }, { data: profile }, { data: authUser }] = await Promise.all([
    admin.from('properties').select('name').eq('id', p.property_id).single(),
    admin.from('profiles').select('full_name').eq('id', p.owner_id).single(),
    admin.auth.admin.getUserById(p.owner_id),
  ]);
  const { subject, body } = buildReminder(p, property?.name ?? '', profile?.full_name ?? '');

  let via: 'gmail' | 'system' = 'system';
  if (await gmailAccessToken(p.owner_id)) {
    await sendViaGmail(p.owner_id, p.tenant_email!, subject, body);
    via = 'gmail';
  } else {
    // From is always Keyhold's address; replies go to the landlord's verified login email.
    await sendSystemEmail(p.tenant_email!, subject, body, authUser.user?.email ?? null);
  }
  await admin.from('rent_payments').update({ reminder_sent_at: new Date().toISOString() }).eq('id', p.id);
  await admin.from('email_log').insert({
    owner_id: p.owner_id,
    to_email: p.tenant_email,
    subject,
    kind: 'rent_reminder',
    via,
    rent_payment_id: p.id,
  });
  return { sent: true, via };
}

serve(async (req) => {
  const body = await req.json().catch(() => ({}));

  if (body.mode === 'cron') {
    const header = req.headers.get('x-cron-secret') ?? '';
    if (!CRON_SECRET || !safeEqual(header, CRON_SECRET)) throw new HttpError(401, 'Unauthorized');

    await admin.rpc('generate_rent_charges', { for_user: null, for_period: null });

    const { data: setting } = await admin.from('platform_settings').select('value').eq('key', 'rent_reminder_days_overdue').maybeSingle();
    const days = Math.max(1, Number(setting?.value ?? 3));
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

    const { data: due } = await admin
      .from('rent_payments')
      .select('*')
      .eq('status', 'overdue')
      .lte('due_date', cutoff)
      .or(`reminder_sent_at.is.null,reminder_sent_at.lt.${weekAgo}`)
      .limit(200);

    let sent = 0;
    const landlords = new Map<string, { count: number; total: number }>();
    for (const p of (due ?? []) as Payment[]) {
      const plan = await getPlan(p.owner_id);
      if (!plan.rent_collection) continue;
      try {
        const r = await remind(p);
        if (r.sent) sent++;
      } catch (e) {
        console.error('Reminder failed', p.id, e instanceof Error ? e.message : 'unknown');
      }
      const agg = landlords.get(p.owner_id) ?? { count: 0, total: 0 };
      agg.count++;
      agg.total += Number(p.amount);
      landlords.set(p.owner_id, agg);
    }
    for (const [ownerId, agg] of landlords) {
      await sendPush(ownerId, 'Rent overdue', `${agg.count} payment${agg.count === 1 ? '' : 's'} (${usd(agg.total)}) still unpaid. We reminded your tenants.`, {
        screen: 'rent',
      });
    }
    return json({ ok: true, sent });
  }

  // Manual reminder for one payment.
  const { user, db } = await getUser(req);
  if (typeof body.paymentId !== 'string') throw new HttpError(400, 'paymentId is required.');
  const plan = await getPlan(user.id);
  if (!plan.rent_collection) throw new HttpError(402, 'Rent collection is part of Pro and Portfolio.');

  // RLS: only finds the caller's own payment.
  const { data: payment } = await db.from('rent_payments').select('*').eq('id', body.paymentId).single();
  if (!payment) throw new HttpError(404, 'Payment not found.');
  if (payment.status === 'paid') throw new HttpError(400, 'This rent is already marked paid.');
  if (payment.reminder_sent_at && Date.now() - new Date(payment.reminder_sent_at).getTime() < 24 * 3_600_000) {
    throw new HttpError(429, 'A reminder was already sent in the last 24 hours.');
  }
  if (!isEmail(payment.tenant_email)) throw new HttpError(400, 'Add a valid tenant email to the lease first.');

  const result = await remind(payment as Payment);
  return json(result);
});
