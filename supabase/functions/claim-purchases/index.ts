// Attach web purchases made as a guest to the signed-in account, by matching a VERIFIED email.
import { grantPurchase, stripe } from '../_shared/billing.ts';
import { admin, getUser, json, serve } from '../_shared/util.ts';

serve(async (req) => {
  const { user } = await getUser(req);
  const verified = Boolean(user.email_confirmed_at) || ['apple', 'google'].includes(String(user.app_metadata?.provider ?? ''));
  if (!user.email || !verified) return json({ claimed: 0 });

  const { data: purchases } = await admin
    .from('purchases')
    .select('*')
    .is('app_user_id', null)
    .eq('status', 'paid')
    .ilike('buyer_email', user.email.replace(/[%_\\]/g, (c) => `\\${c}`))
    .limit(20);

  let claimed = 0;
  for (const p of purchases ?? []) {
    // Only one account can claim a purchase.
    const { data: mine } = await admin
      .from('purchases')
      .update({ app_user_id: user.id })
      .eq('id', p.id)
      .is('app_user_id', null)
      .select()
      .maybeSingle();
    if (!mine) continue;
    let end: number | null = null;
    if (mine.subscription_id) {
      try {
        const sub = await stripe<Record<string, any>>('GET', `subscriptions/${mine.subscription_id}`);
        if (['canceled', 'unpaid', 'incomplete_expired'].includes(sub.status)) continue;
        end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
      } catch {
        continue;
      }
    }
    await grantPurchase(mine, user.id, end);
    claimed++;
  }
  return json({ claimed });
});
