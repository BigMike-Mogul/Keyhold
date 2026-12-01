-- Keyhold phase 2: rent collection, Gmail connections, Stripe purchases, admin tools.

-- ============ Rent collection ============
alter table public.leases add column if not exists rent_due_day int not null default 1 check (rent_due_day between 1 and 28);

create table public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  lease_id uuid not null references public.leases(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  tenant_name text not null,
  tenant_email text,
  amount numeric not null check (amount >= 0),
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'overdue')),
  paid_date date,
  paid_transaction_id uuid references public.transactions(id) on delete set null,
  reminder_sent_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  unique (lease_id, period) -- one charge per lease per month: generation is idempotent
);
create index on public.rent_payments (owner_id, period);
create index on public.rent_payments (status, due_date);
alter table public.rent_payments enable row level security;
create policy "owner select" on public.rent_payments for select using (owner_id = auth.uid() or public.is_admin());
create policy "owner update" on public.rent_payments for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner delete" on public.rent_payments for delete using (owner_id = auth.uid());
-- Inserts only happen through generate_rent_charges().

/**
 * Create this month's (or a given month's) rent charges for active leases and flag overdue ones.
 * Users can only run it for themselves; the scheduled job (service role) runs it for everyone.
 * Safe to run many times: existing charges are left alone.
 */
create or replace function public.generate_rent_charges(for_user uuid default null, for_period text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  caller uuid := auth.uid();
  target uuid := coalesce(for_user, caller);
  per text := coalesce(for_period, to_char(now(), 'YYYY-MM'));
  month_start date := to_date(per || '-01', 'YYYY-MM-DD');
  month_end date := (month_start + interval '1 month - 1 day')::date;
  created int;
begin
  if per !~ '^\d{4}-\d{2}$' then raise exception 'bad period'; end if;
  -- A signed-in user may only generate their own charges.
  if caller is not null and target is distinct from caller then raise exception 'not allowed'; end if;
  -- Running for everyone is only for the scheduled job / service role, never an anonymous request.
  if caller is null and auth.role() in ('anon', 'authenticated') then raise exception 'not allowed'; end if;
  -- Rent collection is a paid feature.
  if target is not null and not (select rent_collection from public.plan_limits(public.current_plan(target))) then
    return 0;
  end if;

  insert into public.rent_payments (owner_id, property_id, lease_id, unit_id, tenant_name, tenant_email, amount, period, due_date)
  select l.owner_id, l.property_id, l.id, l.unit_id, l.tenant_name, l.tenant_email, l.monthly_rent, per,
         month_start + (l.rent_due_day - 1)
    from public.leases l
   where l.monthly_rent is not null and l.monthly_rent > 0
     and l.status <> 'expired'
     and (l.start_date is null or l.start_date <= month_end)
     and (l.end_date is null or l.end_date >= month_start)
     and (target is null
          or l.owner_id = target)
     and (target is not null
          or (select rent_collection from public.plan_limits(public.current_plan(l.owner_id))))
  on conflict (lease_id, period) do nothing;
  get diagnostics created = row_count;

  update public.rent_payments
     set status = 'overdue'
   where status = 'pending' and due_date < current_date
     and (target is null or owner_id = target);

  return created;
end;
$$;
revoke all on function public.generate_rent_charges(uuid, text) from public, anon;
grant execute on function public.generate_rent_charges(uuid, text) to authenticated, service_role;

/** Mark rent collected: records the income transaction and the payment in one step (idempotent). */
create or replace function public.mark_rent_paid(payment_id uuid, paid_on date default current_date)
returns public.rent_payments language plpgsql security definer set search_path = public as $$
declare
  p public.rent_payments;
  tx uuid;
begin
  select * into p from public.rent_payments where id = payment_id for update;
  if not found or p.owner_id <> auth.uid() then raise exception 'not found'; end if;
  if p.status = 'paid' then return p; end if;

  insert into public.transactions (owner_id, property_id, lease_id, unit_id, kind, category, amount, date, description)
  values (p.owner_id, p.property_id, p.lease_id, p.unit_id, 'income', 'Rent', p.amount, paid_on,
          'Rent ' || p.period || ' · ' || p.tenant_name)
  returning id into tx;

  update public.rent_payments
     set status = 'paid', paid_date = paid_on, paid_transaction_id = tx
   where id = payment_id
  returning * into p;
  return p;
end;
$$;
grant execute on function public.mark_rent_paid(uuid, date) to authenticated;

/** Undo a payment: removes the linked income transaction. */
create or replace function public.mark_rent_unpaid(payment_id uuid)
returns public.rent_payments language plpgsql security definer set search_path = public as $$
declare
  p public.rent_payments;
begin
  select * into p from public.rent_payments where id = payment_id for update;
  if not found or p.owner_id <> auth.uid() then raise exception 'not found'; end if;
  if p.paid_transaction_id is not null then delete from public.transactions where id = p.paid_transaction_id; end if;
  update public.rent_payments
     set status = case when due_date < current_date then 'overdue' else 'pending' end,
         paid_date = null, paid_transaction_id = null
   where id = payment_id
  returning * into p;
  return p;
end;
$$;
grant execute on function public.mark_rent_unpaid(uuid) to authenticated;

-- ============ Email ============
-- Gmail refresh tokens are stored encrypted by the server. No client access at all.
create table public.gmail_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_email text not null,
  refresh_token_enc text not null,
  created_at timestamptz not null default now()
);
alter table public.gmail_connections enable row level security;

create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  to_email text not null,
  subject text not null,
  kind text not null check (kind in ('rent_reminder', 'manual')),
  via text not null check (via in ('gmail', 'system')),
  rent_payment_id uuid references public.rent_payments(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.email_log (owner_id, created_at);
alter table public.email_log enable row level security;
create policy "owner select" on public.email_log for select using (owner_id = auth.uid() or public.is_admin());

-- ============ Billing (Stripe web checkout) ============
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  checkout_session_id text unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled', 'refunded', 'failed')),
  app_user_id uuid references auth.users(id) on delete set null,
  buyer_email text,
  product_id text not null,
  product_name text,
  quantity int not null default 1 check (quantity between 1 and 10),
  amount int not null,          -- expected total in cents, set by the server
  currency text not null default 'usd',
  subscription_id text,
  paid_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.purchases (lower(buyer_email)) where app_user_id is null;
create index on public.purchases (subscription_id);
alter table public.purchases enable row level security;
create policy "own purchases read" on public.purchases for select using (app_user_id = auth.uid() or public.is_admin());

-- Stripe retries webhooks; remembering event ids makes handling idempotent.
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;

alter table public.entitlements add column if not exists purchase_id uuid references public.purchases(id) on delete set null;
alter table public.entitlements add column if not exists granted_by uuid references auth.users(id) on delete set null;

-- ============ Admin ============
create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
create policy "admin read" on public.admin_audit_log for select using (public.is_admin());

create table public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('signup', 'purchase', 'cancellation', 'payment_failed', 'refund', 'other')),
  title text not null,
  message text,
  user_id uuid references auth.users(id) on delete set null,
  ref_id text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.admin_notifications (read, created_at);
alter table public.admin_notifications enable row level security;
create policy "admin read" on public.admin_notifications for select using (public.is_admin());
create policy "admin update" on public.admin_notifications for update using (public.is_admin()) with check (public.is_admin());

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  label text,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
create policy "public settings read" on public.platform_settings for select using (is_public or public.is_admin());

insert into public.platform_settings (key, value, label, is_public) values
  ('web_checkout_ios', 'false', 'Show "subscribe on our website" link on iOS (US storefront)', true),
  ('free_monthly_diagnoses', '3', 'Free plan: AI diagnoses per month', false),
  ('rent_reminder_days_overdue', '3', 'Send automatic tenant reminders this many days after rent is due', false)
on conflict (key) do nothing;

-- Free diagnosis allowance now comes from platform settings.
create or replace function public.plan_limits(p text)
returns table (max_properties int, monthly_diagnoses int, lease_analysis boolean, rent_collection boolean)
language sql stable security definer set search_path = public as $$
  select t.a, t.b, t.c, t.d from (values
    ('free', 1, coalesce((select (value #>> '{}')::int from public.platform_settings where key = 'free_monthly_diagnoses'), 3), false, false),
    ('pro', 10, 30, true, true),
    ('portfolio', 1000, 200, true, true)
  ) as t(plan, a, b, c, d) where t.plan = p;
$$;

-- Admin alerts for new sign-ups and new plans.
create or replace function public.notify_admin_signup()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_notifications (type, title, message, user_id)
  values ('signup', 'New sign-up', coalesce(new.email, ''), new.id);
  return new;
end;
$$;
create trigger notify_admin_signup after insert on public.profiles
  for each row execute function public.notify_admin_signup();

create or replace function public.notify_admin_entitlement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.source <> 'admin_grant' then
    insert into public.admin_notifications (type, title, message, user_id, ref_id)
    values ('purchase', 'New ' || new.plan || ' subscription', 'via ' || new.source, new.user_id, new.id::text);
  elsif tg_op = 'UPDATE' and new.revoked and not old.revoked and new.source <> 'admin_grant' then
    insert into public.admin_notifications (type, title, message, user_id, ref_id)
    values ('cancellation', 'Subscription ended', new.plan || ' via ' || new.source, new.user_id, new.id::text);
  end if;
  return new;
end;
$$;
create trigger notify_admin_entitlement after insert or update on public.entitlements
  for each row execute function public.notify_admin_entitlement();

/** Admin dashboard numbers (server-only; the admin edge function checks the role first). */
create or replace function public.admin_overview_service()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'users', (select count(*) from public.profiles),
    'new_users_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'paid_users', (select count(distinct user_id) from public.entitlements where not revoked and (expires_at is null or expires_at > now())),
    'pro', (select count(distinct user_id) from public.entitlements where plan = 'pro' and not revoked and (expires_at is null or expires_at > now())),
    'portfolio', (select count(distinct user_id) from public.entitlements where plan = 'portfolio' and not revoked and (expires_at is null or expires_at > now())),
    'properties', (select count(*) from public.properties),
    'diagnoses_30d', (select count(*) from public.usage_events where feature = 'diagnosis' and created_at > now() - interval '30 days'),
    'overdue_rent', (select count(*) from public.rent_payments where status = 'overdue'),
    'unread_notifications', (select count(*) from public.admin_notifications where not read)
  );
$$;
revoke all on function public.admin_overview_service() from public, anon, authenticated;
grant execute on function public.admin_overview_service() to service_role;

/** Same numbers for a signed-in admin. */
create or replace function public.admin_overview()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return public.admin_overview_service();
end;
$$;
grant execute on function public.admin_overview() to authenticated;

-- my_plan() now also returns the role so the app knows when to show admin screens.
create or replace function public.my_plan()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'plan', p.plan,
    'max_properties', l.max_properties,
    'monthly_diagnoses', l.monthly_diagnoses,
    'lease_analysis', l.lease_analysis,
    'rent_collection', l.rent_collection,
    'diagnoses_used', (select count(*) from public.usage_events
                        where user_id = auth.uid() and feature = 'diagnosis'
                          and created_at >= date_trunc('month', now())),
    'properties_used', (select count(*) from public.properties where owner_id = auth.uid()),
    'is_admin', public.is_admin()
  )
  from (select public.current_plan(auth.uid()) as plan) p,
       lateral public.plan_limits(p.plan) l;
$$;

-- ============ Scheduled jobs (optional) ============
-- In Supabase: Database → Extensions → enable pg_cron and pg_net, then run (replace the values):
--   select cron.schedule('keyhold-rent-daily', '0 13 * * *', $$ select public.generate_rent_charges(null, null) $$);
--   select cron.schedule('keyhold-reminders-daily', '15 13 * * *', $$
--     select net.http_post(
--       url := 'https://YOUR-PROJECT.supabase.co/functions/v1/rent-reminders',
--       headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR_CRON_SECRET'),
--       body := '{"mode":"cron"}'::jsonb) $$);

-- ============ One-time credit packs (e.g. 10 extra AI diagnoses) ============
create table public.credit_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('diagnosis')),
  credits_initial int not null check (credits_initial > 0),
  credits_remaining int not null check (credits_remaining >= 0),
  source text not null check (source in ('stripe', 'app_store', 'play_store', 'admin_grant')),
  purchase_id uuid references public.purchases(id) on delete set null,
  granted_by uuid references auth.users(id) on delete set null,
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (purchase_id)
);
create index on public.credit_grants (user_id, feature);
alter table public.credit_grants enable row level security;
create policy "own credits read" on public.credit_grants for select using (user_id = auth.uid() or public.is_admin());

/** Atomically use one credit. Returns true if a credit was used. Server-only. */
create or replace function public.consume_credit(uid uuid, feat text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  select id into gid from public.credit_grants
   where user_id = uid and feature = feat and not revoked and credits_remaining > 0
   order by created_at
   limit 1
   for update skip locked;
  if gid is null then return false; end if;
  update public.credit_grants set credits_remaining = credits_remaining - 1 where id = gid;
  return true;
end;
$$;
revoke all on function public.consume_credit(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_credit(uuid, text) to service_role;

-- my_plan() with role and remaining bonus credits.
create or replace function public.my_plan()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'plan', p.plan,
    'max_properties', l.max_properties,
    'monthly_diagnoses', l.monthly_diagnoses,
    'lease_analysis', l.lease_analysis,
    'rent_collection', l.rent_collection,
    'diagnoses_used', (select count(*) from public.usage_events
                        where user_id = auth.uid() and feature = 'diagnosis'
                          and created_at >= date_trunc('month', now())),
    'bonus_diagnoses', (select coalesce(sum(credits_remaining), 0) from public.credit_grants
                         where user_id = auth.uid() and feature = 'diagnosis' and not revoked),
    'properties_used', (select count(*) from public.properties where owner_id = auth.uid()),
    'is_admin', public.is_admin()
  )
  from (select public.current_plan(auth.uid()) as plan) p,
       lateral public.plan_limits(p.plan) l;
$$;

-- Plan lookups for arbitrary users are server-only (the app uses my_plan()).
revoke all on function public.current_plan(uuid) from public, anon, authenticated;
grant execute on function public.current_plan(uuid) to service_role;
revoke all on function public.mark_rent_paid(uuid, date) from public, anon;
grant execute on function public.mark_rent_paid(uuid, date) to authenticated;
revoke all on function public.mark_rent_unpaid(uuid) from public, anon;
grant execute on function public.mark_rent_unpaid(uuid) to authenticated;
