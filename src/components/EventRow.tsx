import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { labelize, timeOfDay } from '@/lib/format';
import { colors, fonts, propertyColors, space } from '@/lib/theme';
import type { EventType, Property, ScheduledEvent } from '@/lib/types';

import { Card, Muted, Row, type IconName } from './ui';

export const EVENT_ICONS: Record<EventType, IconName> = {
  maintenance: 'build',
  inspection: 'search',
  rent_due: 'cash',
  lease: 'document-text',
  appointment: 'people',
  other: 'calendar',
};

export function colorForProperty(propertyId: string | null, properties: Property[]) {
  if (!propertyId) return colors.textMuted;
  const index = properties.findIndex((p) => p.id === propertyId);
  return propertyColors[(index < 0 ? 0 : index) % propertyColors.length];
}

export function EventRow({ event, property, color }: { event: ScheduledEvent; property?: Property; color?: string }) {
  const date = new Date(event.starts_at);
  const done = event.status !== 'scheduled';
  return (
    <Card onPress={() => router.push(`/event/${event.id}`)} style={{ marginBottom: space.sm, opacity: done ? 0.55 : 1 }}>
      <Row gap={space.md}>
        <View style={{ width: 46, alignItems: 'center' }}>
          <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi, fontSize: 12 }}>
            {date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}
          </Text>
          <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 20 }}>{date.getDate()}</Text>
        </View>
        <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: color ?? colors.gold }} />
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15, textDecorationLine: done ? 'line-through' : 'none' }}
            numberOfLines={1}
          >
            {event.title}
          </Text>
          <Muted numberOfLines={1}>
            {timeOfDay(date)} · {labelize(event.type)}
            {property ? ` · ${property.name}` : ''}
          </Muted>
        </View>
        <Ionicons name={EVENT_ICONS[event.type]} size={18} color={colors.textMuted} />
      </Row>
    </Card>
  );
}
