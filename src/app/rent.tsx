import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { SwipeRow } from '@/components/SwipeRow';
import { Button, Card, EmptyState, ErrorNote, IconButton, Muted, Pill, Row, Screen, Skeleton, Stat } from '@/components/ui';
import { usePlan, useProperties } from '@/lib/api';
import { currentPeriod, useMarkRent, useRentPayments, useSendRentReminder } from '@/lib/api2';
import { money, shortDate } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';
import type { RentPayment } from '@/lib/types';

function shiftPeriod(period: string, by: number) {
  const [y, m] = period.split('-').map(Number);
  return currentPeriod(new Date(y, m - 1 + by, 1));
}

function periodLabel(period: string) {
  const [y, m] = period.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function Rent() {
  const plan = usePlan();
  const [period, setPeriod] = useState(currentPeriod());
  const payments = useRentPayments(period);
  const properties = useProperties();
  const mark = useMarkRent();
  const remind = useSendRentReminder();

  if (plan.data && !plan.data.rent_collection) {
    return (
      <Screen>
        <EmptyState
          icon="cash"
          title="Track every rent payment"
          message="Keyhold creates each month's rent charges from your leases, flags late payments, and can email your tenants a reminder. Included with Pro and Portfolio."
          action={<Button title="See plans" icon="diamond" onPress={() => router.push('/paywall')} />}
        />
      </Screen>
    );
  }

  const list = payments.data ?? [];
  const expected = list.reduce((s, p) => s + Number(p.amount), 0);
  const collected = list.filter((p) => p.status === 'paid').reduce((s, p) => s + Number(p.amount), 0);
  const overdue = list.filter((p) => p.status === 'overdue');

  function sendReminder(p: RentPayment) {
    if (!p.tenant_email) {
      Alert.alert('No tenant email', 'Add an email address to this lease first.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open lease', onPress: () => router.push(`/lease/${p.lease_id}`) },
      ]);
      return;
    }
    Alert.alert('Send a reminder?', `We'll email ${p.tenant_name} a polite reminder that ${money(Number(p.amount))} is past due.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send',
        onPress: async () => {
          try {
            await remind.mutateAsync(p.id);
            Alert.alert('Reminder sent', `${p.tenant_name} will get it shortly.`);
          } catch (e) {
            Alert.alert('Could not send', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);
  }

  return (
    <Screen onRefresh={() => payments.refetch()} refreshing={payments.isRefetching}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton icon="chevron-back" label="Previous month" color={colors.gold} onPress={() => setPeriod((p) => shiftPeriod(p, -1))} />
        <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 18 }}>{periodLabel(period)}</Text>
        <IconButton icon="chevron-forward" label="Next month" color={colors.gold} onPress={() => setPeriod((p) => shiftPeriod(p, 1))} />
      </Row>

      <Row style={{ flexWrap: 'wrap', marginTop: space.md }} gap={space.md}>
        <Stat label="Expected" value={money(expected)} />
        <Stat label="Collected" value={money(collected)} tone="good" />
        <Stat label="Outstanding" value={money(expected - collected)} tone={expected - collected > 0 ? 'bad' : undefined} />
        <Stat label="Overdue" value={String(overdue.length)} tone={overdue.length ? 'bad' : undefined} />
      </Row>

      <ErrorNote error={payments.error || mark.error} />
      {list.length > 0 && <Muted style={{ marginTop: space.lg, marginBottom: space.sm }}>Swipe left on a payment to mark it paid.</Muted>}

      {payments.isLoading ? (
        <Skeleton />
      ) : list.length === 0 ? (
        <EmptyState
          icon="document-text"
          title="No rent due this month"
          message="Charges are created from active leases that have a monthly rent. Add a lease to get started."
          action={<Button title="Add lease" icon="add" onPress={() => router.push('/lease/new')} />}
        />
      ) : (
        list.map((p) => (
          <SwipeRow key={p.id} enabled={p.status !== 'paid'} label="Paid" onSwipe={() => mark.mutate({ id: p.id, paid: true, period })}>
            <RentCard
              payment={p}
              propertyName={properties.data?.find((x) => x.id === p.property_id)?.name}
              onPaid={() => mark.mutate({ id: p.id, paid: true, period })}
              onUndo={() => mark.mutate({ id: p.id, paid: false, period })}
              onRemind={() => sendReminder(p)}
              reminding={remind.isPending && remind.variables === p.id}
            />
          </SwipeRow>
        ))
      )}
    </Screen>
  );
}

function RentCard({
  payment: p,
  propertyName,
  onPaid,
  onUndo,
  onRemind,
  reminding,
}: {
  payment: RentPayment;
  propertyName?: string;
  onPaid: () => void;
  onUndo: () => void;
  onRemind: () => void;
  reminding: boolean;
}) {
  const tone =
    p.status === 'paid'
      ? { color: colors.green, bg: colors.greenSoft, label: 'Paid' }
      : p.status === 'overdue'
        ? { color: colors.red, bg: colors.redSoft, label: 'Overdue' }
        : { color: colors.gold, bg: colors.goldSoft, label: 'Due' };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 }} numberOfLines={1}>
            {p.tenant_name}
          </Text>
          <Muted numberOfLines={1}>
            {propertyName ? `${propertyName} · ` : ''}
            {p.status === 'paid' ? `Paid ${shortDate(p.paid_date)}` : `Due ${shortDate(p.due_date)}`}
          </Muted>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 18 }}>{money(Number(p.amount))}</Text>
          <Pill label={tone.label} color={tone.color} bg={tone.bg} />
        </View>
      </Row>
      {p.reminder_sent_at && p.status !== 'paid' && (
        <Muted style={{ fontSize: 12, marginTop: space.sm }}>Reminder sent {shortDate(p.reminder_sent_at)}</Muted>
      )}
      <Row style={{ marginTop: space.md }} gap={space.sm}>
        {p.status === 'paid' ? (
          <Button title="Undo" variant="ghost" icon="arrow-undo" onPress={onUndo} style={{ flex: 1 }} />
        ) : (
          <>
            <Button title="Mark paid" icon="checkmark" onPress={onPaid} style={{ flex: 1 }} />
            {p.status === 'overdue' && (
              <Button title="Remind" icon="mail" variant="secondary" onPress={onRemind} loading={reminding} style={{ flex: 1 }} />
            )}
          </>
        )}
      </Row>
    </Card>
  );
}
