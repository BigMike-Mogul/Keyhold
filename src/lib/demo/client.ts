// An in-memory stand-in for the Supabase client, used only in demo mode.
// It supports the small part of the query API the app uses, so every screen works with sample data
// and no backend. Nothing here is used in a real build.
import { DEMO_EMAIL, DEMO_USER_ID, demoId } from './data';
import { demoFunction } from './functions';
import { db } from './store';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null; count?: number | null };

const files = new Map<string, string>(); // storage path -> local uri

const now = () => new Date().toISOString();

function cmp(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return String(a) < String(b) ? -1 : 1;
}

function likeToRegex(pattern: string) {
  const esc = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${esc}$`, 'i');
}

class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitN: number | null = null;
  private rangeFrom = 0;
  private mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: Row | Row[] | null = null;
  private singleMode: 'one' | 'maybe' | null = null;
  private countOnly = false;
  private wantCount = false;
  private returning = false;
  private conflict: string[] = [];

  constructor(private table: string) {
    db[table] ??= [];
  }

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.mode !== 'select') this.returning = true;
    if (opts?.head) this.countOnly = true;
    if (opts?.count) this.wantCount = true;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.mode = 'insert';
    this.payload = rows;
    return this;
  }
  upsert(rows: Row | Row[], opts?: { onConflict?: string }) {
    this.mode = 'upsert';
    this.payload = rows;
    this.conflict = (opts?.onConflict ?? 'id').split(',').map((s) => s.trim());
    return this;
  }
  update(patch: Row) {
    this.mode = 'update';
    this.payload = patch;
    return this;
  }
  delete() {
    this.mode = 'delete';
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  neq(col: string, v: unknown) {
    this.filters.push((r) => r[col] !== v);
    return this;
  }
  gt(col: string, v: unknown) {
    this.filters.push((r) => cmp(r[col], v) > 0 && r[col] != null);
    return this;
  }
  gte(col: string, v: unknown) {
    this.filters.push((r) => r[col] != null && cmp(r[col], v) >= 0);
    return this;
  }
  lt(col: string, v: unknown) {
    this.filters.push((r) => r[col] != null && cmp(r[col], v) < 0);
    return this;
  }
  lte(col: string, v: unknown) {
    this.filters.push((r) => r[col] != null && cmp(r[col], v) <= 0);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[col]));
    return this;
  }
  is(col: string, v: unknown) {
    this.filters.push((r) => (r[col] ?? null) === v);
    return this;
  }
  ilike(col: string, pattern: string) {
    const re = likeToRegex(pattern);
    this.filters.push((r) => re.test(String(r[col] ?? '')));
    return this;
  }
  or(expr: string) {
    const parts = expr.split(',').map((p) => {
      const [col, op, ...rest] = p.split('.');
      const val = rest.join('.');
      if (op === 'ilike') {
        const re = likeToRegex(val);
        return (r: Row) => re.test(String(r[col] ?? ''));
      }
      if (op === 'is' && val === 'null') return (r: Row) => r[col] == null;
      if (op === 'lt') return (r: Row) => r[col] != null && cmp(r[col], val) < 0;
      return () => false;
    });
    this.filters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending ?? true });
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  range(from: number, to: number) {
    this.rangeFrom = from;
    this.limitN = to - from + 1;
    return this;
  }
  maybeSingle() {
    this.singleMode = 'maybe';
    return this;
  }
  single() {
    this.singleMode = 'one';
    return this;
  }

  private matching() {
    let rows = db[this.table];
    // Mirror the database rules: hide removed posts/comments and anything from members you blocked.
    if (this.mode === 'select' && ['community_posts', 'community_comments', 'member_profiles'].includes(this.table)) {
      const blocked = new Set((db.community_blocks ?? []).map((b) => b.blocked_id));
      rows = rows.filter((r) => !r.removed && !blocked.has(r.author_id ?? r.user_id));
    }
    return rows.filter((r) => this.filters.every((f) => f(r)));
  }

  private run(): Result {
    const rows = db[this.table];
    let out: Row[] = [];
    if (this.mode === 'insert' || this.mode === 'upsert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      for (const item of list) {
        if (this.mode === 'upsert') {
          const existing = rows.find((r) => this.conflict.every((c) => r[c] === item[c]));
          if (existing) {
            Object.assign(existing, item);
            out.push(existing);
            continue;
          }
        }
        const row: Row = { id: demoId(), created_at: now(), owner_id: DEMO_USER_ID, ...item };
        rows.push(row);
        out.push(row);
      }
    } else if (this.mode === 'update') {
      out = this.matching();
      out.forEach((r) => Object.assign(r, this.payload));
    } else if (this.mode === 'delete') {
      out = this.matching();
      db[this.table] = rows.filter((r) => !out.includes(r));
      cascadeDelete(this.table, out);
    } else {
      out = this.matching();
    }

    if (this.mode === 'select') {
      for (const o of [...this.orders].reverse()) {
        out = [...out].sort((a, b) => (o.asc ? 1 : -1) * cmp(a[o.col], b[o.col]));
      }
      const total = out.length;
      if (this.limitN !== null) out = out.slice(this.rangeFrom, this.rangeFrom + this.limitN);
      if (this.countOnly) return { data: null, error: null, count: total };
      if (this.wantCount) return { data: out, error: null, count: total };
    }

    if (this.mode !== 'select') syncCommunityCounts(this.table);
    if (this.mode !== 'select' && !this.returning && !this.singleMode) return { data: null, error: null };
    if (this.singleMode === 'one') {
      if (!out[0]) return { data: null, error: { message: 'Not found' } };
      return { data: { ...out[0] }, error: null };
    }
    if (this.singleMode === 'maybe') return { data: out[0] ? { ...out[0] } : null, error: null };
    return { data: out.map((r) => ({ ...r })), error: null };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<Result>((resolve) => setTimeout(() => resolve(this.run()), 120)).then(ok, fail);
  }
}

function syncCommunityCounts(table: string) {
  if (table === 'community_posts') {
    for (const p of db.community_posts ?? []) {
      p.author_id ??= DEMO_USER_ID;
      p.comment_count ??= 0;
      p.helpful_count ??= 0;
      p.removed ??= false;
    }
  }
  if (table !== 'community_comments' && table !== 'community_helpful') return;
  for (const p of db.community_posts ?? []) {
    p.comment_count = (db.community_comments ?? []).filter((c) => c.post_id === p.id && !c.removed).length;
    p.helpful_count = (db.community_helpful ?? []).filter((h) => h.post_id === p.id).length;
  }
}

function cascadeDelete(table: string, removed: Row[]) {
  const ids = removed.map((r) => r.id);
  const children: Record<string, string[]> = {
    properties: ['units', 'leases', 'transactions', 'diagnoses', 'scheduled_events', 'rent_payments'],
    leases: ['rent_payments'],
    community_posts: ['community_comments', 'community_helpful'],
  };
  for (const child of children[table] ?? []) {
    const key = table === 'properties' ? 'property_id' : table === 'leases' ? 'lease_id' : 'post_id';
    db[child] = (db[child] ?? []).filter((r) => !ids.includes(r[key]));
  }
}

// ---------- RPCs ----------
function period(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function rpc(name: string, args: Record<string, unknown> = {}): Result {
  switch (name) {
    case 'my_plan': {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      return {
        data: {
          plan: 'pro',
          max_properties: 10,
          monthly_diagnoses: 30,
          lease_analysis: true,
          rent_collection: true,
          diagnoses_used: db.usage_events.filter((u) => u.feature === 'diagnosis' && String(u.created_at) >= monthStart.toISOString()).length,
          bonus_diagnoses: 0,
          properties_used: db.properties.length,
          is_admin: true,
        },
        error: null,
      };
    }
    case 'generate_rent_charges': {
      const per = (args.for_period as string) || period();
      // Sample history: also fill in last month so there's an overdue payment to show.
      const prev = period(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
      if (per !== prev && !db.rent_payments.some((p) => p.period === prev)) rpc('generate_rent_charges', { for_period: prev });
      const [y, m] = per.split('-').map(Number);
      const start = new Date(y, m - 1, 1).toISOString().slice(0, 10);
      const end = new Date(y, m, 0).toISOString().slice(0, 10);
      const todayStr = new Date().toISOString().slice(0, 10);
      let created = 0;
      for (const l of db.leases) {
        if (!l.monthly_rent || l.status === 'expired') continue;
        if (l.start_date && String(l.start_date) > end) continue;
        if (l.end_date && String(l.end_date) < start) continue;
        if (db.rent_payments.some((p) => p.lease_id === l.id && p.period === per)) continue;
        const due = new Date(y, m - 1, Number(l.rent_due_day ?? 1)).toISOString().slice(0, 10);
        // Sample history: everything paid on time except Priya's rent last month.
        const isPast = per < period();
        const isThisMonth = per === period();
        const lateOne = l.tenant_name === 'Priya Shah' && per === prev;
        const paid = (isPast && !lateOne) || (isThisMonth && due <= todayStr);
        db.rent_payments.push({
          id: demoId(),
          owner_id: DEMO_USER_ID,
          property_id: l.property_id,
          lease_id: l.id,
          unit_id: l.unit_id,
          tenant_name: l.tenant_name,
          tenant_email: l.tenant_email,
          amount: l.monthly_rent,
          period: per,
          due_date: due,
          status: paid ? 'paid' : due < todayStr ? 'overdue' : 'pending',
          paid_date: paid ? due : null,
          paid_transaction_id: null,
          reminder_sent_at: null,
          notes: null,
          created_at: now(),
        });
        created++;
      }
      return { data: created, error: null };
    }
    case 'mark_rent_paid': {
      const p = db.rent_payments.find((r) => r.id === args.payment_id);
      if (!p) return { data: null, error: { message: 'not found' } };
      if (p.status !== 'paid') {
        const tx = { id: demoId(), owner_id: DEMO_USER_ID, property_id: p.property_id, lease_id: p.lease_id, unit_id: p.unit_id, kind: 'income', category: 'Rent', amount: p.amount, date: new Date().toISOString().slice(0, 10), description: `Rent ${p.period} · ${p.tenant_name}`, receipt_path: null, created_at: now() };
        db.transactions.push(tx);
        Object.assign(p, { status: 'paid', paid_date: tx.date, paid_transaction_id: tx.id });
      }
      return { data: { ...p }, error: null };
    }
    case 'mark_rent_unpaid': {
      const p = db.rent_payments.find((r) => r.id === args.payment_id);
      if (!p) return { data: null, error: { message: 'not found' } };
      db.transactions = db.transactions.filter((t) => t.id !== p.paid_transaction_id);
      Object.assign(p, { status: String(p.due_date) < new Date().toISOString().slice(0, 10) ? 'overdue' : 'pending', paid_date: null, paid_transaction_id: null });
      return { data: { ...p }, error: null };
    }
    default:
      return { data: null, error: null };
  }
}

// ---------- Auth ----------
type Listener = (event: string, session: unknown) => void;
const listeners = new Set<Listener>();
let session: unknown = null;

function makeSession() {
  return {
    access_token: 'demo',
    refresh_token: 'demo',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: DEMO_USER_ID, email: DEMO_EMAIL, app_metadata: {}, user_metadata: { full_name: 'Mike Demo' }, aud: 'authenticated', created_at: now() },
  };
}

function setSession(next: unknown, event: string) {
  session = next;
  listeners.forEach((l) => l(event, session));
}

const auth = {
  getSession: async () => ({ data: { session }, error: null }),
  onAuthStateChange: (cb: Listener) => {
    listeners.add(cb);
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },
  signInWithPassword: async () => {
    setSession(makeSession(), 'SIGNED_IN');
    return { data: { session }, error: null };
  },
  signUp: async () => {
    setSession(makeSession(), 'SIGNED_IN');
    return { data: { session }, error: null };
  },
  signInWithIdToken: async () => {
    setSession(makeSession(), 'SIGNED_IN');
    return { data: { session }, error: null };
  },
  signInWithOAuth: async () => {
    setSession(makeSession(), 'SIGNED_IN');
    return { data: { url: '' }, error: { message: 'In the demo, any sign-in works. Use email and password.' } };
  },
  exchangeCodeForSession: async () => ({ data: {}, error: null }),
  resetPasswordForEmail: async () => ({ data: {}, error: null }),
  signOut: async () => {
    setSession(null, 'SIGNED_OUT');
    return { error: null };
  },
  startAutoRefresh: () => undefined,
  stopAutoRefresh: () => undefined,
};

// ---------- Storage ----------
const storage = {
  from: () => ({
    upload: async (path: string, _body: unknown) => ({ data: { path }, error: null }),
    createSignedUrl: async (path: string) => ({ data: { signedUrl: files.get(path) ?? '' }, error: files.get(path) ? null : { message: 'no file' } }),
  }),
};

/** Remember the local image for an uploaded path so it can be shown again in the demo. */
export function rememberDemoFile(path: string, uri: string) {
  files.set(path, uri);
}

export const demoClient = {
  from: (table: string) => new Query(table),
  rpc: (name: string, args?: Record<string, unknown>) =>
    new Promise<Result>((resolve) => setTimeout(() => resolve(rpc(name, args)), 120)),
  auth,
  storage,
  functions: {
    invoke: async (name: string, opts?: { body?: Record<string, unknown> }) => {
      try {
        const data = await demoFunction(name, opts?.body ?? {});
        return { data, error: null };
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Demo error';
        return { data: null, error: { message } };
      }
    },
  },
};
