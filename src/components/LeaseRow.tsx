import { router } from 'expo-router';

import { labelize, money, shortDate } from '@/lib/format';
import { effectiveLeaseStatus } from '@/lib/portfolio';
import { colors } from '@/lib/theme';
import type { Lease } from '@/lib/types';

import { ListRow, Pill } from './ui';

export function leaseStatusColors(status: Lease['status']) {
  switch (status) {
    case 'ending_soon':
      return { color: colors.orange, bg: 'rgba(251,146,60,0.12)' };
    case 'expired':
      return { color: colors.red, bg: colors.redSoft };
    case 'renewal_offered':
      return { color: colors.blue, bg: 'rgba(96,165,250,0.12)' };
    default:
      return { color: colors.green, bg: colors.greenSoft };
  }
}

export function LeaseRow({ lease, propertyName }: { lease: Lease; propertyName?: string }) {
  const status = effectiveLeaseStatus(lease);
  const c = leaseStatusColors(status);
  return (
    <ListRow
      icon="document-text"
      title={lease.tenant_name}
      subtitle={[
        propertyName,
        lease.monthly_rent ? `${money(lease.monthly_rent)}/mo` : null,
        lease.end_date ? `ends ${shortDate(lease.end_date)}` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      right={<Pill label={labelize(status)} color={c.color} bg={c.bg} />}
      onPress={() => router.push(`/lease/${lease.id}`)}
    />
  );
}
