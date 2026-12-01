import { Linking } from 'react-native';

import { Body, Card, H2, ListRow, Muted, Screen } from '@/components/ui';
import { space } from '@/lib/theme';

const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL ?? 'https://keyhold.app/terms';
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? 'https://keyhold.app/privacy';

export default function Legal() {
  return (
    <Screen>
      <ListRow icon="document-text" title="Terms of Service" onPress={() => Linking.openURL(TERMS_URL)} />
      <ListRow icon="shield-checkmark" title="Privacy Policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <Card style={{ marginTop: space.lg }}>
        <H2>The short version</H2>
        <Body style={{ marginTop: space.sm }}>
          Your property data is private to your account. Photos and documents are stored privately and only shared with our AI
          provider to answer your requests. We never sell your data.
        </Body>
        <Muted style={{ marginTop: space.md }}>
          Holly&apos;s diagnoses and lease reviews are AI guidance, not professional inspections or legal advice.
        </Muted>
      </Card>
    </Screen>
  );
}
