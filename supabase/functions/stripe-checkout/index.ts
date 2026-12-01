// Start a Stripe Checkout for a signed-in Keyhold user. An account is required to buy,
// so every purchase is tied to a real user from the start.
// The buyer only chooses a product id and a small quantity. Price and total come from Stripe, server-side.
import { PRODUCTS, stripe, stripeConfigured } from '../_shared/billing.ts';
import { admin, getUser, HttpError, json, serve } from '../_shared/util.ts';

const SUCCESS_URL = Deno.env.get('CHECKOUT_SUCCESS_URL') ?? 'https://keyhold.app/checkout/success';
const CANCEL_URL = Deno.env.get('CHECKOUT_CANCEL_URL') ?? 'https://keyhold.app/pricing';

serve(async (req) => {
  if (!stripeConfigured()) throw new HttpError(503, 'Web checkout is not set up yet.');
  // Must be signed in: the account comes from the verified login, never from the request body.
  const { user } = await getUser(req);
  const body = await req.json().catch(() => ({}));

  const product = PRODUCTS[String(body.productId ?? '')];
  if (!product) throw new HttpError(400, 'Unknown product.');
  const quantity = Number.isInteger(body.quantity) ? body.quantity : 1;
  if (quantity < 1 || quantity > product.maxQuantity) throw new HttpError(400, 'Invalid quantity.');

  const priceId = Deno.env.get(product.priceEnv);
  if (!priceId) throw new HttpError(503, 'This product is not available yet.');

  const userId = user.id;
  const email = user.email ?? null;

  const price = await stripe<{ unit_amount: number; currency: string; active: boolean }>('GET', `prices/${priceId}`);
  if (!price.active) throw new HttpError(503, 'This product is not available right now.');
  const expectedTotal = price.unit_amount * quantity;

  const params: Record<string, string> = {
    mode: product.mode,
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': String(quantity),
    success_url: `${SUCCESS_URL}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: CANCEL_URL,
    'metadata[product_id]': product.id,
  };
  params.client_reference_id = userId;
  if (email) params.customer_email = email;
  if (product.mode === 'subscription') params['subscription_data[metadata][product_id]'] = product.id;

  const session = await stripe<{ id: string; url: string }>('POST', 'checkout/sessions', params);

  const { error } = await admin.from('purchases').insert({
    checkout_session_id: session.id,
    status: 'pending',
    app_user_id: userId,
    buyer_email: email,
    product_id: product.id,
    product_name: product.name,
    quantity,
    amount: expectedTotal,
    currency: price.currency,
  });
  if (error) throw error;

  return json({ url: session.url });
});
