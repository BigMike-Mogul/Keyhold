// Owner-only admin API. requireAdmin() runs before every action; the app hiding screens is not the protection.
import { admin, getUser, HttpError, json, serve, str } from '../_shared/util.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireAdmin(req: Request) {
  const { user } = await getUser(req);
  const { data } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (data?.role !== 'admin') throw new HttpError(403, 'Admins only.');
  return user;
}

async function audit(adminId: string, action: string, target: string | null, details: Record<string, unknown>) {
  await admin.from('admin_audit_log').insert({ admin_id: adminId, action, target_user_id: target, details });
}

function uuid(value: unknown, field = 'id') {
  if (typeof value !== 'string' || !UUID.test(value)) throw new HttpError(400, `Invalid ${field}.`);
  return value;
}

serve(async (req) => {
  const me = await requireAdmin(req);
  const body = await req.json().catch(() => ({}));

  switch (body.action) {
    case 'overview': {
      const { data, error } = await admin.rpc('admin_overview_service');
      if (error) throw error;
      return json(data);
    }

    case 'users': {
      const search = str(body.search, 100, 'Search').replace(/[%,()\\]/g, '');
      const page = Math.max(0, Math.min(1000, Number(body.page) || 0));
      let q = admin.from('profiles').select('id,email,full_name,role,user_type,created_at').order('created_at', { ascending: false }).range(page * 50, page * 50 + 49);
      if (search) q = q.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
      const { data: users, error } = await q;
      if (error) throw error;
      const ids = (users ?? []).map((u) => u.id);
      const { data: ents } = ids.length
        ? await admin.from('entitlements').select('user_id,plan,revoked,expires_at').in('user_id', ids)
        : { data: [] };
      const now = Date.now();
      return json({
        users: (users ?? []).map((u) => {
          const active = (ents ?? []).filter((e) => e.user_id === u.id && !e.revoked && (!e.expires_at || new Date(e.expires_at).getTime() > now));
          const plan = active.some((e) => e.plan === 'portfolio') ? 'portfolio' : active.length ? 'pro' : 'free';
          return { ...u, plan };
        }),
      });
    }

    case 'user': {
      const id = uuid(body.userId, 'user');
      const [profile, entitlements, credits, properties, usage, purchases] = await Promise.all([
        admin.from('profiles').select('*').eq('id', id).single(),
        admin.from('entitlements').select('*').eq('user_id', id).order('created_at', { ascending: false }),
        admin.from('credit_grants').select('*').eq('user_id', id),
        admin.from('properties').select('id', { count: 'exact', head: true }).eq('owner_id', id),
        admin.from('usage_events').select('feature,created_at').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
        admin.from('purchases').select('product_name,status,amount,currency,paid_at,created_at').eq('app_user_id', id).order('created_at', { ascending: false }),
      ]);
      if (!profile.data) throw new HttpError(404, 'User not found.');
      return json({
        profile: profile.data,
        entitlements: entitlements.data ?? [],
        credits: credits.data ?? [],
        property_count: properties.count ?? 0,
        recent_usage: usage.data ?? [],
        purchases: purchases.data ?? [],
      });
    }

    case 'grant': {
      const id = uuid(body.userId, 'user');
      const plan = body.plan === 'portfolio' ? 'portfolio' : body.plan === 'pro' ? 'pro' : null;
      if (!plan) throw new HttpError(400, 'Choose pro or portfolio.');
      const days = body.days === null || body.days === undefined ? null : Number(body.days);
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) throw new HttpError(400, 'Days must be 1–3650, or empty for permanent.');
      const expires = days ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
      const { error } = await admin.from('entitlements').upsert(
        { user_id: id, plan, source: 'admin_grant', expires_at: expires, revoked: false, granted_by: me.id, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,source' },
      );
      if (error) throw error;
      await audit(me.id, 'grant_plan', id, { plan, days });
      return json({ ok: true });
    }

    case 'grant_credits': {
      const id = uuid(body.userId, 'user');
      const credits = Number(body.credits);
      if (!Number.isInteger(credits) || credits < 1 || credits > 1000) throw new HttpError(400, 'Credits must be 1–1000.');
      const { error } = await admin.from('credit_grants').insert({
        user_id: id,
        feature: 'diagnosis',
        credits_initial: credits,
        credits_remaining: credits,
        source: 'admin_grant',
        granted_by: me.id,
      });
      if (error) throw error;
      await audit(me.id, 'grant_credits', id, { credits });
      return json({ ok: true });
    }

    case 'revoke_grant': {
      const id = uuid(body.userId, 'user');
      await admin.from('entitlements').update({ revoked: true, updated_at: new Date().toISOString() }).eq('user_id', id).eq('source', 'admin_grant');
      await audit(me.id, 'revoke_grant', id, {});
      return json({ ok: true });
    }

    case 'notifications': {
      const { data } = await admin.from('admin_notifications').select('*').order('created_at', { ascending: false }).limit(100);
      return json({ notifications: data ?? [] });
    }

    case 'mark_read': {
      const ids: unknown[] = Array.isArray(body.ids) ? body.ids.slice(0, 200) : [];
      if (body.all) await admin.from('admin_notifications').update({ read: true }).eq('read', false);
      else if (ids.length) await admin.from('admin_notifications').update({ read: true }).in('id', ids.map((i) => uuid(i)));
      return json({ ok: true });
    }

    case 'settings': {
      const { data } = await admin.from('platform_settings').select('*').order('key');
      return json({ settings: data ?? [] });
    }

    case 'set_setting': {
      const key = str(body.key, 100, 'Key', true);
      const { data: existing } = await admin.from('platform_settings').select('key,value').eq('key', key).maybeSingle();
      if (!existing) throw new HttpError(404, 'Unknown setting.');
      // Keep the same type as before (number stays number, boolean stays boolean).
      const value = body.value;
      if (typeof value !== typeof existing.value) throw new HttpError(400, 'Wrong value type for this setting.');
      if (typeof value === 'number' && (!Number.isFinite(value) || value < 0 || value > 100000)) throw new HttpError(400, 'Value out of range.');
      await admin.from('platform_settings').update({ value, updated_at: new Date().toISOString() }).eq('key', key);
      await audit(me.id, 'set_setting', null, { key, from: existing.value, to: value });
      return json({ ok: true });
    }

    case 'rent': {
      const { data } = await admin
        .from('rent_payments')
        .select('id,owner_id,tenant_name,amount,period,due_date,status,reminder_sent_at')
        .eq('status', 'overdue')
        .order('due_date')
        .limit(200);
      const owners = [...new Set((data ?? []).map((p) => p.owner_id))];
      const { data: profiles } = owners.length ? await admin.from('profiles').select('id,email').in('id', owners) : { data: [] };
      const emailOf = new Map((profiles ?? []).map((p) => [p.id, p.email]));
      return json({ overdue: (data ?? []).map((p) => ({ ...p, owner_email: emailOf.get(p.owner_id) ?? null })) });
    }

    case 'audit': {
      const { data } = await admin.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(100);
      return json({ entries: data ?? [] });
    }

    default:
      throw new HttpError(400, 'Unknown action.');
  }
});
