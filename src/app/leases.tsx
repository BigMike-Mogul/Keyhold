import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LeaseRow } from '@/components/LeaseRow';
import { Button, EmptyState, ErrorNote, Fab, Screen, Segmented, Skeleton } from '@/components/ui';
import { useLeases, useProperties } from '@/lib/api';
import { effectiveLeaseStatus } from '@/lib/portfolio';

type Filter = 'all' | 'active' | 'ending_soon' | 'expired';

export default function Leases() {
  const leases = useLeases();
  const properties = useProperties();
  const [filter, setFilter] = useState<Filter>('all');
  const list = (leases.data ?? []).filter((l) => filter === 'all' || effectiveLeaseStatus(l) === filter);

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={() => leases.refetch()} refreshing={leases.isRefetching}>
        <Segmented
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Active' },
            { value: 'ending_soon', label: 'Ending soon' },
            { value: 'expired', label: 'Expired' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <ErrorNote error={leases.error} />
        {leases.isLoading ? (
          <Skeleton />
        ) : list.length === 0 ? (
          <EmptyState
            icon="document-text"
            title="No leases here"
            message="Add a lease to track rent, end dates and get Holly's review."
            action={<Button title="Add lease" icon="add" onPress={() => router.push('/lease/new')} />}
          />
        ) : (
          list.map((l) => <LeaseRow key={l.id} lease={l} propertyName={properties.data?.find((p) => p.id === l.property_id)?.name} />)
        )}
      </Screen>
      <Fab label="Add lease" onPress={() => router.push('/lease/new')} />
    </View>
  );
}
