// Shared helpers for Keyhold edge functions (Deno).
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

/** Wrap a handler with CORS, JSON errors and no secret leakage in logs. */
export function serve(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error('Unhandled error:', e instanceof Error ? e.message : 'unknown');
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  });
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Admin client: bypasses RLS. Only use for things the user must not control (plans, usage, deletion). */
export const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/** Authenticate the caller and return a client that acts AS them (RLS applies). */
export async function getUser(req: Request): Promise<{ user: User; db: SupabaseClient }> {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Please sign in again.');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Please sign in again.');
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  return { user: data.user, db };
}

export type PlanLimits = {
  plan: 'free' | 'pro' | 'portfolio';
  max_properties: number;
  monthly_diagnoses: number;
  lease_analysis: boolean;
  rent_collection: boolean;
};

export async function getPlan(userId: string): Promise<PlanLimits> {
  const { data: plan, error } = await admin.rpc('current_plan', { uid: userId });
  if (error) throw error;
  const { data: limits, error: e2 } = await admin.rpc('plan_limits', { p: plan });
  if (e2) throw e2;
  return { plan, ...(limits as Omit<PlanLimits, 'plan'>[])[0] };
}

export async function usageThisMonth(userId: string, feature: string) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { count, error } = await admin
    .from('usage_events')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('feature', feature)
    .gte('created_at', start.toISOString());
  if (error) throw error;
  return count ?? 0;
}

export async function recordUsage(userId: string, feature: string) {
  await admin.from('usage_events').insert({ user_id: userId, feature });
}

/** Simple per-user rate limit using the usage table: max `limit` calls in `windowSeconds`. */
export async function rateLimit(userId: string, feature: string, limit: number, windowSeconds: number) {
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
  const { count } = await admin
    .from('usage_events')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('feature', feature)
    .gte('created_at', since);
  if ((count ?? 0) >= limit) throw new HttpError(429, 'Slow down a little. Try again in a minute.');
}

export function str(value: unknown, max: number, field: string, required = false): string {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${field} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`);
  return trimmed;
}

const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Download a private file the user owns and return base64 + media type. */
export async function loadOwnedFile(userId: string, path: string) {
  if (typeof path !== 'string' || !path.startsWith(`${userId}/`) || path.includes('..')) {
    throw new HttpError(403, 'You can only use your own files.');
  }
  const { data, error } = await admin.storage.from('uploads').download(path);
  if (error || !data) throw new HttpError(404, 'File not found.');
  if (data.size > MAX_FILE_BYTES) throw new HttpError(413, 'That file is too large to analyze.');
  const bytes = new Uint8Array(await data.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const lower = path.toLowerCase();
  const mediaType = lower.endsWith('.pdf') ? 'application/pdf' : lower.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return { base64: btoa(binary), mediaType };
}
