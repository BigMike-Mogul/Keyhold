import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, ErrorNote, Field, ListRow, Loading, Muted, Notice, Row, Screen, Section } from '@/components/ui';
import { useLeases } from '@/lib/api';
import { gmailConnectUrl, useEmailLog, useGmailDisconnect, useGmailStatus, useSendEmail } from '@/lib/api2';
import { shortDate } from '@/lib/format';
import { success } from '@/lib/haptics';
import { colors, fonts, radius, space } from '@/lib/theme';

export default function Email() {
  const params = useLocalSearchParams<{ to?: string; subject?: string; gmail?: string }>();
  const status = useGmailStatus();
  const disconnect = useGmailDisconnect();
  const send = useSendEmail();
  const log = useEmailLog();
  const leases = useLeases();
  const [to, setTo] = useState(params.to ?? '');
  const [subject, setSubject] = useState(params.subject ?? '');
  const [body, setBody] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const tenants = useMemo(() => {
    const seen = new Set<string>();
    return (leases.data ?? [])
      .filter((l) => l.tenant_email && !seen.has(l.tenant_email) && seen.add(l.tenant_email))
      .map((l) => ({ name: l.tenant_name, email: l.tenant_email! }));
  }, [leases.data]);
  const matches = to.trim() ? tenants.filter((t) => `${t.name} ${t.email}`.toLowerCase().includes(to.toLowerCase()) && t.email !== to) : tenants;

  async function connect() {
    setError(null);
    setConnecting(true);
    try {
      const url = await gmailConnectUrl();
      // Opens Google in the system browser; it returns to keyhold://email when done.
      const result = await WebBrowser.openAuthSessionAsync(url, 'keyhold://email');
      if (result.type === 'success' && result.url.includes('gmail=connected')) success();
      else if (result.type === 'success') setError(new Error('Gmail was not connected. Make sure you allow "Send email on your behalf".'));
      await status.refetch();
    } catch (e) {
      setError(e);
    } finally {
      setConnecting(false);
    }
  }

  async function submit() {
    setError(null);
    try {
      await send.mutateAsync({ to: to.trim(), subject: subject.trim(), body });
      success();
      setSubject('');
      setBody('');
      Alert.alert('Sent', `Your email to ${to.trim()} is on its way.`);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen onRefresh={() => { status.refetch(); log.refetch(); }} refreshing={status.isRefetching}>
      <ErrorNote error={error || status.error} />
      {status.isLoading ? (
        <Loading />
      ) : status.data?.connected ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Muted style={{ fontSize: 12 }}>Sending from</Muted>
              <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15 }}>{status.data.email}</Text>
            </View>
            <Button
              title="Disconnect"
              variant="ghost"
              onPress={() =>
                Alert.alert('Disconnect Gmail?', 'Keyhold will stop sending from this address.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Disconnect', style: 'destructive', onPress: () => disconnect.mutate() },
                ])
              }
            />
          </Row>
        </Card>
      ) : (
        <Card>
          <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 17 }}>Send from your own Gmail</Text>
          <Muted style={{ marginTop: space.sm, marginBottom: space.md }}>
            Connect Gmail so emails and rent reminders come from your address and replies land in your inbox. Keyhold can only send; it cannot read your mail.
          </Muted>
          <Button title="Connect Gmail" icon="logo-google" onPress={connect} loading={connecting} />
        </Card>
      )}

      {status.data?.connected && (
        <Section title="New email">
          <Field label="To" value={to} onChangeText={setTo} keyboardType="email-address" autoCapitalize="none" placeholder="tenant@email.com" />
          {matches.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, marginTop: -space.sm, marginBottom: space.lg }}>
              {matches.slice(0, 8).map((t) => (
                <Pressable
                  key={t.email}
                  accessibilityRole="button"
                  onPress={() => setTo(t.email)}
                  style={{ paddingHorizontal: space.md, minHeight: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }}
                >
                  <Text style={{ color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 13 }}>{t.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={200} />
          <Field label="Message" value={body} onChangeText={setBody} multiline maxLength={5000} />
          <Button title="Send" icon="send" onPress={submit} loading={send.isPending} disabled={!to.trim() || !subject.trim() || !body.trim()} />
        </Section>
      )}

      <Notice>Rent reminders use your Gmail when it&apos;s connected. Otherwise they come from Keyhold, and tenant replies go to your login email.</Notice>

      {(log.data ?? []).length > 0 && (
        <Section title="Recently sent">
          {(log.data ?? []).map((m) => (
            <ListRow
              key={m.id}
              icon={m.kind === 'rent_reminder' ? 'cash' : 'mail'}
              title={m.subject}
              subtitle={`${m.to_email} · ${shortDate(m.created_at)} · ${m.via === 'gmail' ? 'Gmail' : 'Keyhold'}`}
            />
          ))}
        </Section>
      )}
    </Screen>
  );
}
