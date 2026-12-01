-- Keyhold core schema
-- Every user-owned table has owner_id and row-level security so users only see their own data.
-- Admins (profiles.role = 'admin') can read everything. Plan/entitlement data can only be written
-- by the server (service role), never by the app.


-- ---------- Profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  user_type text not null default 'investor' check (user_type in ('investor', 'homeowner')),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit their name and user type, never their role.
create or replace function public.protect_profile_role()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'role can only be changed by the server';
  end if;
  return new;
end;
$$;

create trigger protect_profile_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------- Entitlements (plans) ----------
-- Written only by edge functions (RevenueCat / Stripe webhooks, admin grants).
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('pro', 'portfolio')),
  source text not null check (source in ('app_store', 'play_store', 'stripe', 'admin_grant')),
  external_id text,
  expires_at timestamptz,
  revoked boolean not null default false,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source)
);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  created_at timestamptz not null default now()
);

-- Current plan: highest active entitlement, else 'free'.
create or replace function public.current_plan(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when bool_or(plan = 'portfolio') then 'portfolio' else 'pro' end
       from public.entitlements
      where user_id = uid and not revoked and (expires_at is null or expires_at > now())
     having count(*) > 0),
    'free');
$$;

create or replace function public.plan_limits(p text)
returns table (max_properties int, monthly_diagnoses int, lease_analysis boolean, rent_collection boolean)
language sql immutable as $$
  select t.a, t.b, t.c, t.d from (values
    ('free', 1, 3, false, false),
    ('pro', 10, 30, true, true),
    ('portfolio', 1000, 200, true, true)
  ) as t(plan, a, b, c, d) where t.plan = p;
$$;

-- ---------- Properties & units ----------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  address text,
  city text,
  state text,
  type text not null default 'single_family'
    check (type in ('single_family', 'condo', 'multi_family', 'townhouse', 'apartment', 'land', 'commercial')),
  status text not null default 'occupied' check (status in ('occupied', 'vacant', 'renovating', 'for_sale')),
  beds numeric, baths numeric, sqft int,
  purchase_price numeric, current_value numeric, mortgage_balance numeric,
  monthly_rent numeric,
  image_path text,
  notes text,
  created_at timestamptz not null default now()
);

-- Enforce the plan's property limit on the server.
create or replace function public.enforce_property_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  lim int;
  cnt int;
begin
  select max_properties into lim from public.plan_limits(public.current_plan(new.owner_id));
  select count(*) into cnt from public.properties where owner_id = new.owner_id;
  if cnt >= lim then
    raise exception 'PLAN_LIMIT: Your plan allows % propert%. Upgrade to add more.', lim, case when lim = 1 then 'y' else 'ies' end;
  end if;
  return new;
end;
$$;

create trigger enforce_property_limit before insert on public.properties
  for each row execute function public.enforce_property_limit();

create table public.units (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  label text not null,
  beds numeric, baths numeric,
  monthly_rent numeric,
  created_at timestamptz not null default now()
);

-- ---------- Leases ----------
create table public.leases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  tenant_name text not null,
  tenant_email text,
  tenant_phone text,
  start_date date,
  end_date date,
  monthly_rent numeric,
  deposit numeric,
  status text not null default 'active' check (status in ('active', 'ending_soon', 'expired', 'renewal_offered')),
  document_path text,
  analysis jsonb,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- Transactions ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  lease_id uuid references public.leases(id) on delete set null,
  unit_id uuid references public.units(id) on delete set null,
  kind text not null check (kind in ('income', 'expense')),
  category text not null check (category in ('Rent', 'Maintenance', 'Utilities', 'Repairs', 'Inspection', 'HOA',
    'Insurance', 'Property Tax', 'Mortgage', 'Management Fee', 'Other')),
  amount numeric not null check (amount >= 0),
  date date not null default current_date,
  description text,
  receipt_path text,
  created_at timestamptz not null default now()
);

-- ---------- Diagnoses ----------
create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  title text not null,
  description text,
  image_paths text[] not null default '{}',
  category text,
  severity_score int check (severity_score between 1 and 5),
  severity_label text,
  urgency_window text,
  summary text,
  detailed_analysis text,
  recommended_actions text[],
  cost_low numeric,
  cost_high numeric,
  needs_contractor boolean,
  safety_notes text,
  diy_option jsonb,
  status text not null default 'open' check (status in ('open', 'monitoring', 'repair_scheduled', 'resolved')),
  created_at timestamptz not null default now()
);

-- ---------- Calendar ----------
create table public.scheduled_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  title text not null,
  type text not null default 'other'
    check (type in ('maintenance', 'inspection', 'rent_due', 'lease', 'appointment', 'other')),
  starts_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'done', 'canceled')),
  notes text,
  linked_diagnosis_id uuid references public.diagnoses(id) on delete set null,
  reminder_minutes int,
  created_at timestamptz not null default now()
);

-- ---------- Contractors (shared directory, admin-managed) ----------
create table public.contractors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  city text,
  state text,
  rating numeric,
  review_count int,
  price_level int check (price_level between 1 and 4),
  hourly_rate numeric,
  services jsonb,
  response_time text,
  years_experience int,
  phone text,
  email text,
  licensed_insured boolean default false,
  offers_emergency boolean default false,
  badges text[] default '{}',
  created_at timestamptz not null default now()
);

-- ---------- Holly chat ----------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

-- ---------- Push tokens ----------
create table public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token text not null,
  platform text,
  last_seen_at timestamptz not null default now(),
  unique (owner_id, token)
);

-- ---------- Indexes ----------
create index on public.properties (owner_id);
create index on public.units (property_id);
create index on public.leases (property_id);
create index on public.leases (owner_id, end_date);
create index on public.transactions (owner_id, date);
create index on public.transactions (property_id, date);
create index on public.diagnoses (owner_id, created_at);
create index on public.scheduled_events (owner_id, starts_at);
create index on public.chat_messages (owner_id, created_at);
create index on public.contractors (category, state, city);
create index on public.usage_events (user_id, feature, created_at);

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.entitlements enable row level security;
alter table public.usage_events enable row level security;
alter table public.properties enable row level security;
alter table public.units enable row level security;
alter table public.leases enable row level security;
alter table public.transactions enable row level security;
alter table public.diagnoses enable row level security;
alter table public.scheduled_events enable row level security;
alter table public.contractors enable row level security;
alter table public.chat_messages enable row level security;
alter table public.device_push_tokens enable row level security;

create policy "own profile read" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Entitlements and usage: read-only for the owner, no client writes at all.
create policy "own entitlements read" on public.entitlements for select using (user_id = auth.uid() or public.is_admin());
create policy "own usage read" on public.usage_events for select using (user_id = auth.uid() or public.is_admin());

-- Owner-scoped CRUD tables.
do $$
declare t text;
begin
  foreach t in array array['properties', 'units', 'leases', 'transactions', 'diagnoses', 'scheduled_events',
                           'chat_messages', 'device_push_tokens']
  loop
    execute format('create policy "owner select" on public.%I for select using (owner_id = auth.uid() or public.is_admin())', t);
    execute format('create policy "owner insert" on public.%I for insert with check (owner_id = auth.uid())', t);
    execute format('create policy "owner update" on public.%I for update using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('create policy "owner delete" on public.%I for delete using (owner_id = auth.uid())', t);
  end loop;
end $$;

-- Child rows must point at a property the user owns.
create or replace function public.owns_property(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select pid is null or exists (select 1 from public.properties where id = pid and owner_id = auth.uid());
$$;

create policy "property must be mine" on public.units as restrictive for insert with check (public.owns_property(property_id));
create policy "property must be mine" on public.leases as restrictive for insert with check (public.owns_property(property_id));
create policy "property must be mine" on public.transactions as restrictive for insert with check (public.owns_property(property_id));
create policy "property must be mine" on public.diagnoses as restrictive for insert with check (public.owns_property(property_id));
create policy "property must be mine" on public.scheduled_events as restrictive for insert with check (public.owns_property(property_id));

-- Contractors: anyone signed in can read; only admins write.
create policy "contractors read" on public.contractors for select using (auth.role() = 'authenticated');
create policy "contractors admin write" on public.contractors for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Storage: private bucket, files live under <user id>/... ----------
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', false)
  on conflict (id) do nothing;

create policy "own files read" on storage.objects for select
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files insert" on storage.objects for insert
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files delete" on storage.objects for delete
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Helper for the app: my plan + limits + usage ----------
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
    'properties_used', (select count(*) from public.properties where owner_id = auth.uid())
  )
  from (select public.current_plan(auth.uid()) as plan) p,
       lateral public.plan_limits(p.plan) l;
$$;

grant execute on function public.my_plan() to authenticated;
