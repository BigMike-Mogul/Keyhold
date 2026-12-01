// Sample data for demo mode. Dates are relative to today so the app always looks "live".
export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_EMAIL = 'demo@keyhold.app';

let counter = 1000;
export function demoId() {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
}

const today = new Date();
today.setHours(0, 0, 0, 0);

function day(offsetDays: number) {
  const d = new Date(today);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
function monthDay(monthsBack: number, dayOfMonth: number) {
  const d = new Date(today.getFullYear(), today.getMonth() - monthsBack, dayOfMonth);
  return d.toISOString().slice(0, 10);
}
function at(offsetDays: number, hour: number) {
  const d = new Date(today);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

const P1 = '00000000-0000-4000-8000-000000000101';
const P2 = '00000000-0000-4000-8000-000000000102';
const P3 = '00000000-0000-4000-8000-000000000103';
const U1 = '00000000-0000-4000-8000-000000000201';
const U2 = '00000000-0000-4000-8000-000000000202';
const L1 = '00000000-0000-4000-8000-000000000301';
const L2 = '00000000-0000-4000-8000-000000000302';
const L3 = '00000000-0000-4000-8000-000000000303';
const D1 = '00000000-0000-4000-8000-000000000401';
const M1 = '00000000-0000-4000-8000-000000000501';
const M2 = '00000000-0000-4000-8000-000000000502';
const M3 = '00000000-0000-4000-8000-000000000503';
const M4 = '00000000-0000-4000-8000-000000000504';
const CP1 = '00000000-0000-4000-8000-000000000601';
const CP2 = '00000000-0000-4000-8000-000000000602';
const CP3 = '00000000-0000-4000-8000-000000000603';
const CP4 = '00000000-0000-4000-8000-000000000604';

const own = { owner_id: DEMO_USER_ID, created_at: at(-200, 9) };

function transactions() {
  const rows: Record<string, unknown>[] = [];
  for (let m = 5; m >= 0; m--) {
    rows.push(
      { ...own, id: demoId(), property_id: P1, lease_id: L1, unit_id: U1, kind: 'income', category: 'Rent', amount: 1650, date: monthDay(m, 3), description: 'Rent · Unit A · Jordan Ellis', receipt_path: null },
      { ...own, id: demoId(), property_id: P1, lease_id: L2, unit_id: U2, kind: 'income', category: 'Rent', amount: 1500, date: monthDay(m, 5), description: 'Rent · Unit B · Priya Shah', receipt_path: null },
      { ...own, id: demoId(), property_id: P2, lease_id: L3, unit_id: null, kind: 'income', category: 'Rent', amount: 2400, date: monthDay(m, 1), description: 'Rent · Sam Rivera', receipt_path: null },
      { ...own, id: demoId(), property_id: P1, lease_id: null, unit_id: null, kind: 'expense', category: 'Mortgage', amount: 1850, date: monthDay(m, 1), description: 'Mortgage payment', receipt_path: null },
      { ...own, id: demoId(), property_id: P2, lease_id: null, unit_id: null, kind: 'expense', category: 'Mortgage', amount: 1420, date: monthDay(m, 1), description: 'Mortgage payment', receipt_path: null },
      { ...own, id: demoId(), property_id: P3, lease_id: null, unit_id: null, kind: 'expense', category: 'HOA', amount: 380, date: monthDay(m, 10), description: 'HOA dues', receipt_path: null },
    );
  }
  rows.push(
    { ...own, id: demoId(), property_id: P1, lease_id: null, unit_id: U2, kind: 'expense', category: 'Repairs', amount: 285, date: monthDay(1, 18), description: 'Plumber · kitchen sink', receipt_path: null },
    { ...own, id: demoId(), property_id: P2, lease_id: null, unit_id: null, kind: 'expense', category: 'Maintenance', amount: 149, date: monthDay(2, 22), description: 'HVAC tune-up', receipt_path: null },
    { ...own, id: demoId(), property_id: P2, lease_id: null, unit_id: null, kind: 'expense', category: 'Insurance', amount: 1260, date: monthDay(3, 15), description: 'Annual landlord policy', receipt_path: null },
    { ...own, id: demoId(), property_id: P1, lease_id: null, unit_id: null, kind: 'expense', category: 'Property Tax', amount: 2100, date: monthDay(4, 28), description: 'Property tax (half year)', receipt_path: null },
  );
  return rows;
}

export function seedTables(): Record<string, Record<string, unknown>[]> {
  return {
    profiles: [{ id: DEMO_USER_ID, email: DEMO_EMAIL, full_name: 'Mike Demo', user_type: 'investor', role: 'admin', created_at: at(-200, 9) }],
    entitlements: [{ id: demoId(), user_id: DEMO_USER_ID, plan: 'pro', source: 'admin_grant', expires_at: null, revoked: false }],
    properties: [
      { ...own, id: P1, name: 'Maple St Duplex', address: '42 Maple St', city: 'Fairfield', state: 'CT', type: 'multi_family', status: 'occupied', beds: 4, baths: 2, sqft: 2100, purchase_price: 465000, current_value: 540000, mortgage_balance: 338000, monthly_rent: 3150, image_path: null, notes: 'Separate meters for each unit. Roof replaced 2019.' },
      { ...own, id: P2, name: 'Oak Ave House', address: '118 Oak Ave', city: 'Stratford', state: 'CT', type: 'single_family', status: 'occupied', beds: 3, baths: 2, sqft: 1650, purchase_price: 389000, current_value: 425000, mortgage_balance: 291000, monthly_rent: 2400, image_path: null, notes: null },
      { ...own, id: P3, name: 'Harbor View Condo', address: '7 Harbor Rd, Unit 3C', city: 'Norwalk', state: 'CT', type: 'condo', status: 'vacant', beds: 2, baths: 1, sqft: 980, purchase_price: 265000, current_value: 289000, mortgage_balance: 0, monthly_rent: 1950, image_path: null, notes: 'Listed for rent. Fresh paint in living room.' },
    ],
    units: [
      { ...own, id: U1, property_id: P1, label: 'Unit A', beds: 2, baths: 1, monthly_rent: 1650 },
      { ...own, id: U2, property_id: P1, label: 'Unit B', beds: 2, baths: 1, monthly_rent: 1500 },
    ],
    leases: [
      {
        ...own, id: L1, property_id: P1, unit_id: U1, tenant_name: 'Jordan Ellis', tenant_email: 'jordan@example.com', tenant_phone: '203-555-0141',
        start_date: day(-320), end_date: day(45), monthly_rent: 1650, deposit: 1650, status: 'active', rent_due_day: 1, document_path: 'demo/lease.pdf', notes: null,
        analysis: {
          summary: 'A standard 12-month residential lease for Unit A. Rent is $1,650 due on the 1st with a 5-day grace period. The tenant pays electric and gas; the landlord covers water and trash. Pets need written approval.',
          strictness_score: 5,
          strictness_reason: 'Typical, balanced terms. Late fee and entry notice are in line with common practice.',
          key_terms: [
            { label: 'Rent', value: '$1,650 / month, due the 1st' },
            { label: 'Late fee', value: '$75 after 5 days' },
            { label: 'Deposit', value: '$1,650' },
            { label: 'Utilities', value: 'Tenant: electric, gas' },
            { label: 'Entry notice', value: '24 hours' },
            { label: 'Renewal', value: 'Month-to-month unless 60 days notice' },
          ],
          flags: [
            { severity: 'caution', title: 'Repairs under $150 on tenant', detail: 'Tenant pays for any repair under $150. Some states limit shifting repair duties to tenants; make sure this does not cover habitability items.' },
            { severity: 'info', title: 'No smoke detector clause', detail: 'Consider adding who tests and replaces detector batteries.' },
          ],
          missing: ['Renters insurance requirement', 'Lead paint disclosure (required for homes built before 1978)'],
        },
      },
      { ...own, id: L2, property_id: P1, unit_id: U2, tenant_name: 'Priya Shah', tenant_email: 'priya@example.com', tenant_phone: '203-555-0142', start_date: day(-150), end_date: day(215), monthly_rent: 1500, deposit: 1500, status: 'active', rent_due_day: 5, document_path: null, analysis: null, notes: null },
      { ...own, id: L3, property_id: P2, unit_id: null, tenant_name: 'Sam Rivera', tenant_email: 'sam@example.com', tenant_phone: '203-555-0143', start_date: day(-500), end_date: day(130), monthly_rent: 2400, deposit: 2400, status: 'active', rent_due_day: 1, document_path: null, analysis: null, notes: 'Has a small dog (approved).' },
    ],
    transactions: transactions(),
    diagnoses: [
      {
        ...own, id: D1, created_at: at(-3, 10), property_id: P1, title: 'Water stain on ceiling', description: 'Brown stain about a foot wide in Unit A bedroom, appeared after heavy rain. Bathroom is not above it.', image_paths: [],
        category: 'Roofing', severity_score: 4, severity_label: 'Urgent', urgency_window: 'This week',
        summary: 'This is most likely a small roof or flashing leak letting rainwater in. Because it showed up after heavy rain and there is no bathroom above, plumbing is unlikely.',
        detailed_analysis: 'Check the attic above the stain during or right after rain for wet insulation or drips. Common causes are lifted shingles, cracked pipe boots or worn chimney flashing. Left alone, it can rot decking and grow mold within weeks.',
        recommended_actions: ['Look in the attic for wet spots and put a bucket under any drip', 'Photograph the stain to track if it grows', 'Have a roofer inspect flashing and pipe boots', 'Repaint with stain-blocking primer only after the leak is fixed'],
        cost_low: 350, cost_high: 1200, needs_contractor: true, safety_notes: 'If the ceiling sags or feels soft, keep people out of the room; it can give way.',
        diy_option: { viable: false, reason: 'Roof work at height needs a pro.', overview: '', difficulty: 'Hard', materials: [], materials_total: 0, steps: [], hire_cost_estimate: 750 },
        status: 'open',
      },
      {
        ...own, id: demoId(), created_at: at(-20, 15), property_id: P2, title: 'Dripping bathroom faucet', description: 'Hall bath faucet drips every few seconds.', image_paths: [],
        category: 'Plumbing', severity_score: 2, severity_label: 'Minor', urgency_window: 'Within a month',
        summary: 'A worn cartridge or washer. Easy fix that saves water.', detailed_analysis: 'Single-handle faucets usually need a new cartridge.',
        recommended_actions: ['Note the faucet brand', 'Replace the cartridge'], cost_low: 120, cost_high: 250, needs_contractor: false, safety_notes: null,
        diy_option: { viable: true, reason: 'Simple part swap.', overview: 'Shut off water under the sink, pull the handle, swap the cartridge.', difficulty: 'Easy', materials: [{ item: 'Faucet cartridge', cost: 28 }, { item: 'Plumber grease', cost: 6 }], materials_total: 34, steps: ['Turn off the water valves under the sink', 'Pop off the handle cap and unscrew the handle', 'Pull out the old cartridge and take it to the store to match', 'Grease and install the new cartridge, reassemble, turn water on'], hire_cost_estimate: 180 },
        status: 'resolved',
      },
    ],
    scheduled_events: [
      { ...own, id: demoId(), property_id: P1, title: 'Roofer inspection · Maple St', type: 'inspection', starts_at: at(2, 10), status: 'scheduled', notes: null, linked_diagnosis_id: D1, reminder_minutes: 1440 },
      { ...own, id: demoId(), property_id: P2, title: 'Replace HVAC filter · Oak Ave', type: 'maintenance', starts_at: at(4, 9), status: 'scheduled', notes: null, linked_diagnosis_id: null, reminder_minutes: 1440 },
      { ...own, id: demoId(), property_id: P3, title: 'Showing · Harbor View', type: 'appointment', starts_at: at(1, 17), status: 'scheduled', notes: 'Couple relocating for work', linked_diagnosis_id: null, reminder_minutes: 60 },
      { ...own, id: demoId(), property_id: P1, title: 'Test smoke & CO detectors · Maple St', type: 'maintenance', starts_at: at(12, 9), status: 'scheduled', notes: null, linked_diagnosis_id: null, reminder_minutes: 1440 },
      { ...own, id: demoId(), property_id: P1, title: 'Lease ends · Jordan Ellis', type: 'lease', starts_at: at(45, 9), status: 'scheduled', notes: null, linked_diagnosis_id: null, reminder_minutes: 43200 },
      { ...own, id: demoId(), property_id: P2, title: 'Flush water heater · Oak Ave', type: 'maintenance', starts_at: at(-6, 9), status: 'done', notes: null, linked_diagnosis_id: null, reminder_minutes: null },
    ],
    contractors: [
      { id: demoId(), name: 'Sample: Harbor Plumbing Co.', category: 'Plumbing', city: 'Fairfield', state: 'CT', rating: 4.8, review_count: 212, price_level: 2, hourly_rate: 115, services: [{ name: 'Leak repair', low: 150, high: 450 }, { name: 'Water heater install', low: 1200, high: 2600 }], response_time: 'within 2 hours', years_experience: 14, phone: '203-555-0101', email: 'sample-harbor@example.com', licensed_insured: true, offers_emergency: true, badges: ['Top rated'] },
      { id: demoId(), name: 'Sample: BrightLine Electric', category: 'Electrical', city: 'Bridgeport', state: 'CT', rating: 4.7, review_count: 168, price_level: 3, hourly_rate: 135, services: [{ name: 'Outlet repair', low: 120, high: 300 }], response_time: 'same day', years_experience: 11, phone: '203-555-0102', email: 'sample-brightline@example.com', licensed_insured: true, offers_emergency: true, badges: [] },
      { id: demoId(), name: 'Sample: Comfort Air HVAC', category: 'HVAC', city: 'Norwalk', state: 'CT', rating: 4.6, review_count: 301, price_level: 2, hourly_rate: 125, services: [{ name: 'AC tune-up', low: 90, high: 180 }], response_time: 'next day', years_experience: 18, phone: '203-555-0103', email: 'sample-comfortair@example.com', licensed_insured: true, offers_emergency: true, badges: ['Fast response'] },
      { id: demoId(), name: 'Sample: Summit Roofing', category: 'Roofing', city: 'Stamford', state: 'CT', rating: 4.5, review_count: 94, price_level: 3, hourly_rate: null, services: [{ name: 'Shingle repair', low: 350, high: 1200 }, { name: 'Flashing repair', low: 300, high: 900 }], response_time: 'within 2 days', years_experience: 20, phone: '203-555-0104', email: 'sample-summit@example.com', licensed_insured: true, offers_emergency: false, badges: [] },
      { id: demoId(), name: 'Sample: Fix-It Fred Handyman', category: 'Handyman', city: 'Fairfield', state: 'CT', rating: 4.9, review_count: 88, price_level: 1, hourly_rate: 70, services: [{ name: 'Drywall patch', low: 120, high: 350 }], response_time: 'within a day', years_experience: 9, phone: '203-555-0105', email: 'sample-fixitfred@example.com', licensed_insured: true, offers_emergency: false, badges: ['Best value'] },
    ],
    chat_messages: [
      { ...own, id: demoId(), role: 'user', content: 'Which leases end soon?', created_at: at(-1, 20) },
      { ...own, id: demoId(), role: 'assistant', content: "Jordan Ellis's lease on Unit A at Maple St Duplex ends in 45 days. Since renewals need 60 days notice under that lease, it's worth reaching out this week about renewing or raising rent. Your other two leases run past 4 months.", created_at: at(-1, 20) },
    ],
    device_push_tokens: [],
    rent_payments: [],
    email_log: [
      { id: demoId(), owner_id: DEMO_USER_ID, to_email: 'priya@example.com', subject: 'Rent reminder', kind: 'rent_reminder', via: 'gmail', created_at: at(-25, 11) },
    ],
    usage_events: [{ id: demoId(), user_id: DEMO_USER_ID, feature: 'diagnosis', created_at: at(-3, 10) }],
    credit_grants: [],
    member_profiles: [
      { user_id: DEMO_USER_ID, display_name: 'Mike L.', member_type: 'investor', company: null, trade: null, city: 'Fairfield', state: 'CT', bio: '3 rentals in Fairfield County, always looking for good contractors.', website: null, phone: null, created_at: at(-60, 9) },
      { user_id: M1, display_name: 'Dana Ortiz', member_type: 'contractor', company: 'Sample: Ortiz Roofing & Gutters', trade: 'Roofing', city: 'Bridgeport', state: 'CT', bio: 'Licensed and insured roofer, 12 years. Small repairs welcome, landlord discounts.', website: 'example.com', phone: '203-555-0150', created_at: at(-120, 9) },
      { user_id: M2, display_name: 'Chris Patel', member_type: 'lender', company: 'Sample: Shoreline Home Loans', trade: 'DSCR and FHA loans', city: 'Stamford', state: 'CT', bio: 'I help investors finance 1–4 unit rentals, including DSCR loans.', website: 'example.com', phone: '203-555-0151', created_at: at(-90, 9) },
      { user_id: M3, display_name: 'Jess W.', member_type: 'investor', company: null, trade: null, city: 'Norwalk', state: 'CT', bio: 'Two duplexes, first-time landlord.', website: null, phone: null, created_at: at(-30, 9) },
      { user_id: M4, display_name: 'Rob Nguyen', member_type: 'agent', company: 'Sample: Harbor Realty', trade: 'Multifamily', city: 'New Haven', state: 'CT', bio: 'Agent focused on 2–4 family investment properties.', website: 'example.com', phone: '203-555-0152', created_at: at(-200, 9) },
    ],
    community_posts: [
      { id: CP1, author_id: M3, kind: 'looking_for', topic: 'contractors', title: 'Need a roofer for a small leak in Norwalk', body: 'Water stain showed up after the last storm on a 2-family. Looking for someone reliable who does small repairs and won\'t push a full replacement. Who have you used?', city: 'Norwalk', state: 'CT', comment_count: 2, helpful_count: 4, removed: false, created_at: at(-1, 14) },
      { id: CP2, author_id: M2, kind: 'offering', topic: 'lenders', title: 'DSCR loans for 1–4 unit rentals', body: 'If your rentals cash flow, you may qualify based on the property\'s income instead of your W-2. Happy to answer questions here, no pressure.', city: 'Stamford', state: 'CT', comment_count: 1, helpful_count: 7, removed: false, created_at: at(-3, 10) },
      { id: CP3, author_id: M4, kind: 'discussion', topic: 'agents', title: 'What are cap rates looking like for duplexes this year?', body: 'Seeing a lot of listings around 5.5–6.5% in Fairfield County. What are you all seeing on deals that actually close?', city: null, state: 'CT', comment_count: 1, helpful_count: 2, removed: false, created_at: at(-5, 16) },
      { id: CP4, author_id: M1, kind: 'offering', topic: 'contractors', title: 'Gutter cleaning and roof checks before winter', body: 'Booking fall gutter cleanings now. Free roof check with every cleaning. Fairfield and New Haven counties.', city: 'Bridgeport', state: 'CT', comment_count: 0, helpful_count: 3, removed: false, created_at: at(-8, 9) },
    ],
    community_comments: [
      { id: demoId(), post_id: CP1, author_id: M1, body: 'I do small roof repairs all the time. Usually it\'s a cracked pipe boot or lifted shingles. My number is on my profile.', removed: false, created_at: at(-1, 15) },
      { id: demoId(), post_id: CP1, author_id: DEMO_USER_ID, body: 'Dana fixed flashing on my duplex last spring. Fair price and showed up when promised.', removed: false, created_at: at(-1, 18) },
      { id: demoId(), post_id: CP2, author_id: M3, body: 'Do DSCR loans work for a first rental if I have no landlord history?', removed: false, created_at: at(-2, 11) },
      { id: demoId(), post_id: CP3, author_id: DEMO_USER_ID, body: 'Closer to 6.5–7% on the ones that need some work.', removed: false, created_at: at(-4, 9) },
    ],
    community_helpful: [{ post_id: CP2, user_id: DEMO_USER_ID, created_at: at(-2, 9) }],
    community_blocks: [],
    community_reports: [{ id: demoId(), reporter_id: M3, post_id: CP4, comment_id: null, reason: 'spam', details: null, resolved: false, created_at: at(-1, 12) }],
    platform_settings: [
      { key: 'web_checkout_ios', value: false, label: 'Show "subscribe on our website" link on iOS (US storefront)', is_public: true },
      { key: 'free_monthly_diagnoses', value: 3, label: 'Free plan: AI diagnoses per month', is_public: false },
      { key: 'rent_reminder_days_overdue', value: 3, label: 'Send automatic tenant reminders this many days after rent is due', is_public: false },
    ],
  };
}

export const DEMO_IDS = { P1, P2, P3, L1, L2, L3, U1, U2 };
