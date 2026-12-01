import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';

import { CategoryBars, IncomeExpenseChart } from '@/components/Charts';
import { EventRow } from '@/components/EventRow';
import { LeaseRow } from '@/components/LeaseRow';
import { PROPERTY_TYPES } from '@/components/PropertyForm';
import { TransactionRow } from '@/components/TransactionRow';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  H1,
  IconButton,
  ListRow,
  Loading,
  Muted,
  Pill,
  Row,
  Screen,
  Section,
  Segmented,
  Stat,
} from '@/components/ui';
import {
  useDeleteProperty,
  useDeleteUnit,
  useDiagnoses,
  useEvents,
  useLeases,
  useProperty,
  useSaveUnit,
  useTransactions,
  useUnits,
} from '@/lib/api';
import { compactMoney, labelize, money, num } from '@/lib/format';
import { categoryBreakdown, monthlyTotals, totals } from '@/lib/portfolio';
import { useSignedUrl } from '@/lib/upload';
import { colors, fonts, radius, space } from '@/lib/theme';

type Tab = 'overview' | 'units' | 'leases' | 'cashflow' | 'maintenance' | 'calendar';

const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'units', label: 'Units' },
  { value: 'leases', label: 'Leases' },
  { value: 'cashflow', label: 'Cash flow' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'calendar', label: 'Calendar' },
];

export default function PropertyDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const property = useProperty(id);
  const [tab, setTab] = useState<Tab>('overview');
  const image = useSignedUrl(property.data?.image_path);
  const remove = useDeleteProperty();

  if (property.isLoading) return <Loading />;
  if (!property.data)
    return (
      <Screen>
        <ErrorNote error={property.error ?? new Error('Property not found.')} />
      </Screen>
    );

  const p = property.data;

  function confirmDelete() {
    Alert.alert('Delete property?', `This permanently deletes ${p.name} and its units, leases, transactions and events.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await remove.mutateAsync(p.id);
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton icon="create-outline" label="Edit property" color={colors.gold} onPress={() => router.push(`/property/edit/${p.id}`)} />
          ),
        }}
      />
      {image.data && (
        <Image source={{ uri: image.data }} style={{ height: 180, borderRadius: radius.lg, marginBottom: space.lg }} />
      )}
      <H1>{p.name}</H1>
      <Muted>{[p.address, p.city, p.state].filter(Boolean).join(', ') || 'No address'}</Muted>
      <Row style={{ marginTop: space.sm }}>
        <Pill label={PROPERTY_TYPES.find((t) => t.value === p.type)?.label ?? ''} />
        <Pill label={labelize(p.status)} color={colors.textMuted} bg={colors.surfaceAlt} />
      </Row>
      <Segmented options={TABS} value={tab} onChange={setTab} />

      {tab === 'overview' && (
        <View>
          <Row style={{ flexWrap: 'wrap', marginTop: space.md }} gap={space.md}>
            <Stat label="Value" value={compactMoney(Number(p.current_value ?? p.purchase_price ?? 0))} />
            <Stat label="Equity" value={compactMoney(Number(p.current_value ?? p.purchase_price ?? 0) - Number(p.mortgage_balance ?? 0))} />
            <Stat label="Rent / mo" value={money(p.monthly_rent)} />
            <Stat label="Purchase price" value={money(p.purchase_price)} />
          </Row>
          <Card style={{ marginTop: space.lg }}>
            <Row gap={space.xl}>
              <Detail label="Beds" value={p.beds} />
              <Detail label="Baths" value={p.baths} />
              <Detail label="Sq ft" value={p.sqft?.toLocaleString()} />
            </Row>
          </Card>
          {p.notes && (
            <Section title="Notes">
              <Card>
                <Muted>{p.notes}</Muted>
              </Card>
            </Section>
          )}
          <Section title="Quick add">
            <Row gap={space.sm} style={{ flexWrap: 'wrap' }}>
              <Button title="Lease" icon="document-text" variant="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/lease/new?propertyId=${p.id}`)} />
              <Button title="Income / expense" icon="cash" variant="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/transaction/new?propertyId=${p.id}`)} />
              <Button title="Diagnose issue" icon="camera" variant="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/diagnosis/new?propertyId=${p.id}`)} />
              <Button title="Event" icon="calendar" variant="secondary" style={{ flexGrow: 1 }} onPress={() => router.push(`/event/new?propertyId=${p.id}`)} />
            </Row>
          </Section>
          <Button title="Delete property" variant="danger" icon="trash" style={{ marginTop: space.xxl }} onPress={confirmDelete} loading={remove.isPending} />
        </View>
      )}
      {tab === 'units' && <UnitsTab propertyId={p.id} />}
      {tab === 'leases' && <LeasesTab propertyId={p.id} />}
      {tab === 'cashflow' && <CashflowTab propertyId={p.id} />}
      {tab === 'maintenance' && <MaintenanceTab propertyId={p.id} />}
      {tab === 'calendar' && <CalendarTab propertyId={p.id} />}
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: unknown }) {
  return (
    <View>
      <Muted style={{ fontSize: 12 }}>{label}</Muted>
      <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 17 }}>{value ? String(value) : '—'}</Text>
    </View>
  );
}

function UnitsTab({ propertyId }: { propertyId: string }) {
  const units = useUnits(propertyId);
  const save = useSaveUnit();
  const remove = useDeleteUnit();
  const [label, setLabel] = useState('');
  const [rent, setRent] = useState('');

  async function add() {
    if (!label.trim()) return;
    await save.mutateAsync({ property_id: propertyId, label: label.trim(), monthly_rent: num(rent) });
    setLabel('');
    setRent('');
  }

  return (
    <View style={{ marginTop: space.md }}>
      <Muted style={{ marginBottom: space.md }}>For multi-family buildings. Leases, money and maintenance can be linked to a unit.</Muted>
      <ErrorNote error={units.error || save.error} />
      {(units.data ?? []).map((u) => (
        <ListRow
          key={u.id}
          icon="grid"
          title={u.label}
          subtitle={u.monthly_rent ? `${money(u.monthly_rent)}/mo` : undefined}
          right={
            <IconButton
              icon="trash-outline"
              label={`Delete ${u.label}`}
              color={colors.textMuted}
              onPress={() =>
                Alert.alert('Delete unit?', u.label, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(u.id) },
                ])
              }
            />
          }
        />
      ))}
      <Card style={{ marginTop: space.md }}>
        <Row gap={space.md}>
          <View style={{ flex: 1 }}>
            <Field label="Unit name" value={label} onChangeText={setLabel} placeholder="Unit 2B" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Rent / mo" value={rent} onChangeText={setRent} keyboardType="decimal-pad" placeholder="$" />
          </View>
        </Row>
        <Button title="Add unit" icon="add" onPress={add} loading={save.isPending} />
      </Card>
    </View>
  );
}

function LeasesTab({ propertyId }: { propertyId: string }) {
  const leases = useLeases(propertyId);
  return (
    <View style={{ marginTop: space.md }}>
      <ErrorNote error={leases.error} />
      {(leases.data ?? []).length === 0 && !leases.isLoading && <Muted style={{ marginBottom: space.md }}>No leases yet.</Muted>}
      {(leases.data ?? []).map((l) => (
        <LeaseRow key={l.id} lease={l} />
      ))}
      <Button title="Add lease" icon="add" style={{ marginTop: space.md }} onPress={() => router.push(`/lease/new?propertyId=${propertyId}`)} />
    </View>
  );
}

function CashflowTab({ propertyId }: { propertyId: string }) {
  const txs = useTransactions(propertyId);
  const list = txs.data ?? [];
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const ytd = totals(list, yearStart);
  return (
    <View style={{ marginTop: space.md }}>
      <ErrorNote error={txs.error} />
      <Row style={{ flexWrap: 'wrap' }} gap={space.md}>
        <Stat label="Income (YTD)" value={compactMoney(ytd.income)} />
        <Stat label="Expenses (YTD)" value={compactMoney(ytd.expense)} />
        <Stat label="Net (YTD)" value={money(ytd.net)} tone={ytd.net >= 0 ? 'good' : 'bad'} />
      </Row>
      {list.length > 0 && (
        <>
          <Section title="Last 6 months">
            <Card>
              <IncomeExpenseChart data={monthlyTotals(list)} />
            </Card>
          </Section>
          <Section title="Where the money goes">
            <Card>
              <CategoryBars data={categoryBreakdown(list)} />
            </Card>
          </Section>
        </>
      )}
      <Section
        title="Transactions"
        action={<Button title="Add" icon="add" variant="ghost" onPress={() => router.push(`/transaction/new?propertyId=${propertyId}`)} />}
      >
        {list.length === 0 && <Muted>No transactions yet. Add rent you&apos;ve collected and bills you&apos;ve paid.</Muted>}
        {list.slice(0, 50).map((t) => (
          <TransactionRow key={t.id} transaction={t} />
        ))}
      </Section>
    </View>
  );
}

function MaintenanceTab({ propertyId }: { propertyId: string }) {
  const diagnoses = useDiagnoses(propertyId);
  return (
    <View style={{ marginTop: space.md }}>
      <ErrorNote error={diagnoses.error} />
      <Button title="Diagnose a new issue" icon="camera" onPress={() => router.push(`/diagnosis/new?propertyId=${propertyId}`)} />
      <View style={{ marginTop: space.lg }}>
        {(diagnoses.data ?? []).length === 0 && !diagnoses.isLoading && <Muted>No issues logged for this property.</Muted>}
        {(diagnoses.data ?? []).map((d) => (
          <ListRow
            key={d.id}
            icon="construct"
            title={d.title}
            subtitle={`${d.severity_label ?? ''} · ${labelize(d.status)}`}
            onPress={() => router.push(`/diagnosis/${d.id}`)}
          />
        ))}
      </View>
    </View>
  );
}

function CalendarTab({ propertyId }: { propertyId: string }) {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setFullYear(to.getFullYear() + 1);
  const events = useEvents({ from, to }, propertyId);
  return (
    <View style={{ marginTop: space.md }}>
      <ErrorNote error={events.error} />
      <Button title="Add event" icon="add" onPress={() => router.push(`/event/new?propertyId=${propertyId}`)} />
      <View style={{ marginTop: space.lg }}>
        {(events.data ?? []).length === 0 && !events.isLoading && <Muted>Nothing scheduled.</Muted>}
        {(events.data ?? []).slice(0, 30).map((e) => (
          <EventRow key={e.id} event={e} />
        ))}
      </View>
    </View>
  );
}
