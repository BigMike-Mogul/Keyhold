// AI maintenance diagnosis: photos + description -> structured, realistic assessment.
import { structured, type ContentBlock } from '../_shared/claude.ts';
import { admin, getPlan, getUser, HttpError, json, loadOwnedFile, rateLimit, recordUsage, serve, str, usageThisMonth } from '../_shared/util.ts';

const CATEGORIES = ['Plumbing', 'Electrical', 'HVAC', 'Roofing', 'Handyman', 'Appliance', 'Pest Control', 'General Contractor'];

const SYSTEM = `You are Holly, Keyhold's home maintenance expert. You assess home and rental property problems the way an experienced, licensed contractor and home inspector would.

Calibrate severity to real professional standards:
- 5 Emergency: active water intrusion or flooding, gas smell, sparking/burning smell/hot outlets, exposed live wiring, structural movement (sagging beams, new large cracks with displacement), no heat in freezing weather, sewage backup, carbon monoxide concerns. Fix within hours.
- 4 Urgent: active slow leaks, roof damage letting water in when it rains, failing water heater, breaker that keeps tripping, signs of mold spreading. Fix within days.
- 3 Moderate: issues that will get worse or more expensive if ignored (dripping fixtures, worn caulk, minor roof wear, small drywall water stains that are dry). Fix within weeks.
- 2 Minor: cosmetic or small functional issues. Fix within months.
- 1 Cosmetic: purely cosmetic.
Do not exaggerate. Do not downplay real safety hazards. If photos are unclear, say what you'd need to see.

Cost estimates are typical US ranges for a professional repair (labor + materials). Offer a DIY option only when the job is genuinely safe for a reasonably handy owner: never for gas, main electrical panel work, structural work, roofing at height, or anything requiring a permit.

Category must be exactly one of: ${CATEGORIES.join(', ')}.`;

const SCHEMA = {
  type: 'object',
  required: ['category', 'severity_score', 'severity_label', 'urgency_window', 'summary', 'detailed_analysis', 'recommended_actions', 'cost_low', 'cost_high', 'needs_contractor', 'safety_notes', 'diy_option'],
  properties: {
    category: { type: 'string', enum: CATEGORIES },
    severity_score: { type: 'integer', minimum: 1, maximum: 5 },
    severity_label: { type: 'string', enum: ['Cosmetic', 'Minor', 'Moderate', 'Urgent', 'Emergency'] },
    urgency_window: { type: 'string', description: 'Short, e.g. "Within 24 hours", "This week", "Within 1-2 months"' },
    summary: { type: 'string', description: '2-3 plain-English sentences: what this most likely is and why.' },
    detailed_analysis: { type: 'string', description: 'Likely causes, what to check, what happens if ignored.' },
    recommended_actions: { type: 'array', items: { type: 'string' }, maxItems: 6 },
    cost_low: { type: 'number' },
    cost_high: { type: 'number' },
    needs_contractor: { type: 'boolean' },
    safety_notes: { type: 'string', description: 'Safety warnings, or empty string if none.' },
    diy_option: {
      type: 'object',
      required: ['viable', 'reason', 'overview', 'difficulty', 'materials', 'materials_total', 'steps', 'hire_cost_estimate'],
      properties: {
        viable: { type: 'boolean' },
        reason: { type: 'string' },
        overview: { type: 'string' },
        difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Hard'] },
        materials: { type: 'array', items: { type: 'object', required: ['item', 'cost'], properties: { item: { type: 'string' }, cost: { type: 'number' } } } },
        materials_total: { type: 'number' },
        steps: { type: 'array', items: { type: 'string' } },
        hire_cost_estimate: { type: 'number' },
      },
    },
  },
};

type Result = {
  category: string;
  severity_score: number;
  severity_label: string;
  urgency_window: string;
  summary: string;
  detailed_analysis: string;
  recommended_actions: string[];
  cost_low: number;
  cost_high: number;
  needs_contractor: boolean;
  safety_notes: string;
  diy_option: Record<string, unknown>;
};

serve(async (req) => {
  const { user, db } = await getUser(req);
  const body = await req.json().catch(() => ({}));

  const title = str(body.title, 120, 'Title', true);
  const description = str(body.description, 2000, 'Description');
  const imagePaths: string[] = Array.isArray(body.imagePaths) ? body.imagePaths.slice(0, 4) : [];
  const propertyId = typeof body.propertyId === 'string' ? body.propertyId : null;

  // Plan limit (server-side, the app can't skip this).
  const plan = await getPlan(user.id);
  const used = await usageThisMonth(user.id, 'diagnosis');
  const overMonthly = used >= plan.monthly_diagnoses;
  if (overMonthly) {
    // Out of monthly diagnoses: check for bonus credits from a credit pack (used only if the diagnosis succeeds).
    const { data: credits } = await admin.from('credit_grants').select('credits_remaining').eq('user_id', user.id).eq('feature', 'diagnosis').eq('revoked', false).gt('credits_remaining', 0).limit(1);
    if (!credits?.length) {
      throw new HttpError(402, `You've used all ${plan.monthly_diagnoses} diagnoses for this month. Upgrade or buy extra diagnoses.`);
    }
  }
  await rateLimit(user.id, 'diagnosis', 5, 60);

  let propertyContext = '';
  if (propertyId) {
    const { data: property } = await db.from('properties').select('name,type,city,state').eq('id', propertyId).single();
    if (!property) throw new HttpError(404, 'Property not found.');
    propertyContext = `Property: ${property.type.replace('_', ' ')} in ${[property.city, property.state].filter(Boolean).join(', ') || 'the US'}.`;
  }

  const content: ContentBlock[] = [];
  for (const path of imagePaths) {
    const file = await loadOwnedFile(user.id, path);
    content.push({ type: 'image', source: { type: 'base64', media_type: file.mediaType, data: file.base64 } });
  }
  content.push({
    type: 'text',
    text: `${propertyContext}\nIssue title: ${title}\nOwner's description: ${description || '(none, use the photos)'}\n\nDiagnose this issue.`,
  });

  const result = await structured<Result>({
    system: SYSTEM,
    messages: [{ role: 'user', content }],
    toolName: 'save_diagnosis',
    description: 'Save the structured diagnosis of the home issue.',
    schema: SCHEMA,
  });

  const score = Math.min(5, Math.max(1, Math.round(result.severity_score)));
  const { data: diagnosis, error } = await db
    .from('diagnoses')
    .insert({
      owner_id: user.id,
      property_id: propertyId,
      title,
      description,
      image_paths: imagePaths,
      category: result.category,
      severity_score: score,
      severity_label: result.severity_label,
      urgency_window: result.urgency_window,
      summary: result.summary,
      detailed_analysis: result.detailed_analysis,
      recommended_actions: result.recommended_actions,
      cost_low: result.cost_low,
      cost_high: result.cost_high,
      needs_contractor: result.needs_contractor,
      safety_notes: result.safety_notes || null,
      diy_option: result.diy_option,
    })
    .select()
    .single();
  if (error) throw new HttpError(400, error.message);

  if (overMonthly) await admin.rpc('consume_credit', { uid: user.id, feat: 'diagnosis' });
  await recordUsage(user.id, 'diagnosis');
  return json({ diagnosis });
});
