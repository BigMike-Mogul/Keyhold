import { router, useLocalSearchParams } from 'expo-router';
import { Image, Linking, ScrollView, Text, View } from 'react-native';

import {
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
  Segmented,
  Stat,
} from '@/components/ui';
import { contractorScore, useContractors, useDiagnosis, useUpdateDiagnosisStatus } from '@/lib/api';
import { money } from '@/lib/format';
import { useSignedUrl } from '@/lib/upload';
import { colors, fonts, radius, space } from '@/lib/theme';
import type { DiagnosisStatus } from '@/lib/types';

const STATUSES: { value: DiagnosisStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'monitoring', label: 'Monitoring' },
  { value: 'repair_scheduled', label: 'Repair scheduled' },
  { value: 'resolved', label: 'Resolved' },
];

function severityColor(score: number | null) {
  if (!score) return colors.textMuted;
  if (score >= 5) return colors.red;
  if (score >= 4) return colors.orange;
  if (score >= 3) return colors.gold;
  return colors.green;
}

export default function DiagnosisDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const diagnosis = useDiagnosis(id);
  const setStatus = useUpdateDiagnosisStatus();
  const contractors = useContractors({ category: diagnosis.data?.category ?? undefined });

  if (diagnosis.isLoading) return <Loading />;
  if (!diagnosis.data)
    return (
      <Screen>
        <ErrorNote error={diagnosis.error ?? new Error('Not found.')} />
      </Screen>
    );
  const d = diagnosis.data;
  const sevColor = severityColor(d.severity_score);
  const emergency = (d.severity_score ?? 0) >= 5;
  const topContractors = (contractors.data ?? []).sort((a, b) => contractorScore(b) - contractorScore(a)).slice(0, 3);
  const diy = d.diy_option;

  return (
    <Screen onRefresh={() => diagnosis.refetch()} refreshing={diagnosis.isRefetching}>
      {emergency && (
        <View style={{ backgroundColor: colors.red, borderRadius: radius.md, padding: space.lg, marginBottom: space.lg }}>
          <Text style={{ color: '#fff', fontFamily: fonts.headingBold, fontSize: 17 }}>This looks like an emergency</Text>
          <Text style={{ color: '#fff', fontFamily: fonts.body, marginTop: 4 }}>
            For gas leaks, fire, or immediate danger, leave the home and call 911.
          </Text>
          {topContractors[0]?.phone && (
            <Button
              title={`Call ${topContractors[0].name}`}
              icon="call"
              variant="secondary"
              style={{ marginTop: space.md }}
              onPress={() => Linking.openURL(`tel:${topContractors[0].phone}`)}
            />
          )}
        </View>
      )}

      <Photos paths={d.image_paths} />
      <H1>{d.title}</H1>
      <Row style={{ marginTop: space.sm, flexWrap: 'wrap' }}>
        {d.category && <Pill label={d.category} />}
        <Pill label={`${d.severity_label ?? 'Severity'} · ${d.severity_score ?? '?'}/5`} color={sevColor} bg={colors.surfaceAlt} />
      </Row>

      <Segmented options={STATUSES} value={d.status} onChange={(status) => setStatus.mutate({ id: d.id, status })} />

      <Row style={{ flexWrap: 'wrap', marginTop: space.md }} gap={space.md}>
        <Stat label="Fix within" value={d.urgency_window ?? '—'} />
        <Stat label="Est. cost" value={d.cost_low != null ? `${money(d.cost_low)}–${money(d.cost_high)}` : '—'} />
      </Row>

      {d.summary && (
        <Section title="What's going on">
          <Card>
            <Text style={{ color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 }}>{d.summary}</Text>
            {d.detailed_analysis && <Muted style={{ marginTop: space.md }}>{d.detailed_analysis}</Muted>}
          </Card>
        </Section>
      )}

      {d.safety_notes && <Notice icon="warning" tone={emergency ? 'danger' : 'info'}>{d.safety_notes}</Notice>}

      {d.recommended_actions && d.recommended_actions.length > 0 && (
        <Section title="What to do">
          <Card>
            {d.recommended_actions.map((a, i) => (
              <Row key={i} style={{ alignItems: 'flex-start', marginBottom: space.sm }} gap={space.sm}>
                <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi }}>{i + 1}.</Text>
                <Text style={{ color: colors.text, fontFamily: fonts.body, flex: 1, lineHeight: 21 }}>{a}</Text>
              </Row>
            ))}
          </Card>
        </Section>
      )}

      {diy && diy.viable && (
        <Section title="Do it yourself">
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pill label={diy.difficulty} />
              <Text style={{ color: colors.green, fontFamily: fonts.bodySemi }}>
                Save about {money(Math.max(0, (diy.hire_cost_estimate ?? 0) - (diy.materials_total ?? 0)))}
              </Text>
            </Row>
            <Muted style={{ marginTop: space.md }}>{diy.overview}</Muted>
            <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, marginTop: space.lg, marginBottom: space.sm }}>Materials</Text>
            {diy.materials.map((m) => (
              <Row key={m.item} style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
                <Muted style={{ flex: 1 }}>{m.item}</Muted>
                <Text style={{ color: colors.text, fontFamily: fonts.body }}>{money(m.cost)}</Text>
              </Row>
            ))}
            <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: space.sm, paddingTop: space.sm }}>
              <Text style={{ color: colors.text, fontFamily: fonts.bodySemi }}>Materials total</Text>
              <Text style={{ color: colors.text, fontFamily: fonts.bodySemi }}>{money(diy.materials_total)}</Text>
            </Row>
            <Muted style={{ fontSize: 12, marginTop: 4 }}>vs. about {money(diy.hire_cost_estimate)} to hire a pro</Muted>
            <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, marginTop: space.lg, marginBottom: space.sm }}>Steps</Text>
            {diy.steps.map((s, i) => (
              <Row key={i} style={{ alignItems: 'flex-start', marginBottom: space.sm }} gap={space.sm}>
                <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi }}>{i + 1}.</Text>
                <Text style={{ color: colors.text, fontFamily: fonts.body, flex: 1, lineHeight: 21 }}>{s}</Text>
              </Row>
            ))}
          </Card>
        </Section>
      )}
      {diy && !diy.viable && <Notice>Not a DIY job: {diy.reason}</Notice>}

      <Button
        title="Schedule repair"
        icon="calendar"
        style={{ marginTop: space.xl }}
        onPress={() =>
          router.push(
            `/event/new?type=maintenance&diagnosisId=${d.id}&title=${encodeURIComponent(`Repair: ${d.title}`)}${d.property_id ? `&propertyId=${d.property_id}` : ''}`,
          )
        }
      />

      {d.needs_contractor !== false && (
        <Section title="Contractors who can help" action={<Button title="See all" variant="ghost" onPress={() => router.push(`/contractors?category=${encodeURIComponent(d.category ?? '')}`)} />}>
          {topContractors.length === 0 ? (
            <Muted>No matching contractors in the directory yet.</Muted>
          ) : (
            topContractors.map((c) => (
              <ListRow
                key={c.id}
                icon="person"
                title={c.name}
                subtitle={`★ ${c.rating ?? '–'} (${c.review_count ?? 0}) · ${'$'.repeat(c.price_level ?? 2)} · ${c.city ?? ''}`}
                onPress={() => c.phone && Linking.openURL(`tel:${c.phone}`)}
              />
            ))
          )}
        </Section>
      )}

      <Notice>This is AI guidance, not a professional inspection. Costs are rough estimates and vary by area.</Notice>
    </Screen>
  );
}

function Photos({ paths }: { paths: string[] }) {
  if (paths.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, marginBottom: space.lg }}>
      {paths.map((p) => (
        <Photo key={p} path={p} />
      ))}
    </ScrollView>
  );
}

function Photo({ path }: { path: string }) {
  const url = useSignedUrl(path);
  return (
    <View style={{ width: 220, height: 160, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' }}>
      {url.data && <Image source={{ uri: url.data }} style={{ width: '100%', height: '100%' }} />}
    </View>
  );
}
