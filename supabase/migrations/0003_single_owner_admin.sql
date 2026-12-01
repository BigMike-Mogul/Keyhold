-- Only ONE account can ever be admin (the owner).
-- Making a second admin fails with "duplicate key value violates unique constraint profiles_single_admin".
-- To hand ownership to another account later: demote the current admin first, then promote the new one.
create unique index if not exists profiles_single_admin on public.profiles ((true)) where role = 'admin';

-- Every user's data is theirs alone. Not even the admin account can read other people's properties,
-- leases, tenants, money, photos, chats or emails through the app or the database API.
-- (Admin screens only show account info and totals, computed by the server.)
do $$
declare t text;
begin
  foreach t in array array['properties', 'units', 'leases', 'transactions', 'diagnoses', 'scheduled_events',
                           'chat_messages', 'device_push_tokens', 'rent_payments', 'email_log']
  loop
    execute format('drop policy if exists "owner select" on public.%I', t);
    execute format('create policy "owner select" on public.%I for select using (owner_id = auth.uid())', t);
  end loop;
end $$;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (id = auth.uid());

drop policy if exists "own entitlements read" on public.entitlements;
create policy "own entitlements read" on public.entitlements for select using (user_id = auth.uid());

drop policy if exists "own usage read" on public.usage_events;
create policy "own usage read" on public.usage_events for select using (user_id = auth.uid());

drop policy if exists "own purchases read" on public.purchases;
create policy "own purchases read" on public.purchases for select using (app_user_id = auth.uid());

drop policy if exists "own credits read" on public.credit_grants;
create policy "own credits read" on public.credit_grants for select using (user_id = auth.uid());
