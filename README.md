# Keyhold

**Every property. One place.** An iPhone and Android app for landlords, real estate investors and homeowners to manage properties, leases, cash flow, maintenance and contractors, with an AI assistant named **Holly**.

Built with Expo (React Native + TypeScript), Expo Router, Supabase (database, logins, file storage, server functions), Anthropic Claude (Holly) and RevenueCat (App Store / Google Play subscriptions).

---

## What's in this version (v1 core)

| Area | What works |
|---|---|
| Accounts | Email/password, Sign in with Apple (iOS), Google sign-in, password reset, onboarding slides, **in-app account deletion** |
| Properties | Add/edit/delete with photo (camera or library), units for multi-family, value/equity/rent, plan limits enforced on the server |
| Dashboard | Equity, net cash flow this month, scheduled rent, "This week" events, leases ending soon, open issues, vacancies, 6-month chart |
| Leases | Tenants, dates, rent, deposit, auto status (Active / Ending soon / Expired / Renewal offered), tap to call/text/email, upload PDF or photo of the lease, **Holly lease review** (summary, key terms, flags, strictness score 1–10) |
| Cash flow | Income/expense by category, receipt photos, per-property charts, category breakdown |
| AI diagnosis | Photos + description → category, severity 1–5, urgency, cost range, actions, safety notes, DIY option with materials, steps and savings; status tracking; emergency banner; "Schedule repair" |
| Calendar | Month view with property colors, filters, events with reminders (local notifications), auto **maintenance plan** for every new property, lease end dates added automatically |
| Contractors | Directory ranked by rating, review volume, price and trust signals; search by city/state and trade; tap to call |
| Holly chat | Answers grounded in the user's own data (properties, leases, 12 months of cash flow, open issues, upcoming events) |
| Billing | Free / Pro / Portfolio paywall via RevenueCat, Restore Purchases, required subscription terms, optional US web-checkout link; access is only granted by the server webhook |
| Security | Row-level security on every table, private file storage with short-lived links, server-only AI and secrets, plan limits and rate limits on the server, Face ID / fingerprint app lock |

### Added in phase 2

| Area | What works |
|---|---|
| Rent collection (Pro/Portfolio) | Monthly charges created automatically from active leases (never duplicated), due day per lease, Due / Paid / Overdue, swipe or tap to mark paid (creates the income transaction in the same step, undo supported), month-by-month view with expected / collected / outstanding, overdue alert on Home |
| Tenant reminders | One-tap reminder on overdue rent, plus an optional daily job that reminds tenants a few days after the due date and pushes the landlord a summary. Emails are built from a fixed template; tenant names are cleaned, line breaks are stripped from headers, and users can never set the From address |
| Gmail | Each landlord connects their own Gmail (send-only permission). Tokens are encrypted on the server. Compose screen with tenant suggestions from leases; email history |
| Web checkout (Stripe) | Account required to buy: checkout starts only for a signed-in user and is tied to that account. Server-priced Checkout (the app only sends a product id + small quantity), signature-checked and idempotent webhook, amount/currency verification before access, cancel/renew/refund handling. Optional "subscribe on our website" link on iOS, switched on from Admin |
| Credit packs | "10 extra AI diagnoses" one-time pack (web checkout or admin gift), used automatically after the monthly allowance runs out |
| Admin (owner only) | Overview numbers, user search and detail, gift Pro/Portfolio for 30/90/365 days or permanently, gift diagnosis credits, alerts (sign-ups, purchases, cancellations, failed payments, refunds), platform-wide overdue rent, settings, audit log of every admin action. Every admin request is checked on the server |
| Push notifications | Server push for overdue rent; tapping a notification opens the right screen |
| Community (phase 3) | Shared board to find/recommend contractors, agents, lenders and property managers; public member profiles; replies, helpful votes, search and state filter; report, block, word filter, rate limits; owner moderation |

**Still to come:** receipt OCR, document vault, offline cache, in-app (App Store / Play) consumable credit packs, tenant online rent payments.

---

## Just want to look at it? (demo mode, 5 minutes)

Demo mode fills the app with sample properties, leases, rent, maintenance and admin data. It needs **no database or keys**: when the Supabase keys in `.env` are empty, the app starts in demo mode by itself (or set `EXPO_PUBLIC_DEMO=1`).

```bash
npm install
npx expo start          # scan the QR code with Expo Go, or press w to open it in a web browser
```

Tap **Explore the demo**. A gold "DEMO" badge shows at the top; nothing is saved, and AI, email and payments are simulated.

## Setup (about 30 minutes)

### 1. Install

```bash
git clone https://github.com/BigMike-Mogul/keyhold.git
cd keyhold
npm install
cp .env.example .env
```

### 2. Supabase (database + logins)

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql` (sample contractors, clearly marked "Sample:"; replace with real ones before launch).
3. **Project Settings → API**: copy the URL and the `anon` public key into `.env`.
4. **Authentication → URL Configuration**: add `keyhold://**` to Redirect URLs.
5. **Authentication → Providers**: turn on Apple and Google if you want them (each needs keys from Apple/Google; see Supabase's guides).
6. Make yourself an admin (optional): `update public.profiles set role = 'admin' where email = 'you@example.com';`

### 3. Server functions (Holly, diagnosis, webhooks)

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-5
supabase secrets set REVENUECAT_WEBHOOK_SECRET=$(openssl rand -hex 32)
supabase functions deploy diagnose
supabase functions deploy lease-analyze
supabase functions deploy holly-chat
supabase functions deploy delete-account
supabase functions deploy revenuecat-webhook --no-verify-jwt
```

Get an Anthropic API key at [console.anthropic.com](https://console.anthropic.com).

### 3b. Phase 2 setup (rent reminders, Gmail, Stripe, admin)

Run `supabase/migrations/0002_rent_email_billing_admin.sql` in the SQL Editor, then set these secrets:

```bash
supabase secrets set TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)   # encrypts Gmail tokens; keep it safe, don't change it later
supabase secrets set CRON_SECRET=$(openssl rand -hex 32)

# Gmail (Google Cloud Console → APIs & Services): enable the Gmail API, create an OAuth "Web application" client,
# add redirect URI https://YOUR-PROJECT.supabase.co/functions/v1/gmail-callback
supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...

# System email for reminders when a landlord hasn't connected Gmail (resend.com, verify your domain first)
supabase secrets set RESEND_API_KEY=re_... SYSTEM_FROM_EMAIL="Keyhold <reminders@yourdomain.com>"

# Stripe (Dashboard → Products): create the 4 subscription prices + a one-time "10 diagnoses" price
supabase secrets set STRIPE_SECRET_KEY=sk_live_... \
  STRIPE_PRICE_PRO_MONTHLY=price_... STRIPE_PRICE_PRO_YEARLY=price_... \
  STRIPE_PRICE_PORTFOLIO_MONTHLY=price_... STRIPE_PRICE_PORTFOLIO_YEARLY=price_... \
  STRIPE_PRICE_DIAGNOSIS_PACK=price_... \
  CHECKOUT_SUCCESS_URL=https://yourdomain.com/thanks CHECKOUT_CANCEL_URL=https://yourdomain.com/pricing
```

Stripe → Developers → Webhooks: endpoint `https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook` with events
`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`,
`customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`. Then:
`supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`

Deploy the new functions (the ones called by outside services skip the login check at the gateway and verify signatures/secrets themselves; see `supabase/config.toml`):

```bash
supabase functions deploy rent-reminders --no-verify-jwt
supabase functions deploy gmail
supabase functions deploy gmail-callback --no-verify-jwt
supabase functions deploy stripe-checkout
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy admin
supabase functions deploy diagnose   # updated for credit packs
```

**Daily jobs (optional but recommended):** enable the `pg_cron` and `pg_net` extensions, then run the two `cron.schedule(...)` statements at the bottom of migration 0002 with your project URL and `CRON_SECRET`. They create each month's rent charges and send reminders once a day.

**Google review:** sending through Gmail uses Google's "send email on your behalf" permission, which Google classifies as sensitive. Up to 100 test users work right away; before a public launch submit the OAuth app for Google verification.

**Admin access (owner only):** run migrations `0003_single_owner_admin.sql` and `0004_community.sql`, then:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```
```bash
supabase secrets set ADMIN_EMAIL=you@example.com
supabase functions deploy admin
```

Admin needs **both**: the admin role in the database and your confirmed login email matching `ADMIN_EMAIL`. The database allows only one admin account. Admin sees account info and totals only; nobody, including admin, can read another user's properties, leases, tenants, money, photos or chats.

### Community board

Members can ask for and recommend contractors, agents, lenders and property managers, or offer their own services. Posts are shared with all signed-in members (only what's in a member's community profile is shown, never their private Keyhold data). Built-in safety, as the App Store requires for user content: blocked-word filter (edit the list in Admin → Settings), posting rate limits, report post/reply, block a member, delete your own posts, and Admin → Reports to remove content or suspend a member from posting.

### 4. Run it on your phone

Some features (purchases, Apple sign-in) need a **development build**, not Expo Go.

```bash
npm install -g eas-cli
eas login
eas init                       # links the project and fills in the projectId
eas build --profile development --platform ios      # or android
npx expo start --dev-client
```

Install the build on your phone from the link EAS gives you, then scan the QR code from `npx expo start`.

For a quick look at most screens without building, `npx expo start` + the **Expo Go** app works (subscriptions will show as "not available in this build").

### 5. Subscriptions (RevenueCat)

1. Create the products in **App Store Connect** and **Google Play Console** (auto-renewing subscriptions): Pro monthly, Pro yearly, Portfolio monthly, Portfolio yearly.
2. In [RevenueCat](https://www.revenuecat.com): add both apps, import the products, and create:
   - Entitlements with identifiers **`pro`** and **`portfolio`**
   - A **default** offering with packages identified **`pro_monthly`, `pro_yearly`, `portfolio_monthly`, `portfolio_yearly`**
3. Copy the public SDK keys into `.env` (`EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `..._ANDROID_KEY`).
4. **Integrations → Webhooks**: URL `https://YOUR-PROJECT.supabase.co/functions/v1/revenuecat-webhook`, Authorization header `Bearer <your REVENUECAT_WEBHOOK_SECRET>`.

The app never unlocks features by itself. RevenueCat tells the webhook, the webhook writes the entitlement, and the database decides what each plan allows (`plan_limits` in the migration).

**Plan limits** (change them in `public.plan_limits`): Free = 1 property, 3 diagnoses/month; Pro = 10 properties, 30 diagnoses, lease reviews; Portfolio = unlimited properties, 200 diagnoses.

### 6. Ship to the stores

```bash
eas build --profile production --platform all
eas submit --platform ios
eas submit --platform android
```

Before submitting:
- Host real **Terms** and **Privacy** pages and put the links in `.env`.
- Create a **demo account** with sample data for App Review and put it in the review notes.
- Fill in the App Store privacy labels (data: email, name, photos, financial info you enter; used for app functionality, not tracking).
- Replace the sample contractors.

---

## Project layout

```
src/app/            Screens (Expo Router: every file is a route)
  (auth)/           Welcome, sign in, sign up
  (tabs)/           Home, Properties, Holly, Calendar, More
  property/ lease/ transaction/ diagnosis/ event/   Detail and form screens
src/components/     Shared UI (buttons, fields, bottom sheets, charts, calendar grid)
src/lib/            Supabase client, auth, data hooks, purchases, notifications, theme
supabase/migrations Database tables + row-level security
supabase/functions  Server code: diagnose, lease-analyze, holly-chat, revenuecat-webhook, delete-account,
                    rent-reminders, gmail, gmail-callback, stripe-checkout, stripe-webhook, admin
```

## Checks

```bash
npm run typecheck
npm run lint
```
