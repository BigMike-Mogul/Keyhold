import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorNote, Field, ListRow, Loading, Muted, Pill, Row, Screen, Segmented, Stat } from '@/components/ui';
import { usePlan } from '@/lib/api';
import { useAdmin, useAdminMutation } from '@/lib/api2';
import { labelize, money, shortDate } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

type Tab = 'overview' | 'users' | 'alerts' | 'rent' | 'settings' | 'audit';

type Overview = {
  users: number;
  new_users_7d: number;
  paid_users: number;
  pro: number;
  portfolio: number;
  properties: number;
  diagnoses_30d: number;
  overdue_rent: number;
  unread_notifications: number;
};
type AdminUser = { id: string; email: string; full_name: string; role: string; plan: string; created_at: string };
type Notification = { id: string; type: string; title: string; message: string | null; read: boolean; created_at: string; user_id: string | null };
type Setting = { key: string; value: unknown; label: string | null };
type Overdue = { id: string; tenant_name: string; amount: number; due_date: string; owner_email: string | null; reminder_sent_at: string | null };
type AuditEntry = { id: string; action: string; details: Record<string, unknown>; created_at: string; target_user_id: string | null };

export default function Admin() {
  const plan = usePlan();
  const [tab, setTab] = useState<Tab>('overview');

  if (plan.isLoading) return <Loading />;
  if (!plan.data?.is_admin) {
    return (
      <Screen>
        <EmptyState icon="lock-closed" title="Admins only" message="This area is for the Keyhold owner." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Segmented
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'users', label: 'Users' },
          { value: 'alerts', label: 'Alerts' },
          { value: 'rent', label: 'Rent' },
          { value: 'settings', label: 'Settings' },
          { value: 'audit', label: 'Audit log' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ marginTop: space.md }}>
        {tab === 'overview' && <OverviewTab />}
        {tab === 'users' && <UsersTab />}
        {tab === 'alerts' && <AlertsTab />}
        {tab === 'rent' && <RentTab />}
        {tab === 'settings' && <SettingsTab />}
        {tab === 'audit' && <AuditTab />}
      </View>
    </Screen>
  );
}

function OverviewTab() {
  const q = useAdmin<Overview>('overview');
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorNote error={q.error} />;
  const o = q.data;
  return (
    <Row style={{ flexWrap: 'wrap' }} gap={space.md}>
      <Stat label="Users" value={String(o.users)} />
      <Stat label="New (7 days)" value={String(o.new_users_7d)} />
      <Stat label="Paying" value={String(o.paid_users)} tone="good" />
      <Stat label="Pro / Portfolio" value={`${o.pro} / ${o.portfolio}`} />
      <Stat label="Properties" value={String(o.properties)} />
      <Stat label="Diagnoses (30d)" value={String(o.diagnoses_30d)} />
      <Stat label="Overdue rent" value={String(o.overdue_rent)} tone={o.overdue_rent ? 'bad' : undefined} />
      <Stat label="Unread alerts" value={String(o.unread_notifications)} />
    </Row>
  );
}

function UsersTab() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const q = useAdmin<{ users: AdminUser[] }>('users', { search: query });
  return (
    <>
      <Field label="Search by email or name" value={search} onChangeText={setSearch} onSubmitEditing={() => setQuery(search.trim())} returnKeyType="search" autoCapitalize="none" />
      <ErrorNote error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        (q.data?.users ?? []).map((u) => (
          <ListRow
            key={u.id}
            icon={u.role === 'admin' ? 'shield' : 'person'}
            title={u.full_name || u.email}
            subtitle={`${u.email} · joined ${shortDate(u.created_at)}`}
            right={<Pill label={labelize(u.plan)} color={u.plan === 'free' ? colors.textMuted : colors.gold} bg={u.plan === 'free' ? colors.surfaceAlt : colors.goldSoft} />}
            onPress={() => router.push(`/admin/user/${u.id}`)}
          />
        ))
      )}
    </>
  );
}

function AlertsTab() {
  const q = useAdmin<{ notifications: Notification[] }>('notifications');
  const m = useAdminMutation();
  const list = q.data?.notifications ?? [];
  return (
    <>
      <ErrorNote error={q.error} />
      {list.some((n) => !n.read) && <Button title="Mark all read" variant="ghost" icon="checkmark-done" onPress={() => m.mutate({ action: 'mark_read', all: true })} />}
      {q.isLoading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Muted>No alerts yet.</Muted>
      ) : (
        list.map((n) => (
          <ListRow
            key={n.id}
            icon={n.type === 'signup' ? 'person-add' : n.type === 'purchase' ? 'card' : n.type === 'payment_failed' ? 'alert-circle' : 'notifications'}
            title={`${n.read ? '' : '● '}${n.title}`}
            subtitle={`${n.message ?? ''} · ${shortDate(n.created_at)}`}
            onPress={() => {
              if (!n.read) m.mutate({ action: 'mark_read', ids: [n.id] });
              if (n.user_id) router.push(`/admin/user/${n.user_id}`);
            }}
          />
        ))
      )}
    </>
  );
}

function RentTab() {
  const q = useAdmin<{ overdue: Overdue[] }>('rent');
  const list = q.data?.overdue ?? [];
  return (
    <>
      <ErrorNote error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Muted>No overdue rent across the platform.</Muted>
      ) : (
        list.map((p) => (
          <ListRow
            key={p.id}
            icon="cash"
            title={`${p.tenant_name} · ${money(Number(p.amount))}`}
            subtitle={`Landlord ${p.owner_email ?? '?'} · due ${shortDate(p.due_date)}${p.reminder_sent_at ? ' · reminded' : ''}`}
          />
        ))
      )}
    </>
  );
}

function SettingsTab() {
  const q = useAdmin<{ settings: Setting[] }>('settings');
  const m = useAdminMutation();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return (
    <>
      <ErrorNote error={q.error || m.error} />
      {(q.data?.settings ?? []).map((s) => (
        <Card key={s.key} style={{ marginBottom: space.md }}>
          <Text style={{ color: colors.text, fontFamily: fonts.bodySemi }}>{s.label ?? s.key}</Text>
          <Muted style={{ fontSize: 12, marginBottom: space.sm }}>{s.key}</Muted>
          {typeof s.value === 'boolean' ? (
            <Switch
              value={s.value}
              onValueChange={(v) => m.mutate({ action: 'set_setting', key: s.key, value: v })}
              trackColor={{ true: colors.gold, false: colors.border }}
              accessibilityLabel={s.label ?? s.key}
            />
          ) : (
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Value"
                  value={drafts[s.key] ?? String(s.value)}
                  onChangeText={(v) => setDrafts((d) => ({ ...d, [s.key]: v }))}
                  keyboardType="number-pad"
                />
              </View>
              <Button
                title="Save"
                variant="secondary"
                onPress={() => {
                  const n = Number(drafts[s.key] ?? s.value);
                  if (!Number.isFinite(n)) return Alert.alert('Enter a number');
                  m.mutate({ action: 'set_setting', key: s.key, value: n });
                }}
              />
            </Row>
          )}
        </Card>
      ))}
    </>
  );
}

function AuditTab() {
  const q = useAdmin<{ entries: AuditEntry[] }>('audit');
  return (
    <>
      <ErrorNote error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : (q.data?.entries ?? []).length === 0 ? (
        <Muted>No admin actions yet.</Muted>
      ) : (
        (q.data?.entries ?? []).map((e) => (
          <ListRow key={e.id} icon="document-text" title={labelize(e.action)} subtitle={`${JSON.stringify(e.details)} · ${shortDate(e.created_at)}`} />
        ))
      )}
    </>
  );
}
