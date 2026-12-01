-- Keyhold Community: a shared board to find and recommend contractors, agents, lenders and more.
-- Unlike everything else in Keyhold, posts here are meant to be seen by all signed-in members.
-- Private data (properties, leases, money) is never linked to community posts.
-- Includes what the App Store requires for user content: a word filter, reporting, blocking and removal.

-- Public profile: only what a member chooses to show. Separate from the private profiles table.
create table public.member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  display_name text not null check (char_length(display_name) between 2 and 40),
  member_type text not null default 'investor'
    check (member_type in ('investor', 'homeowner', 'contractor', 'agent', 'lender', 'property_manager', 'other')),
  company text check (char_length(company) <= 80),
  trade text check (char_length(trade) <= 60),
  city text check (char_length(city) <= 60),
  state text check (char_length(state) <= 2),
  bio text check (char_length(bio) <= 500),
  website text check (char_length(website) <= 200),
  phone text check (char_length(phone) <= 30),
  created_at timestamptz not null default now()
);

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('looking_for', 'offering', 'discussion')),
  topic text not null check (topic in ('contractors', 'agents', 'lenders', 'property_managers', 'general')),
  title text not null check (char_length(title) between 4 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  city text check (char_length(city) <= 60),
  state text check (char_length(state) <= 2),
  comment_count int not null default 0,
  helpful_count int not null default 0,
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.community_posts (created_at desc) where not removed;
create index on public.community_posts (topic, created_at desc) where not removed;
create index on public.community_posts (state);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.community_comments (post_id, created_at);

create table public.community_helpful (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.community_blocks (
  blocker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  reason text not null check (reason in ('spam', 'scam', 'harassment', 'offensive', 'other')),
  details text check (char_length(details) <= 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  check ((post_id is not null) <> (comment_id is not null)),
  unique (reporter_id, post_id),
  unique (reporter_id, comment_id)
);

-- Members the owner has suspended from posting (server-only table).
create table public.community_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.community_bans enable row level security;

create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.member_profiles where user_id = auth.uid())
     and not exists (select 1 from public.community_bans where user_id = auth.uid());
$$;

-- ---------- Row-level security ----------
alter table public.member_profiles enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_helpful enable row level security;
alter table public.community_blocks enable row level security;
alter table public.community_reports enable row level security;

create or replace function public.i_blocked(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_blocks where blocker_id = auth.uid() and blocked_id = other);
$$;

-- Member profiles: every signed-in member can read them; you can only write your own.
create policy "members read" on public.member_profiles for select using (auth.role() = 'authenticated' and not public.i_blocked(user_id));
create policy "own insert" on public.member_profiles for insert with check (user_id = auth.uid());
create policy "own update" on public.member_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own delete" on public.member_profiles for delete using (user_id = auth.uid());

-- Posts and comments: readable by members unless removed by a moderator or written by someone you blocked.
create policy "members read" on public.community_posts for select
  using (auth.role() = 'authenticated' and not removed and not public.i_blocked(author_id));
create policy "own insert" on public.community_posts for insert
  with check (author_id = auth.uid() and not removed and comment_count = 0 and helpful_count = 0 and public.can_post());
create policy "own delete" on public.community_posts for delete using (author_id = auth.uid());
-- No updates from the app (keeps counts and moderation honest); edit = delete and repost.

create policy "members read" on public.community_comments for select
  using (auth.role() = 'authenticated' and not removed and not public.i_blocked(author_id));
create policy "own insert" on public.community_comments for insert
  with check (author_id = auth.uid() and not removed and public.can_post()
              and exists (select 1 from public.community_posts p where p.id = post_id and not p.removed));
create policy "own delete" on public.community_comments for delete using (author_id = auth.uid());

create policy "own read" on public.community_helpful for select using (user_id = auth.uid());
create policy "own insert" on public.community_helpful for insert with check (user_id = auth.uid());
create policy "own delete" on public.community_helpful for delete using (user_id = auth.uid());

create policy "own read" on public.community_blocks for select using (blocker_id = auth.uid());
create policy "own insert" on public.community_blocks for insert with check (blocker_id = auth.uid());
create policy "own delete" on public.community_blocks for delete using (blocker_id = auth.uid());

-- Reports: members can file them; only the server (admin tools) reads them.
create policy "own insert" on public.community_reports for insert with check (reporter_id = auth.uid() and not resolved);

-- ---------- Counts kept by the database ----------
create or replace function public.community_counts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'community_comments' then
    update public.community_posts
       set comment_count = (select count(*) from public.community_comments where post_id = coalesce(new.post_id, old.post_id) and not removed)
     where id = coalesce(new.post_id, old.post_id);
  else
    update public.community_posts
       set helpful_count = (select count(*) from public.community_helpful where post_id = coalesce(new.post_id, old.post_id))
     where id = coalesce(new.post_id, old.post_id);
  end if;
  return null;
end;
$$;
create trigger comment_counts after insert or delete or update of removed on public.community_comments
  for each row execute function public.community_counts();
create trigger helpful_counts after insert or delete on public.community_helpful
  for each row execute function public.community_counts();

-- ---------- Word filter + rate limits (server-side, the app can't skip them) ----------
insert into public.platform_settings (key, value, label, is_public) values
  ('community_blocked_words', '["fuck", "shit", "cunt", "bitch", "asshole", "motherfucker", "dickhead"]',
   'Community: words that block a post or comment', false),
  ('community_enabled', 'true', 'Community board turned on', true)
on conflict (key) do nothing;

create or replace function public.community_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  words jsonb;
  w text;
  content text;
  recent int;
begin
  if not coalesce((select (value #>> '{}')::boolean from public.platform_settings where key = 'community_enabled'), true) then
    raise exception 'COMMUNITY: The community board is paused right now.';
  end if;

  if tg_table_name = 'community_posts' then
    content := lower(new.title || ' ' || new.body);
    select count(*) into recent from public.community_posts where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent >= 5 then raise exception 'COMMUNITY: You can post up to 5 times an hour. Try again a bit later.'; end if;
  elsif tg_table_name = 'community_comments' then
    content := lower(new.body);
    select count(*) into recent from public.community_comments where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent >= 30 then raise exception 'COMMUNITY: You''re commenting very fast. Try again a bit later.'; end if;
  else
    content := lower(coalesce(new.display_name, '') || ' ' || coalesce(new.company, '') || ' ' || coalesce(new.bio, ''));
  end if;

  select value into words from public.platform_settings where key = 'community_blocked_words';
  for w in select jsonb_array_elements_text(coalesce(words, '[]'::jsonb)) loop
    if content ~ ('\m' || regexp_replace(lower(w), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '\M') then
      raise exception 'COMMUNITY: Please keep it professional. Remove the language that was flagged and try again.';
    end if;
  end loop;
  return new;
end;
$$;
create trigger community_guard before insert on public.community_posts for each row execute function public.community_guard();
create trigger community_guard before insert on public.community_comments for each row execute function public.community_guard();
create trigger community_guard before insert or update on public.member_profiles for each row execute function public.community_guard();

-- Tell the owner about every report.
alter table public.admin_notifications drop constraint if exists admin_notifications_type_check;
alter table public.admin_notifications add constraint admin_notifications_type_check
  check (type in ('signup', 'purchase', 'cancellation', 'payment_failed', 'refund', 'report', 'other'));

create or replace function public.notify_admin_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_notifications (type, title, message, user_id, ref_id)
  values ('report', 'Community post reported', 'Reason: ' || new.reason, new.reporter_id, new.id::text);
  return new;
end;
$$;
create trigger notify_admin_report after insert on public.community_reports
  for each row execute function public.notify_admin_report();

-- Overview number for the admin screen.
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
    'unread_notifications', (select count(*) from public.admin_notifications where not read),
    'open_reports', (select count(*) from public.community_reports where not resolved),
    'posts_7d', (select count(*) from public.community_posts where created_at > now() - interval '7 days')
  );
$$;
revoke all on function public.admin_overview_service() from public, anon, authenticated;
grant execute on function public.admin_overview_service() to service_role;
