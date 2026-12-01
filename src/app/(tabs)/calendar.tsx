import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EventRow, colorForProperty } from '@/components/EventRow';
import { MonthGrid, sameDay } from '@/components/MonthGrid';
import { Card, ErrorNote, Fab, Muted, Screen, Section, Segmented } from '@/components/ui';
import { useEvents, useProperties } from '@/lib/api';
import { space } from '@/lib/theme';

export default function Calendar() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState<Date>(new Date());
  const [filter, setFilter] = useState<string>('all');
  const properties = useProperties();
  const range = useMemo(
    () => ({ from: new Date(month.getFullYear(), month.getMonth(), 1), to: new Date(month.getFullYear(), month.getMonth() + 1, 1) }),
    [month],
  );
  const events = useEvents(range, filter === 'all' ? undefined : filter);
  const props = useMemo(() => properties.data ?? [], [properties.data]);

  const dots = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const e of events.data ?? []) {
      const d = new Date(e.starts_at);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      (map[key] ??= []).push(colorForProperty(e.property_id, props));
    }
    return map;
  }, [events.data, props]);

  const dayEvents = (events.data ?? []).filter((e) => sameDay(new Date(e.starts_at), selected));
  const upcoming = (events.data ?? []).filter((e) => new Date(e.starts_at) >= new Date() && e.status === 'scheduled');

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={() => events.refetch()} refreshing={events.isRefetching}>
        {props.length > 1 && (
          <Segmented
            options={[{ value: 'all', label: 'All properties' }, ...props.map((p) => ({ value: p.id, label: p.name }))]}
            value={filter}
            onChange={setFilter}
          />
        )}
        <ErrorNote error={events.error} />
        <Card style={{ marginTop: space.sm }}>
          <MonthGrid month={month} selected={selected} onSelect={setSelected} onChangeMonth={setMonth} dots={dots} />
        </Card>
        <Section title={selected.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}>
          {dayEvents.length === 0 ? (
            <Muted>Nothing on this day.</Muted>
          ) : (
            dayEvents.map((e) => (
              <EventRow key={e.id} event={e} property={props.find((p) => p.id === e.property_id)} color={colorForProperty(e.property_id, props)} />
            ))
          )}
        </Section>
        {upcoming.length > 0 && (
          <Section title="Coming up this month">
            {upcoming.slice(0, 10).map((e) => (
              <EventRow key={e.id} event={e} property={props.find((p) => p.id === e.property_id)} color={colorForProperty(e.property_id, props)} />
            ))}
          </Section>
        )}
      </Screen>
      <Fab
        label="Add event"
        onPress={() => {
          const d = new Date(selected);
          d.setHours(9, 0, 0, 0);
          router.push(`/event/new?at=${encodeURIComponent(d.toISOString())}${filter !== 'all' ? `&propertyId=${filter}` : ''}`);
        }}
      />
    </View>
  );
}
