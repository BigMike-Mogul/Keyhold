import { router, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/components/EventForm';
import { Screen } from '@/components/ui';
import type { EventType } from '@/lib/types';

export default function NewEvent() {
  const params = useLocalSearchParams<{ propertyId?: string; at?: string; title?: string; type?: EventType; diagnosisId?: string }>();
  return (
    <Screen>
      <EventForm
        defaults={{
          propertyId: params.propertyId ?? null,
          at: params.at ? new Date(params.at) : undefined,
          title: params.title,
          type: params.type,
          diagnosisId: params.diagnosisId,
        }}
        onSaved={() => router.back()}
      />
    </Screen>
  );
}
