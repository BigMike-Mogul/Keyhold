import { router } from 'expo-router';

import { Body, Card, H2, ListRow, Muted, Screen } from '@/components/ui';
import { space } from '@/lib/theme';

export default function Legal() {
  return (
    <Screen>
      <ListRow icon="document-text" title="Terms of Service" subtitle="The rules for using Keyhold" onPress={() => router.push('/legal/terms')} />
      <ListRow icon="shield-checkmark" title="Privacy Policy" subtitle="What we collect and how we protect it" onPress={() => router.push('/legal/privacy')} />
      <Card style={{ marginTop: space.lg }}>
        <H2>The short version</H2>
        <Body style={{ marginTop: space.sm }}>
          Your property data is private to your account. Other members and our staff can&apos;t browse it. We never sell your data, show
          ads, or use your private content to train AI. Community posts are visible to other members on purpose.
        </Body>
        <Muted style={{ marginTop: space.md }}>
          Holly&apos;s diagnoses and lease reviews are AI guidance, not professional inspections or legal advice. Keyhold doesn&apos;t vet
          community members, so verify licenses and insurance before you hire anyone.
        </Muted>
      </Card>
    </Screen>
  );
}
