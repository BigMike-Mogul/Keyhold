import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { IncomeExpenseChart } from '@/components/Charts';
import { EventRow } from '@/components/EventRow';
import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  H1,
  ListRow,
  Muted,
  Pill,
  Row,
  Screen,
  Section,
  Skeleton,
  Stat,
} from '@/components/ui';
import { useDiagnoses, useEvents, useLeases, usePlan, useProfile, useProperties, useTransactions } from '@/lib/api';
import { useOverdueRent } from '@/lib/api2';
import { compactMoney, daysUntil, labelize, money, shortDate, toDay } from '@/lib/format';
import { leasesEndingSoon, monthlyTotals, portfolioSummary, totals } from '@/lib/portfolio';
import { colors, space } from '@/lib/theme';

export default function Home() {
  const profile = useProfile();
  const plan = usePlan();
  const properties = useProperties();
  const leases = useLeases();
  const transactions = useTransactions();
  const diagnoses = useDiagnoses();
  const weekRange = useMemo(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    return { from, to };
  }, []);
  const events = useEvents(weekRange);
  const overdueRent = useOverdueRent();

  const loading = properties.isLoading || leases.isLoading || transactions.isLoading;
  const refreshing = properties.isRefetching || transactions.isRefetching;
  const refresh = () => {
    properties.refetch();
    leases.refetch();
    transactions.refetch();
    diagnoses.refetch();
    events.refetch();
    plan.refetch();
    overdueRent.refetch();
  };

  const props = properties.data ?? [];
  const txs = transactions.data ?? [];
  const summary = portfolioSummary(props, leases.data ?? []);
  const monthStart = toDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const thisMonth = totals(txs, monthStart);
  const chart = monthlyTotals(txs, 6);
  const ending = leasesEndingSoon(leases.data ?? []);
  const openIssues = (diagnoses.data ?? []).filter((d) => d.status !== 'resolved');
  const overdue = plan.data?.rent_collection ? (overdueRent.data ?? []) : [];
  const firstName = profile.data?.full_name?.split(' ')[0];

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <Muted>{greeting()}{firstName ? `, ${firstName}` : ''}</Muted>
          <H1>Your portfolio</H1>
        </View>
        {plan.data && (
          <Pill
            label={plan.data.plan === 'free' ? 'Free' : labelize(plan.data.plan)}
            color={plan.data.plan === 'free' ? colors.textMuted : colors.gold}
            bg={plan.data.plan === 'free' ? colors.surfaceAlt : colors.goldSoft}
          />
        )}
      </Row>

      <ErrorNote error={properties.error || transactions.error} />

      {loading ? (
        <View style={{ marginTop: space.xl }}>
          <Skeleton rows={4} />
        </View>
      ) : props.length === 0 ? (
        <EmptyState
          icon="business"
          title="Add your first property"
          message="Start with one home or rental. Keyhold will set up a maintenance schedule for it automatically."
          action={<Button title="Add property" icon="add" onPress={() => router.push('/property/new')} />}
        />
      ) : (
        <>
          <Row style={{ flexWrap: 'wrap', marginTop: space.xl }} gap={space.md}>
            <Stat label="Properties" value={String(props.length)} />
            <Stat label="Est. equity" value={compactMoney(summary.equity)} />
            <Stat label="Net this month" value={money(thisMonth.net)} tone={thisMonth.net >= 0 ? 'good' : 'bad'} />
            <Stat label="Scheduled rent / mo" value={compactMoney(summary.scheduledRent)} />
          </Row>

          <Section title="This week" action={<Button title="Calendar" variant="ghost" onPress={() => router.push('/(tabs)/calendar')} />}>
            {(events.data ?? []).length === 0 ? (
              <Card>
                <Muted>Nothing scheduled in the next 7 days.</Muted>
              </Card>
            ) : (
              (events.data ?? []).slice(0, 5).map((e) => (
                <EventRow key={e.id} event={e} property={props.find((p) => p.id === e.property_id)} />
              ))
            )}
          </Section>

          {(ending.length > 0 || openIssues.length > 0 || summary.vacant > 0 || overdue.length > 0) && (
            <Section title="Needs attention">
              {overdue.length > 0 && (
                <ListRow
                  icon="alert-circle"
                  title={`${overdue.length} rent payment${overdue.length === 1 ? '' : 's'} overdue`}
                  subtitle={`${money(overdue.reduce((s, p) => s + Number(p.amount), 0))} outstanding · tap to remind tenants`}
                  onPress={() => router.push('/rent')}
                />
              )}
              {ending.map((l) => (
                <ListRow
                  key={l.id}
                  icon="document-text"
                  title={`${l.tenant_name}'s lease ends ${shortDate(l.end_date)}`}
                  subtitle={`${daysUntil(l.end_date)} days left · ${props.find((p) => p.id === l.property_id)?.name ?? ''}`}
                  onPress={() => router.push(`/lease/${l.id}`)}
                />
              ))}
              {openIssues.slice(0, 3).map((d) => (
                <ListRow
                  key={d.id}
                  icon="construct"
                  title={d.title}
                  subtitle={`${d.severity_label ?? 'Open'} · ${labelize(d.status)}`}
                  onPress={() => router.push(`/diagnosis/${d.id}`)}
                />
              ))}
              {summary.vacant > 0 && (
                <ListRow icon="home" title={`${summary.vacant} vacant ${summary.vacant === 1 ? 'property' : 'properties'}`} subtitle="Every empty month costs you rent." onPress={() => router.push('/(tabs)/properties')} />
              )}
            </Section>
          )}

          <Section title="Cash flow" action={<Button title="Add" variant="ghost" icon="add" onPress={() => router.push('/transaction/new')} />}>
            <Card>
              {txs.length === 0 ? (
                <Muted>Add rent and expenses to see your cash flow here.</Muted>
              ) : (
                <IncomeExpenseChart data={chart} />
              )}
            </Card>
          </Section>

          <Section title="Quick actions">
            <Row gap={space.md}>
              <Button title="Diagnose" icon="camera" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/diagnosis/new')} />
              <Button title="Ask Holly" icon="sparkles" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/(tabs)/holly')} />
            </Row>
          </Section>
        </>
      )}
    </Screen>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
