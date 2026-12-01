import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Text } from 'react-native';

import { Button, Card, ErrorNote, H1, ListRow, Loading, Muted, Pill, Row, Screen, Section, Segmented, SelectField, Stat } from '@/components/ui';
import { useAdmin, useAdminMutation } from '@/lib/api2';
import { labelize, money, shortDate } from '@/lib/format';
import { success } from '@/lib/haptics';
import { colors, fonts, space } from '@/lib/theme';

type Detail = {
  profile: { id: string; email: string; full_name: string; role: string; user_type: string; created_at: string };
  entitlements: { id: string; plan: string; source: string; expires_at: string | null; revoked: boolean }[];
  credits: { id: string; credits_remaining: number; credits_initial: number; source: string; revoked: boolean }[];
  property_count: number;
  recent_usage: { feature: string; created_at: string }[];
  purchases: { product_name: string; status: string; amount: number; currency: string; created_at: string }[];
};

const DURATIONS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'forever', label: 'Permanent' },
];

export default function AdminUser() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useAdmin<Detail>('user', { userId: id });
  const m = useAdminMutation();
  const [plan, setPlan] = useState<'pro' | 'portfolio'>('pro');
  const [duration, setDuration] = useState('30');
  const [now] = useState(() => Date.now());

  if (q.isLoading) return <Loading />;
  if (!q.data)
    return (
      <Screen>
        <ErrorNote error={q.error} />
      </Screen>
    );
  const d = q.data;
  const active = d.entitlements.filter((e) => !e.revoked && (!e.expires_at || new Date(e.expires_at).getTime() > now));
  const adminGrant = active.find((e) => e.source === 'admin_grant');

  async function grant() {
    try {
      await m.mutateAsync({ action: 'grant', userId: id, plan, days: duration === 'forever' ? null : Number(duration) });
      success();
      q.refetch();
    } catch (e) {
      Alert.alert('Could not grant', e instanceof Error ? e.message : '');
    }
  }

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <H1>{d.profile.full_name || 'No name'}</H1>
      <Muted>{d.profile.email}</Muted>
      <Row style={{ marginTop: space.sm }}>
        <Pill label={labelize(d.profile.role)} />
        <Pill label={labelize(d.profile.user_type)} color={colors.textMuted} bg={colors.surfaceAlt} />
      </Row>
      <ErrorNote error={m.error} />

      <Row style={{ flexWrap: 'wrap', marginTop: space.lg }} gap={space.md}>
        <Stat label="Joined" value={shortDate(d.profile.created_at)} />
        <Stat label="Properties" value={String(d.property_count)} />
      </Row>

      <Section title="Access">
        {active.length === 0 ? (
          <Muted>Free plan</Muted>
        ) : (
          active.map((e) => (
            <ListRow key={e.id} icon="diamond" title={`${labelize(e.plan)} via ${labelize(e.source)}`} subtitle={e.expires_at ? `Until ${shortDate(e.expires_at)}` : 'No end date'} />
          ))
        )}
        {d.credits.filter((c) => !c.revoked && c.credits_remaining > 0).map((c) => (
          <ListRow key={c.id} icon="sparkles" title={`${c.credits_remaining} extra diagnoses`} subtitle={`from ${labelize(c.source)}`} />
        ))}
      </Section>

      <Section title="Give free access">
        <Card>
          <Segmented
            options={[
              { value: 'pro', label: 'Pro' },
              { value: 'portfolio', label: 'Portfolio' },
            ]}
            value={plan}
            onChange={setPlan}
          />
          <SelectField label="For how long" value={duration} options={DURATIONS} onChange={setDuration} />
          <Button title={`Grant ${labelize(plan)}`} icon="gift" onPress={grant} loading={m.isPending} />
          <Button
            title="Give 10 extra diagnoses"
            variant="ghost"
            icon="sparkles"
            onPress={() => m.mutate({ action: 'grant_credits', userId: id, credits: 10 }, { onSuccess: () => q.refetch() })}
          />
          {adminGrant && (
            <Button
              title="Remove free access"
              variant="danger"
              onPress={() =>
                Alert.alert('Remove free access?', 'Paid subscriptions are not affected.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => m.mutate({ action: 'revoke_grant', userId: id }, { onSuccess: () => q.refetch() }) },
                ])
              }
            />
          )}
        </Card>
      </Section>

      {d.purchases.length > 0 && (
        <Section title="Web purchases">
          {d.purchases.map((p, i) => (
            <ListRow key={i} icon="card" title={p.product_name} subtitle={`${labelize(p.status)} · ${money(p.amount / 100)} · ${shortDate(p.created_at)}`} />
          ))}
        </Section>
      )}

      <Section title="Recent activity">
        {d.recent_usage.length === 0 ? (
          <Muted>No AI usage yet.</Muted>
        ) : (
          <Card>
            {d.recent_usage.map((u, i) => (
              <Row key={i} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                <Text style={{ color: colors.text, fontFamily: fonts.body }}>{labelize(u.feature)}</Text>
                <Muted>{shortDate(u.created_at)}</Muted>
              </Row>
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}
