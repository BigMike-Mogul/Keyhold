export type PropertyType =
  | 'single_family'
  | 'condo'
  | 'multi_family'
  | 'townhouse'
  | 'apartment'
  | 'land'
  | 'commercial';

export type Property = {
  id: string;
  owner_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  type: PropertyType;
  status: 'occupied' | 'vacant' | 'renovating' | 'for_sale';
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  purchase_price: number | null;
  current_value: number | null;
  mortgage_balance: number | null;
  monthly_rent: number | null;
  image_path: string | null;
  notes: string | null;
  created_at: string;
};

export type Unit = {
  id: string;
  property_id: string;
  label: string;
  beds: number | null;
  baths: number | null;
  monthly_rent: number | null;
};

export type LeaseStatus = 'active' | 'ending_soon' | 'expired' | 'renewal_offered';

export type LeaseAnalysis = {
  summary: string;
  strictness_score: number;
  strictness_reason: string;
  key_terms: { label: string; value: string }[];
  flags: { severity: 'info' | 'caution' | 'warning'; title: string; detail: string }[];
  missing: string[];
};

export type Lease = {
  id: string;
  property_id: string;
  unit_id: string | null;
  tenant_name: string;
  tenant_email: string | null;
  tenant_phone: string | null;
  start_date: string | null;
  end_date: string | null;
  monthly_rent: number | null;
  deposit: number | null;
  status: LeaseStatus;
  rent_due_day: number;
  document_path: string | null;
  analysis: LeaseAnalysis | null;
  notes: string | null;
  created_at: string;
};

export const TRANSACTION_CATEGORIES = [
  'Rent',
  'Maintenance',
  'Utilities',
  'Repairs',
  'Inspection',
  'HOA',
  'Insurance',
  'Property Tax',
  'Mortgage',
  'Management Fee',
  'Other',
] as const;
export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number];

export type Transaction = {
  id: string;
  property_id: string;
  lease_id: string | null;
  unit_id: string | null;
  kind: 'income' | 'expense';
  category: TransactionCategory;
  amount: number;
  date: string;
  description: string | null;
  receipt_path: string | null;
  created_at: string;
};

export type DiyOption = {
  viable: boolean;
  reason: string;
  overview: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  materials: { item: string; cost: number }[];
  materials_total: number;
  steps: string[];
  hire_cost_estimate: number;
};

export type DiagnosisStatus = 'open' | 'monitoring' | 'repair_scheduled' | 'resolved';

export type Diagnosis = {
  id: string;
  property_id: string | null;
  title: string;
  description: string | null;
  image_paths: string[];
  category: string | null;
  severity_score: number | null;
  severity_label: string | null;
  urgency_window: string | null;
  summary: string | null;
  detailed_analysis: string | null;
  recommended_actions: string[] | null;
  cost_low: number | null;
  cost_high: number | null;
  needs_contractor: boolean | null;
  safety_notes: string | null;
  diy_option: DiyOption | null;
  status: DiagnosisStatus;
  created_at: string;
};

export type EventType = 'maintenance' | 'inspection' | 'rent_due' | 'lease' | 'appointment' | 'other';

export type ScheduledEvent = {
  id: string;
  property_id: string | null;
  title: string;
  type: EventType;
  starts_at: string;
  status: 'scheduled' | 'done' | 'canceled';
  notes: string | null;
  linked_diagnosis_id: string | null;
  reminder_minutes: number | null;
  created_at: string;
};

export type Contractor = {
  id: string;
  name: string;
  category: string;
  city: string | null;
  state: string | null;
  rating: number | null;
  review_count: number | null;
  price_level: number | null;
  hourly_rate: number | null;
  services: { name: string; low: number; high: number }[] | null;
  response_time: string | null;
  years_experience: number | null;
  phone: string | null;
  email: string | null;
  licensed_insured: boolean;
  offers_emergency: boolean;
  badges: string[];
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
};

export type Plan = 'free' | 'pro' | 'portfolio';

export type PlanInfo = {
  plan: Plan;
  max_properties: number;
  monthly_diagnoses: number;
  lease_analysis: boolean;
  rent_collection: boolean;
  diagnoses_used: number;
  bonus_diagnoses: number;
  properties_used: number;
  is_admin: boolean;
};

export type RentStatus = 'pending' | 'paid' | 'overdue';

export type RentPayment = {
  id: string;
  property_id: string;
  lease_id: string;
  unit_id: string | null;
  tenant_name: string;
  tenant_email: string | null;
  amount: number;
  period: string;
  due_date: string;
  status: RentStatus;
  paid_date: string | null;
  paid_transaction_id: string | null;
  reminder_sent_at: string | null;
  notes: string | null;
};

export type EmailLog = {
  id: string;
  to_email: string;
  subject: string;
  kind: 'rent_reminder' | 'manual';
  via: 'gmail' | 'system';
  created_at: string;
};

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  user_type: 'investor' | 'homeowner';
  role: 'user' | 'admin';
};
