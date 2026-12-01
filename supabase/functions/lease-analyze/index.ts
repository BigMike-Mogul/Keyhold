// Holly's lease review: extract terms, flag unusual clauses, score strictness.
import { structured, type ContentBlock } from '../_shared/claude.ts';
import { getPlan, getUser, HttpError, json, loadOwnedFile, rateLimit, recordUsage, serve } from '../_shared/util.ts';

const SYSTEM = `You are Holly, a residential lease expert helping a US landlord or homeowner understand a lease.

Read the lease and:
1. Write a plain-English summary (3-5 sentences).
2. Pull out key terms: rent, due date, term dates, deposit, late fees, pets, utilities, maintenance responsibilities, renewal, early termination, subletting, entry notice.
3. Flag unusual, one-sided, risky or possibly unenforceable clauses, with a short explanation.
4. List important things that are missing.
5. Give a "strictness score" from 1 (very tenant-friendly / loose) to 10 (very strict / landlord-heavy).

Calibrate to real-world practice. Customary terms are NOT red flags: non-refundable application or cleaning fees, standard late fees (around 5% or a modest flat fee after a grace period), one month's deposit, 24-hour entry notice, tenant responsible for minor repairs they cause, renters insurance requirements. Reserve "warning" for things that are genuinely risky or likely unlawful in many states (e.g. waiving the landlord's duty to keep the unit habitable, no notice before entry, deposits far above common legal caps).
You are not a lawyer; be clear and practical.`;

const SCHEMA = {
  type: 'object',
  required: ['summary', 'strictness_score', 'strictness_reason', 'key_terms', 'flags', 'missing'],
  properties: {
    summary: { type: 'string' },
    strictness_score: { type: 'integer', minimum: 1, maximum: 10 },
    strictness_reason: { type: 'string' },
    key_terms: {
      type: 'array',
      items: { type: 'object', required: ['label', 'value'], properties: { label: { type: 'string' }, value: { type: 'string' } } },
    },
    flags: {
      type: 'array',
      items: {
        type: 'object',
        required: ['severity', 'title', 'detail'],
        properties: {
          severity: { type: 'string', enum: ['info', 'caution', 'warning'] },
          title: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
    missing: { type: 'array', items: { type: 'string' } },
  },
};

serve(async (req) => {
  const { user, db } = await getUser(req);
  const body = await req.json().catch(() => ({}));
  if (typeof body.leaseId !== 'string') throw new HttpError(400, 'leaseId is required.');

  const plan = await getPlan(user.id);
  if (!plan.lease_analysis) throw new HttpError(402, 'Lease reviews are part of Pro and Portfolio. Upgrade to unlock them.');
  await rateLimit(user.id, 'lease_analysis', 5, 300);

  // RLS makes sure this only returns the caller's own lease.
  const { data: lease } = await db.from('leases').select('id,document_path').eq('id', body.leaseId).single();
  if (!lease) throw new HttpError(404, 'Lease not found.');
  if (!lease.document_path) throw new HttpError(400, 'Upload the lease document first.');

  const file = await loadOwnedFile(user.id, lease.document_path);
  const doc: ContentBlock =
    file.mediaType === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.base64 } }
      : { type: 'image', source: { type: 'base64', media_type: file.mediaType, data: file.base64 } };

  const analysis = await structured({
    system: SYSTEM,
    messages: [{ role: 'user', content: [doc, { type: 'text', text: 'Review this lease.' }] }],
    toolName: 'save_lease_review',
    description: 'Save the structured lease review.',
    schema: SCHEMA,
    maxTokens: 5000,
  });

  const { error } = await db.from('leases').update({ analysis }).eq('id', lease.id);
  if (error) throw new HttpError(400, error.message);
  await recordUsage(user.id, 'lease_analysis');
  return json({ analysis });
});
