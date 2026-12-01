import type { Lease, Property, Transaction } from './types';
import { daysUntil, parseDay } from './format';

export type MonthTotals = { key: string; label: string; income: number; expense: number };

/** Income and expenses for the last `months` months, oldest first. */
export function monthlyTotals(transactions: Transaction[], months = 6): MonthTotals[] {
  const now = new Date();
  const buckets: MonthTotals[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      income: 0,
      expense: 0,
    });
  }
  for (const t of transactions) {
    const b = buckets.find((x) => t.date.startsWith(x.key));
    if (!b) continue;
    if (t.kind === 'income') b.income += Number(t.amount);
    else b.expense += Number(t.amount);
  }
  return buckets;
}

export function categoryBreakdown(transactions: Transaction[]) {
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.kind !== 'expense') continue;
    map.set(t.category, (map.get(t.category) ?? 0) + Number(t.amount));
  }
  return [...map.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}

export function totals(transactions: Transaction[], sinceDay?: string) {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (sinceDay && t.date < sinceDay) continue;
    if (t.kind === 'income') income += Number(t.amount);
    else expense += Number(t.amount);
  }
  return { income, expense, net: income - expense };
}

export function portfolioSummary(properties: Property[], leases: Lease[]) {
  const value = properties.reduce((s, p) => s + Number(p.current_value ?? p.purchase_price ?? 0), 0);
  const debt = properties.reduce((s, p) => s + Number(p.mortgage_balance ?? 0), 0);
  const activeLeases = leases.filter((l) => l.status !== 'expired');
  const scheduledRent = activeLeases.reduce((s, l) => s + Number(l.monthly_rent ?? 0), 0);
  const vacant = properties.filter((p) => p.status === 'vacant').length;
  return { value, debt, equity: value - debt, scheduledRent, vacant };
}

/** Status shown to the user, computed from the end date so it stays current. */
export function effectiveLeaseStatus(lease: Lease): Lease['status'] {
  if (lease.status === 'renewal_offered') return lease.status;
  const days = daysUntil(lease.end_date);
  if (days === null) return lease.status;
  if (days < 0) return 'expired';
  if (days <= 60) return 'ending_soon';
  return 'active';
}

export function leasesEndingSoon(leases: Lease[], withinDays = 60) {
  return leases
    .filter((l) => {
      const d = daysUntil(l.end_date);
      return d !== null && d >= 0 && d <= withinDays;
    })
    .sort((a, b) => parseDay(a.end_date!).getTime() - parseDay(b.end_date!).getTime());
}
