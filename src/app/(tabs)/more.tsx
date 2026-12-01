import { router } from 'expo-router';
import { Alert } from 'react-native';

import { Card, H2, ListRow, Muted, Pill, Row, Screen, Section } from '@/components/ui';
import { usePlan, useProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { labelize } from '@/lib/format';
import { colors, space } from '@/lib/theme';

export default function More() {
  const { signOut, session } = useAuth();
  const profile = useProfile();
  const plan = usePlan();

  return (
    <Screen>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>{profile.data?.full_name || 'Your account'}</H2>
          {plan.data && <Pill label={labelize(plan.data.plan)} />}
        </Row>
        <Muted>{session?.user.email}</Muted>
      </Card>

      {plan.data?.plan === 'free' && (
        <ListRow icon="diamond" title="Upgrade to Pro" subtitle="More properties, lease reviews and diagnoses" onPress={() => router.push('/paywall')} />
      )}

      <Section title="Manage">
        <ListRow icon="calendar" title="Calendar" subtitle="Inspections, repairs, lease dates" onPress={() => router.push('/calendar')} />
        <ListRow icon="cash" title="Rent" subtitle="Track payments and remind tenants" onPress={() => router.push('/rent')} />
        <ListRow icon="mail" title="Email" subtitle="Send from your Gmail" onPress={() => router.push('/email')} />
        <ListRow icon="document-text" title="All leases" onPress={() => router.push('/leases')} />
        <ListRow icon="add-circle" title="Add income or expense" onPress={() => router.push('/transaction/new')} />
        <ListRow icon="construct" title="Diagnose an issue" onPress={() => router.push('/diagnosis/new')} />
        <ListRow icon="people" title="Find contractors" onPress={() => router.push('/contractors')} />
      </Section>

      <Section title="Account">
        <ListRow icon="card" title="Plan & billing" subtitle={plan.data ? labelize(plan.data.plan) : undefined} onPress={() => router.push('/paywall')} />
        <ListRow icon="settings" title="Settings" onPress={() => router.push('/settings')} />
        {plan.data?.is_admin && <ListRow icon="shield" title="Admin" subtitle="Owner tools" onPress={() => router.push('/admin')} />}
        <ListRow icon="shield-checkmark" title="Terms & Privacy" onPress={() => router.push('/legal')} />
        <ListRow
          icon="log-out"
          title="Sign out"
          onPress={() =>
            Alert.alert('Sign out?', undefined, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign out', style: 'destructive', onPress: signOut },
            ])
          }
        />
      </Section>
      <Muted style={{ textAlign: 'center', marginTop: space.xl, color: colors.textFaint, fontSize: 12 }}>Keyhold v1.0.0</Muted>
    </Screen>
  );
}
