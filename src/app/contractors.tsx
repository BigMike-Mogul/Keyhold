import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorNote, Field, Muted, Pill, Row, Screen, Segmented, Skeleton } from '@/components/ui';
import { useContractors } from '@/lib/api';
import { money } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';
import type { Contractor } from '@/lib/types';

const CATEGORIES = ['All', 'Plumbing', 'Electrical', 'HVAC', 'Roofing', 'Handyman', 'Appliance', 'Pest Control', 'General Contractor'];

export default function Contractors() {
  const params = useLocalSearchParams<{ category?: string }>();
  const initial = CATEGORIES.find((c) => c.toLowerCase() === (params.category ?? '').toLowerCase()) ?? 'All';
  const [category, setCategory] = useState(initial);
  const [search, setSearch] = useState('');
  const contractors = useContractors({ category: category === 'All' ? undefined : category, search: search.trim() || undefined });

  return (
    <Screen onRefresh={() => contractors.refetch()} refreshing={contractors.isRefetching}>
      <Field label="City or state" value={search} onChangeText={setSearch} placeholder="Fairfield, CT" autoCapitalize="words" />
      <Segmented options={CATEGORIES.map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} />
      <ErrorNote error={contractors.error} />
      <View style={{ marginTop: space.md }}>
        {contractors.isLoading ? (
          <Skeleton />
        ) : (contractors.data ?? []).length === 0 ? (
          <EmptyState icon="people" title="No contractors found" message="Try another area or category." />
        ) : (
          (contractors.data ?? []).map((c, i) => <ContractorCard key={c.id} contractor={c} top={i === 0} />)
        )}
      </View>
    </Screen>
  );
}

function ContractorCard({ contractor: c, top }: { contractor: Contractor; top: boolean }) {
  return (
    <Card style={{ marginBottom: space.md, borderColor: top ? colors.gold : colors.border }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 16, flex: 1 }} numberOfLines={1}>
          {c.name}
        </Text>
        {top && <Pill label="Top match" />}
      </Row>
      <Muted>
        {c.category} · {[c.city, c.state].filter(Boolean).join(', ')}
      </Muted>
      <Row style={{ marginTop: space.sm, flexWrap: 'wrap' }} gap={space.md}>
        <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi }}>★ {c.rating ?? '–'}</Text>
        <Muted>{c.review_count ?? 0} reviews</Muted>
        <Muted>{'$'.repeat(c.price_level ?? 2)}</Muted>
        {c.hourly_rate ? <Muted>{money(c.hourly_rate)}/hr</Muted> : null}
        {c.response_time ? <Muted>Replies {c.response_time}</Muted> : null}
      </Row>
      <Row style={{ marginTop: space.sm, flexWrap: 'wrap' }} gap={6}>
        {c.licensed_insured && <Pill label="Licensed & insured" color={colors.green} bg={colors.greenSoft} />}
        {c.offers_emergency && <Pill label="24/7 emergency" color={colors.red} bg={colors.redSoft} />}
        {c.badges.map((b) => (
          <Pill key={b} label={b} color={colors.textMuted} bg={colors.surfaceAlt} />
        ))}
      </Row>
      {c.services && c.services.length > 0 && (
        <View style={{ marginTop: space.md }}>
          {c.services.slice(0, 3).map((s) => (
            <Row key={s.name} style={{ justifyContent: 'space-between' }}>
              <Muted style={{ fontSize: 13 }}>{s.name}</Muted>
              <Muted style={{ fontSize: 13 }}>
                {money(s.low)}–{money(s.high)}
              </Muted>
            </Row>
          ))}
        </View>
      )}
      <Row style={{ marginTop: space.md }} gap={space.sm}>
        {c.phone && <Button title="Call" icon="call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${c.phone}`)} />}
        {c.email && <Button title="Email" icon="mail" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`mailto:${c.email}`)} />}
      </Row>
    </Card>
  );
}
