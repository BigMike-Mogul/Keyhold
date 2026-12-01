import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';

import { leaseStatusColors } from '@/components/LeaseRow';
import {
  BottomSheet,
  Button,
  Card,
  ErrorNote,
  H1,
  ListRow,
  Loading,
  Muted,
  Notice,
  Pill,
  Row,
  Screen,
  Section,
  Stat,
} from '@/components/ui';
import { useAnalyzeLease, useDeleteLease, useLease, usePlan, useProperty, useSaveLease } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { daysUntil, labelize, money, shortDate } from '@/lib/format';
import { success } from '@/lib/haptics';
import { effectiveLeaseStatus } from '@/lib/portfolio';
import { pickImages, uploadFile, useSignedUrl } from '@/lib/upload';
import { colors, fonts, space } from '@/lib/theme';

export default function LeaseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const lease = useLease(id);
  const property = useProperty(lease.data?.property_id);
  const plan = usePlan();
  const save = useSaveLease();
  const analyze = useAnalyzeLease();
  const remove = useDeleteLease();
  const doc = useSignedUrl(lease.data?.document_path);
  const [sheet, setSheet] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (lease.isLoading) return <Loading />;
  if (!lease.data)
    return (
      <Screen>
        <ErrorNote error={lease.error ?? new Error('Lease not found.')} />
      </Screen>
    );
  const l = lease.data;
  const status = effectiveLeaseStatus(l);
  const c = leaseStatusColors(status);
  const left = daysUntil(l.end_date);

  async function attach(kind: 'pdf' | 'camera') {
    setSheet(false);
    setError(null);
    try {
      let uri: string | undefined;
      let type = 'application/pdf';
      if (kind === 'pdf') {
        const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
        if (result.canceled) return;
        uri = result.assets[0]?.uri;
      } else {
        [uri] = await pickImages('camera');
        type = 'image/jpeg';
      }
      if (!uri || !userId) return;
      setUploading(true);
      const path = await uploadFile(userId, uri, 'leases', type);
      await save.mutateAsync({ id: l.id, document_path: path, analysis: null });
      success();
    } catch (e) {
      setError(e);
    } finally {
      setUploading(false);
    }
  }

  async function runAnalysis() {
    if (!plan.data?.lease_analysis) {
      router.push('/paywall');
      return;
    }
    setError(null);
    try {
      await analyze.mutateAsync(l.id);
      success();
    } catch (e) {
      setError(e);
    }
  }

  function confirmDelete() {
    Alert.alert('Delete lease?', `${l.tenant_name}'s lease will be permanently deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await remove.mutateAsync(l.id);
          router.back();
        },
      },
    ]);
  }

  const a = l.analysis;

  return (
    <Screen onRefresh={() => lease.refetch()} refreshing={lease.isRefetching}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <H1>{l.tenant_name}</H1>
          <Muted>{property.data?.name}</Muted>
        </View>
        <Pill label={labelize(status)} color={c.color} bg={c.bg} />
      </Row>
      <ErrorNote error={error} />

      <Row style={{ flexWrap: 'wrap', marginTop: space.lg }} gap={space.md}>
        <Stat label="Rent / mo" value={money(l.monthly_rent)} />
        <Stat label="Deposit" value={money(l.deposit)} />
        <Stat label="Rent due" value={`Day ${l.rent_due_day ?? 1}`} />
        <Stat label="Starts" value={shortDate(l.start_date)} />
        <Stat label={left !== null && left >= 0 ? `Ends (${left} days)` : 'Ends'} value={shortDate(l.end_date)} />
      </Row>

      {(l.tenant_phone || l.tenant_email) && (
        <Row style={{ marginTop: space.lg }} gap={space.sm}>
          {l.tenant_phone && (
            <>
              <Button title="Call" icon="call" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${l.tenant_phone}`)} />
              <Button title="Text" icon="chatbubble" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`sms:${l.tenant_phone}`)} />
            </>
          )}
          {l.tenant_email && (
            <Button title="Email" icon="mail" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`mailto:${l.tenant_email}`)} />
          )}
        </Row>
      )}

      {l.status !== 'renewal_offered' && status !== 'expired' && (
        <Button
          title="Mark renewal offered"
          variant="ghost"
          icon="refresh"
          onPress={() => save.mutate({ id: l.id, status: 'renewal_offered' })}
        />
      )}

      <Section title="Lease document">
        {l.document_path ? (
          <ListRow icon="document-attach" title="Lease document" subtitle="Tap to open" onPress={() => doc.data && Linking.openURL(doc.data)} />
        ) : (
          <Muted style={{ marginBottom: space.md }}>Upload the lease so Holly can review it.</Muted>
        )}
        <Button
          title={l.document_path ? 'Replace document' : 'Upload lease'}
          icon="cloud-upload"
          variant="secondary"
          loading={uploading}
          onPress={() => setSheet(true)}
        />
        <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Add lease">
          <ListRow icon="document" title="Choose a PDF" onPress={() => attach('pdf')} />
          <ListRow icon="camera" title="Photograph a page" onPress={() => attach('camera')} />
        </BottomSheet>
      </Section>

      <Section title="Holly's lease review">
        {!a ? (
          <>
            <Muted style={{ marginBottom: space.md }}>
              Holly reads the lease, pulls out the key terms, and flags anything unusual in plain English.
            </Muted>
            <Button
              title={plan.data?.lease_analysis ? 'Review this lease' : 'Unlock lease review'}
              icon="sparkles"
              onPress={runAnalysis}
              loading={analyze.isPending}
              disabled={!l.document_path}
            />
            {analyze.isPending && <Muted style={{ marginTop: space.sm, textAlign: 'center' }}>Reading the lease… this takes about 20 seconds.</Muted>}
          </>
        ) : (
          <>
            <Card>
              <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
                <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 16 }}>Strictness</Text>
                <Text style={{ color: colors.gold, fontFamily: fonts.headingBold, fontSize: 22 }}>{a.strictness_score}/10</Text>
              </Row>
              <Muted>{a.strictness_reason}</Muted>
            </Card>
            <Card style={{ marginTop: space.md }}>
              <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, marginBottom: space.sm }}>Summary</Text>
              <Muted>{a.summary}</Muted>
            </Card>
            {a.key_terms.length > 0 && (
              <Card style={{ marginTop: space.md }}>
                {a.key_terms.map((t) => (
                  <Row key={t.label} style={{ justifyContent: 'space-between', paddingVertical: 6 }} gap={space.md}>
                    <Muted style={{ flex: 1 }}>{t.label}</Muted>
                    <Text style={{ color: colors.text, fontFamily: fonts.bodyMedium, flex: 1, textAlign: 'right' }}>{t.value}</Text>
                  </Row>
                ))}
              </Card>
            )}
            {a.flags.map((f, i) => (
              <Card key={i} style={{ marginTop: space.md, borderColor: f.severity === 'warning' ? colors.red : f.severity === 'caution' ? colors.orange : colors.border }}>
                <Text style={{ color: f.severity === 'warning' ? colors.red : f.severity === 'caution' ? colors.orange : colors.text, fontFamily: fonts.bodySemi }}>
                  {f.title}
                </Text>
                <Muted style={{ marginTop: 4 }}>{f.detail}</Muted>
              </Card>
            ))}
            {a.missing.length > 0 && (
              <Card style={{ marginTop: space.md }}>
                <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, marginBottom: 4 }}>Not covered in this lease</Text>
                {a.missing.map((m) => (
                  <Muted key={m}>• {m}</Muted>
                ))}
              </Card>
            )}
            <Button title="Run review again" variant="ghost" icon="refresh" onPress={runAnalysis} loading={analyze.isPending} />
          </>
        )}
        <Notice>This is not legal advice. Have an attorney review important leases.</Notice>
      </Section>

      {l.notes && (
        <Section title="Notes">
          <Card>
            <Muted>{l.notes}</Muted>
          </Card>
        </Section>
      )}

      <Button title="Delete lease" variant="danger" icon="trash" style={{ marginTop: space.xl }} onPress={confirmDelete} />
    </Screen>
  );
}
