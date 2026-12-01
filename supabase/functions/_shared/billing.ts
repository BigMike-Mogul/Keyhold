// Stripe product catalog and shared entitlement grants. Prices live in Stripe; the app only ever sends a product id.
import { admin } from './util.ts';

export type Product = {
  id: string;
  name: string;
  priceEnv: string;
  mode: 'subscription' | 'payment';
  plan?: 'pro' | 'portfolio';
  credits?: number;
  maxQuantity: number;
};

export const PRODUCTS: Record<string, Product> = {
  pro_monthly: { id: 'pro_monthly', name: 'Keyhold Pro (monthly)', priceEnv: 'STRIPE_PRICE_PRO_MONTHLY', mode: 'subscription', plan: 'pro', maxQuantity: 1 },
  pro_yearly: { id: 'pro_yearly', name: 'Keyhold Pro (yearly)', priceEnv: 'STRIPE_PRICE_PRO_YEARLY', mode: 'subscription', plan: 'pro', maxQuantity: 1 },
  portfolio_monthly: { id: 'portfolio_monthly', name: 'Keyhold Portfolio (monthly)', priceEnv: 'STRIPE_PRICE_PORTFOLIO_MONTHLY', mode: 'subscription', plan: 'portfolio', maxQuantity: 1 },
  portfolio_yearly: { id: 'portfolio_yearly', name: 'Keyhold Portfolio (yearly)', priceEnv: 'STRIPE_PRICE_PORTFOLIO_YEARLY', mode: 'subscription', plan: 'portfolio', maxQuantity: 1 },
  diagnosis_pack_10: { id: 'diagnosis_pack_10', name: '10 extra AI diagnoses', priceEnv: 'STRIPE_PRICE_DIAGNOSIS_PACK', mode: 'payment', credits: 10, maxQuantity: 10 },
};

const STRIPE_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

export async function stripe<T = Record<string, unknown>>(method: 'GET' | 'POST', path: string, params?: Record<string, string>) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' && params ? new URLSearchParams(params) : undefined,
  });
  const body = await res.json();
  if (!res.ok) {
    console.error('Stripe error', res.status, body?.error?.type);
    throw new Error('Stripe request failed');
  }
  return body as T;
}

export const stripeConfigured = () => Boolean(STRIPE_KEY);

type PurchaseRow = {
  id: string;
  product_id: string;
  quantity: number;
  app_user_id: string | null;
  subscription_id: string | null;
};

/** Give the user what they paid for. Safe to call more than once for the same purchase. */
export async function grantPurchase(purchase: PurchaseRow, userId: string, periodEnd?: number | null) {
  const product = PRODUCTS[purchase.product_id];
  if (!product) return;
  if (product.plan) {
    const expires = periodEnd ? new Date((periodEnd + 2 * 86_400) * 1000).toISOString() : null; // 2-day grace
    await admin.from('entitlements').upsert(
      {
        user_id: userId,
        plan: product.plan,
        source: 'stripe',
        external_id: purchase.subscription_id,
        purchase_id: purchase.id,
        expires_at: expires,
        revoked: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,source' },
    );
  } else if (product.credits) {
    // unique(purchase_id) makes this idempotent.
    const credits = product.credits * purchase.quantity;
    await admin
      .from('credit_grants')
      .upsert(
        { user_id: userId, feature: 'diagnosis', credits_initial: credits, credits_remaining: credits, source: 'stripe', purchase_id: purchase.id },
        { onConflict: 'purchase_id', ignoreDuplicates: true },
      );
  }
}

export async function revokePurchase(purchaseId: string) {
  await admin.from('entitlements').update({ revoked: true, updated_at: new Date().toISOString() }).eq('purchase_id', purchaseId);
  await admin.from('credit_grants').update({ revoked: true }).eq('purchase_id', purchaseId);
}
