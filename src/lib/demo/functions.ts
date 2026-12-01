// Canned server-function answers for demo mode (no AI, email or payments are actually used).
import { DEMO_EMAIL, DEMO_USER_ID, demoId } from './data';
import { db } from './store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

function money(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

function hollyReply(message: string) {
  const m = message.toLowerCase();
  const monthStart = new Date();
  monthStart.setDate(1);
  const since = monthStart.toISOString().slice(0, 10);
  const txs = db.transactions.filter((t) => String(t.date) >= since);
  const income = txs.filter((t) => t.kind === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expense = txs.filter((t) => t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0);

  if (m.includes('cash') || m.includes('money') || m.includes('net') || m.includes('earn')) {
    return `This month so far you've collected ${money(income)} and spent ${money(expense)}, so you're at ${money(income - expense)} net. Maple St Duplex is your strongest property: about ${money(3150 - 1850)} a month after the mortgage. Harbor View is vacant, which costs you roughly ${money(1950)} in rent each month it sits empty.`;
  }
  if (m.includes('lease') || m.includes('end')) {
    return "Jordan Ellis's lease (Maple St, Unit A) ends in about 45 days, and the lease requires 60 days notice for renewal, so reach out this week. Sam Rivera at Oak Ave runs about 4 more months, and Priya Shah (Unit B) about 7 months.";
  }
  if (m.includes('maint') || m.includes('repair') || m.includes('coming')) {
    return 'Coming up: a roofer inspection at Maple St in 2 days (for the ceiling stain), an HVAC filter change at Oak Ave in 4 days, and smoke/CO detector tests at Maple St in about 12 days. The ceiling stain is marked Urgent, so keep that roofer appointment.';
  }
  if (m.includes('late') || m.includes('tenant') || m.includes('rent')) {
    return "Priya Shah's rent for this month is overdue. A friendly reminder usually works: you can send one from More → Rent. If it goes past your lease's grace period, apply the late fee in writing. For repeated late payments, check your state's notice rules before taking further steps, and consider a local attorney for anything formal.";
  }
  return "I'm Holly. In the live app I answer using your real properties, leases, cash flow and maintenance. Try asking about your cash flow, which leases end soon, or what maintenance is coming up.";
}

export async function demoFunction(name: string, body: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'holly-chat': {
      await wait(900);
      const message = String(body.message ?? '');
      const reply = hollyReply(message);
      const t = Date.now();
      db.chat_messages.push(
        { id: demoId(), owner_id: DEMO_USER_ID, role: 'user', content: message, created_at: new Date(t).toISOString() },
        { id: demoId(), owner_id: DEMO_USER_ID, role: 'assistant', content: reply, created_at: new Date(t + 1).toISOString() },
      );
      return { reply };
    }

    case 'diagnose': {
      await wait(1500);
      const diagnosis = {
        id: demoId(),
        owner_id: DEMO_USER_ID,
        created_at: now(),
        property_id: body.propertyId ?? null,
        title: String(body.title || 'Home issue'),
        description: String(body.description ?? ''),
        image_paths: (body.imagePaths as string[]) ?? [],
        category: 'Handyman',
        severity_score: 3,
        severity_label: 'Moderate',
        urgency_window: 'Within 2–3 weeks',
        summary: 'Demo diagnosis: in the live app, Holly looks at your photos and description and explains what this most likely is, how serious it is, and what it will cost.',
        detailed_analysis: 'This sample shows the layout. Connect an Anthropic API key to get real diagnoses.',
        recommended_actions: ['Take a clear photo in good light', 'Note when the problem started', 'Schedule a repair if it gets worse'],
        cost_low: 150,
        cost_high: 450,
        needs_contractor: false,
        safety_notes: null,
        diy_option: {
          viable: true,
          reason: 'Simple fix for a handy owner.',
          overview: 'A sample do-it-yourself plan with materials and steps.',
          difficulty: 'Easy',
          materials: [
            { item: 'Patch kit', cost: 18 },
            { item: 'Primer', cost: 14 },
          ],
          materials_total: 32,
          steps: ['Clean the area', 'Apply the patch', 'Prime and paint'],
          hire_cost_estimate: 220,
        },
        status: 'open',
      };
      db.diagnoses.unshift(diagnosis);
      db.usage_events.push({ id: demoId(), user_id: DEMO_USER_ID, feature: 'diagnosis', created_at: now() });
      return { diagnosis };
    }

    case 'lease-analyze': {
      await wait(1500);
      const lease = db.leases.find((l) => l.id === body.leaseId);
      const analysis = {
        summary: 'Demo review: in the live app Holly reads the uploaded lease and summarizes it here in plain English.',
        strictness_score: 6,
        strictness_reason: 'Sample score.',
        key_terms: [
          { label: 'Rent', value: lease?.monthly_rent ? money(Number(lease.monthly_rent)) + ' / month' : '—' },
          { label: 'Deposit', value: lease?.deposit ? money(Number(lease.deposit)) : '—' },
        ],
        flags: [{ severity: 'info', title: 'Sample flag', detail: 'Unusual clauses show up here.' }],
        missing: ['Renters insurance requirement'],
      };
      if (lease) lease.analysis = analysis;
      return { analysis };
    }

    case 'gmail': {
      await wait(400);
      if (body.action === 'status') return { connected: true, email: 'mike.landlord@gmail.com' };
      if (body.action === 'start') throw new Error('Gmail connect is disabled in the demo.');
      if (body.action === 'disconnect') return { connected: true };
      if (body.action === 'send') {
        db.email_log.unshift({ id: demoId(), owner_id: DEMO_USER_ID, to_email: body.to, subject: body.subject, kind: 'manual', via: 'gmail', created_at: now() });
        return { sent: true, from: 'mike.landlord@gmail.com' };
      }
      throw new Error('Unknown action');
    }

    case 'rent-reminders': {
      await wait(700);
      const p = db.rent_payments.find((r) => r.id === body.paymentId);
      if (p) {
        p.reminder_sent_at = now();
        db.email_log.unshift({ id: demoId(), owner_id: DEMO_USER_ID, to_email: p.tenant_email, subject: 'Rent reminder', kind: 'rent_reminder', via: 'gmail', created_at: now() });
      }
      return { sent: true, via: 'gmail' };
    }

    case 'stripe-checkout':
      throw new Error('Checkout is turned off in the demo.');

    case 'delete-account':
      throw new Error('Account deletion is turned off in the demo.');

    case 'admin':
      await wait(300);
      return demoAdmin(body);

    default:
      throw new Error('Not available in the demo.');
  }
}

const demoUsers = [
  { id: DEMO_USER_ID, email: DEMO_EMAIL, full_name: 'Mike Demo', role: 'admin', user_type: 'investor', plan: 'pro', created_at: new Date(Date.now() - 200 * 86400000).toISOString() },
  { id: '00000000-0000-4000-8000-000000000901', email: 'alex.investor@example.com', full_name: 'Alex Moreno', role: 'user', user_type: 'investor', plan: 'portfolio', created_at: new Date(Date.now() - 12 * 86400000).toISOString() },
  { id: '00000000-0000-4000-8000-000000000902', email: 'jamie.home@example.com', full_name: 'Jamie Chen', role: 'user', user_type: 'homeowner', plan: 'free', created_at: new Date(Date.now() - 2 * 86400000).toISOString() },
  { id: '00000000-0000-4000-8000-000000000903', email: 'taylor.rentals@example.com', full_name: 'Taylor Brooks', role: 'user', user_type: 'investor', plan: 'pro', created_at: new Date(Date.now() - 40 * 86400000).toISOString() },
];

const notifications = [
  { id: demoId(), type: 'signup', title: 'New sign-up', message: 'jamie.home@example.com', read: false, created_at: new Date(Date.now() - 2 * 86400000).toISOString(), user_id: demoUsers[2].id },
  { id: demoId(), type: 'purchase', title: 'New portfolio subscription', message: 'via app_store', read: false, created_at: new Date(Date.now() - 12 * 86400000).toISOString(), user_id: demoUsers[1].id },
  { id: demoId(), type: 'payment_failed', title: 'Payment failed', message: "taylor.rentals@example.com's renewal failed. Stripe will retry.", read: true, created_at: new Date(Date.now() - 5 * 86400000).toISOString(), user_id: demoUsers[3].id },
];
const audit: { id: string; action: string; details: Record<string, unknown>; created_at: string; target_user_id: string | null }[] = [];

function demoAdmin(body: Record<string, unknown>) {
  switch (body.action) {
    case 'overview':
      return {
        users: demoUsers.length,
        new_users_7d: 1,
        paid_users: 3,
        pro: 2,
        portfolio: 1,
        properties: 11,
        diagnoses_30d: 9,
        overdue_rent: 2,
        unread_notifications: notifications.filter((n) => !n.read).length,
        open_reports: (db.community_reports ?? []).filter((r) => !r.resolved).length,
        posts_7d: (db.community_posts ?? []).length,
      };
    case 'users': {
      const q = String(body.search ?? '').toLowerCase();
      return { users: demoUsers.filter((u) => !q || `${u.email} ${u.full_name}`.toLowerCase().includes(q)) };
    }
    case 'user': {
      const u = demoUsers.find((x) => x.id === body.userId) ?? demoUsers[0];
      return {
        profile: u,
        entitlements: u.plan === 'free' ? [] : [{ id: demoId(), plan: u.plan, source: u.id === DEMO_USER_ID ? 'admin_grant' : 'app_store', expires_at: null, revoked: false }],
        credits: [],
        property_count: u.id === DEMO_USER_ID ? db.properties.length : 3,
        recent_usage: [{ feature: 'diagnosis', created_at: now() }, { feature: 'holly_chat', created_at: now() }],
        purchases: [],
      };
    }
    case 'grant':
    case 'grant_credits':
    case 'revoke_grant':
    case 'set_setting':
      audit.unshift({ id: demoId(), action: String(body.action), details: { ...body, action: undefined }, created_at: now(), target_user_id: (body.userId as string) ?? null });
      if (body.action === 'set_setting') {
        const s = db.platform_settings.find((x) => x.key === body.key);
        if (s) s.value = body.value;
      }
      if (body.action === 'grant') {
        const u = demoUsers.find((x) => x.id === body.userId);
        if (u) u.plan = String(body.plan);
      }
      return { ok: true };
    case 'notifications':
      return { notifications };
    case 'mark_read':
      notifications.forEach((n) => {
        if (body.all || (body.ids as string[] | undefined)?.includes(n.id)) n.read = true;
      });
      return { ok: true };
    case 'settings':
      return { settings: db.platform_settings };
    case 'rent':
      return {
        overdue: [
          { id: demoId(), amount: 1500, due_date: new Date().toISOString().slice(0, 10), owner_email: DEMO_EMAIL, reminder_sent_at: null },
          { id: demoId(), amount: 1800, due_date: new Date(Date.now() - 9 * 86400000).toISOString().slice(0, 10), owner_email: 'taylor.rentals@example.com', reminder_sent_at: now() },
        ],
      };
    case 'audit':
      return { entries: audit };
    case 'reports': {
      return {
        reports: (db.community_reports ?? [])
          .filter((r) => !r.resolved)
          .map((r) => {
            const post = db.community_posts.find((p) => p.id === r.post_id);
            const comment = db.community_comments.find((c) => c.id === r.comment_id);
            const target = post ?? comment;
            const author = db.member_profiles.find((m) => m.user_id === target?.author_id);
            return {
              ...r,
              kind: r.post_id ? 'post' : 'comment',
              text: post ? `${post.title}\n${post.body}` : (comment?.body ?? '(deleted)'),
              author_id: target?.author_id ?? null,
              author_name: author?.display_name ?? null,
              already_removed: Boolean(target?.removed),
            };
          }),
      };
    }
    case 'remove_content': {
      const t = body.postId ? db.community_posts.find((p) => p.id === body.postId) : db.community_comments.find((c) => c.id === body.commentId);
      if (t) t.removed = true;
      db.community_reports.forEach((r) => {
        if (r.post_id === body.postId || r.comment_id === body.commentId) r.resolved = true;
      });
      audit.unshift({ id: demoId(), action: 'remove_content', details: {}, created_at: now(), target_user_id: null });
      return { ok: true };
    }
    case 'dismiss_report': {
      const r = db.community_reports.find((x) => x.id === body.reportId);
      if (r) r.resolved = true;
      return { ok: true };
    }
    case 'suspend_member':
      audit.unshift({ id: demoId(), action: 'suspend_member', details: {}, created_at: now(), target_user_id: (body.userId as string) ?? null });
      return { ok: true };
    default:
      throw new Error('Unknown action');
  }
}
