import { useState } from 'react';

import { useSaveEvent } from '@/lib/api';
import { success } from '@/lib/haptics';
import { cancelEventReminder, scheduleEventReminder } from '@/lib/notifications';
import type { EventType, ScheduledEvent } from '@/lib/types';

import { DateTimeField } from './DateField';
import { PropertyPicker } from './PropertyPicker';
import { Button, ErrorNote, Field, SelectField } from './ui';

export const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'rent_due', label: 'Rent due' },
  { value: 'lease', label: 'Lease' },
  { value: 'appointment', label: 'Appointment' },
  { value: 'other', label: 'Other' },
];

const REMINDERS: { value: string; label: string }[] = [
  { value: '0', label: 'No reminder' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
  { value: '10080', label: '1 week before' },
];

export function EventForm({
  initial,
  defaults,
  onSaved,
}: {
  initial?: ScheduledEvent;
  defaults?: { propertyId?: string | null; at?: Date; title?: string; type?: EventType; diagnosisId?: string };
  onSaved: (event: ScheduledEvent) => void;
}) {
  const save = useSaveEvent();
  const [title, setTitle] = useState(initial?.title ?? defaults?.title ?? '');
  const [type, setType] = useState<EventType>(initial?.type ?? defaults?.type ?? 'maintenance');
  const [propertyId, setPropertyId] = useState<string | null>(initial?.property_id ?? defaults?.propertyId ?? null);
  const [at, setAt] = useState<Date>(() => {
    if (initial) return new Date(initial.starts_at);
    if (defaults?.at) return defaults.at;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d;
  });
  const [reminder, setReminder] = useState(String(initial?.reminder_minutes ?? 1440));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setError(null);
    if (!title.trim()) return setError(new Error('Give the event a title.'));
    try {
      const reminderMinutes = Number(reminder) || null;
      const event = await save.mutateAsync({
        id: initial?.id,
        title: title.trim(),
        type,
        property_id: propertyId,
        starts_at: at.toISOString(),
        reminder_minutes: reminderMinutes,
        notes: notes.trim() || null,
        linked_diagnosis_id: initial?.linked_diagnosis_id ?? defaults?.diagnosisId ?? null,
      });
      if (reminderMinutes) await scheduleEventReminder(event).catch(() => false);
      else await cancelEventReminder(event.id);
      success();
      onSaved(event);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <ErrorNote error={error} />
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="Annual inspection" />
      <SelectField label="Type" value={type} options={EVENT_TYPES} onChange={setType} />
      <PropertyPicker value={propertyId} onChange={setPropertyId} optional />
      <DateTimeField label="When" value={at} onChange={setAt} />
      <SelectField label="Reminder" value={reminder} options={REMINDERS} onChange={setReminder} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title={initial ? 'Save changes' : 'Add to calendar'} onPress={submit} loading={save.isPending} />
    </>
  );
}
