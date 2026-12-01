import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Switch, Text } from 'react-native';

import { Button, Card, ErrorNote, Field, ListRow, Muted, Row, Screen, Section, SelectField } from '@/components/ui';
import { deleteAccount, useProfile, useUpdateProfile } from '@/lib/api';
import { useBlock, useBlockedIds } from '@/lib/community';
import { BIOMETRIC_KEY } from '@/lib/lock';
import { colors, fonts, space } from '@/lib/theme';

export default function Settings() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const blocked = useBlockedIds();
  const block = useBlock();
  const [nameDraft, setName] = useState<string | null>(null);
  const name = nameDraft ?? profile.data?.full_name ?? '';
  const [biometric, setBiometric] = useState(false);
  const [canBiometric, setCanBiometric] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    (async () => {
      const hw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setCanBiometric(hw && enrolled);
      setBiometric((await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1');
    })().catch(() => undefined);
  }, []);

  async function toggleBiometric(next: boolean) {
    if (next) {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on app lock' });
      if (!res.success) return;
    }
    await SecureStore.setItemAsync(BIOMETRIC_KEY, next ? '1' : '0');
    setBiometric(next);
  }

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account and all your properties, leases, transactions, photos and chats. This cannot be undone. If you have a subscription, cancel it in your App Store or Google Play settings too.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (e) {
              setError(e);
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Screen>
      <ErrorNote error={error || update.error} />
      <Section title="Profile">
        <Field label="Name" value={name} onChangeText={setName} />
        <SelectField
          label="I am a…"
          value={profile.data?.user_type ?? 'investor'}
          options={[
            { value: 'investor', label: 'Real estate investor / landlord' },
            { value: 'homeowner', label: 'Homeowner' },
          ]}
          onChange={(user_type) => update.mutate({ user_type })}
        />
        <Button title="Save" variant="secondary" loading={update.isPending} onPress={() => update.mutate({ full_name: name.trim() })} />
      </Section>

      <Section title="Security">
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 15, flex: 1 }}>Lock with Face ID / fingerprint</Text>
            <Switch
              value={biometric}
              onValueChange={toggleBiometric}
              disabled={!canBiometric}
              trackColor={{ true: colors.gold, false: colors.border }}
              accessibilityLabel="Lock with Face ID or fingerprint"
            />
          </Row>
          {!canBiometric && <Muted style={{ marginTop: space.sm, fontSize: 12 }}>Set up Face ID or a fingerprint on this phone first.</Muted>}
        </Card>
      </Section>

      <Section title="Community">
        <Card>
          <Text style={{ color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 15 }}>
            {blocked.data?.length ? `You've blocked ${blocked.data.length} member${blocked.data.length === 1 ? '' : 's'}` : 'You haven\'t blocked anyone'}
          </Text>
          {(blocked.data?.length ?? 0) > 0 && (
            <Button
              title="Unblock everyone"
              variant="ghost"
              onPress={() =>
                Alert.alert('Unblock everyone?', 'Their posts and replies will show again.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Unblock', onPress: () => blocked.data?.forEach((id) => block.mutate({ userId: id, block: false })) },
                ])
              }
            />
          )}
        </Card>
      </Section>

      <Section title="Legal">
        <ListRow icon="document-text" title="Terms of Service" onPress={() => router.push('/legal/terms')} />
        <ListRow icon="shield-checkmark" title="Privacy Policy" onPress={() => router.push('/legal/privacy')} />
      </Section>

      <Section title="Danger zone">
        <Card style={{ borderColor: colors.red }}>
          <Muted style={{ marginBottom: space.md }}>Permanently delete your Keyhold account and all of its data.</Muted>
          <Button title="Delete account" variant="danger" icon="trash" onPress={confirmDelete} loading={deleting} />
        </Card>
      </Section>
    </Screen>
  );
}

