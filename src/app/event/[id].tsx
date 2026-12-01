import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';

import { EventForm } from '@/components/EventForm';
import { Button, ErrorNote, Loading, Row, Screen } from '@/components/ui';
import { useDeleteEvent, useSaveEvent } from '@/lib/api';
import { success } from '@/lib/haptics';
import { cancelEventReminder } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { space } from '@/lib/theme';
import type { ScheduledEvent } from '@/lib/types';

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useQuery({
    queryKey: ['events', 'one', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('scheduled_events').select('*').eq('id', id).single();
      if (error) throw new Error(error.message);
      return data as ScheduledEvent;
    },
  });
  const save = useSaveEvent();
  const remove = useDeleteEvent();

  if (event.isLoading) return <Loading />;
  if (!event.data)
    return (
      <Screen>
        <ErrorNote error={event.error ?? new Error('Event not found.')} />
      </Screen>
    );
  const e = event.data;

  return (
    <Screen>
      <Row gap={space.sm} style={{ marginBottom: space.lg }}>
        {e.status === 'scheduled' ? (
          <Button
            title="Mark done"
            icon="checkmark-circle"
            style={{ flex: 1 }}
            onPress={async () => {
              await save.mutateAsync({ id: e.id, status: 'done' });
              await cancelEventReminder(e.id);
              success();
              router.back();
            }}
          />
        ) : (
          <Button title="Reopen" icon="refresh" variant="secondary" style={{ flex: 1 }} onPress={() => save.mutate({ id: e.id, status: 'scheduled' })} />
        )}
        {e.linked_diagnosis_id && (
          <Button title="View issue" icon="construct" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/diagnosis/${e.linked_diagnosis_id}`)} />
        )}
      </Row>
      <EventForm initial={e} onSaved={() => router.back()} />
      <Button
        title="Delete event"
        variant="danger"
        icon="trash"
        style={{ marginTop: space.xl }}
        onPress={() =>
          Alert.alert('Delete event?', e.title, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                await remove.mutateAsync(e.id);
                await cancelEventReminder(e.id);
                router.back();
              },
            },
          ])
        }
      />
    </Screen>
  );
}
