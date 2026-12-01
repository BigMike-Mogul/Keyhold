import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { parseDay, shortDate, toDay } from '@/lib/format';
import { tap } from '@/lib/haptics';
import { colors, fonts, radius, space } from '@/lib/theme';

import { MonthGrid } from './MonthGrid';
import { BottomSheet, Button, Muted } from './ui';

const fieldStyle = {
  minHeight: 50,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: radius.md,
  paddingHorizontal: space.md,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'space-between' as const,
};

/** Date picker in a bottom sheet. Value is "YYYY-MM-DD" or null. */
export function DateField({
  label,
  value,
  onChange,
  optional,
}: {
  label: string;
  value: string | null;
  onChange: (day: string | null) => void;
  optional?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseDay(value) : null;
  const [month, setMonth] = useState(selected ?? new Date());

  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted, marginBottom: 6 }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? shortDate(value) : 'not set'}`} onPress={() => setOpen(true)} style={fieldStyle}>
        <Text style={{ color: value ? colors.text : colors.textFaint, fontFamily: fonts.body, fontSize: 16 }}>
          {value ? shortDate(value) : 'Pick a date'}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label}>
        <MonthGrid
          month={month}
          selected={selected}
          onChangeMonth={setMonth}
          onSelect={(d) => {
            onChange(toDay(d));
            setOpen(false);
          }}
        />
        {optional && value && (
          <Button
            title="Clear date"
            variant="ghost"
            onPress={() => {
              onChange(null);
              setOpen(false);
            }}
          />
        )}
      </BottomSheet>
    </View>
  );
}

const TIMES = Array.from({ length: 30 }, (_, i) => {
  const minutes = 7 * 60 + i * 30; // 7:00 AM to 9:30 PM
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
});

/** Date + time picker. Value is a Date. */
export function DateTimeField({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date) => void }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value);

  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted, marginBottom: 6 }}>{label}</Text>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={fieldStyle}>
        <Text style={{ color: colors.text, fontFamily: fonts.body, fontSize: 16 }}>
          {value.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
          {value.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        </Text>
        <Ionicons name="time-outline" size={18} color={colors.textMuted} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label}>
        <MonthGrid
          month={month}
          selected={value}
          onChangeMonth={setMonth}
          onSelect={(d) => {
            const next = new Date(d);
            next.setHours(value.getHours(), value.getMinutes(), 0, 0);
            onChange(next);
          }}
        />
        <Muted style={{ marginTop: space.md, marginBottom: space.sm }}>Time</Muted>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {TIMES.map((t) => {
            const active = value.getHours() === t.h && value.getMinutes() === t.m;
            const label = new Date(2000, 0, 1, t.h, t.m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                onPress={() => {
                  tap();
                  const next = new Date(value);
                  next.setHours(t.h, t.m, 0, 0);
                  onChange(next);
                }}
                style={{
                  paddingHorizontal: space.md,
                  minHeight: 40,
                  justifyContent: 'center',
                  borderRadius: radius.pill,
                  borderWidth: 1,
                  borderColor: active ? colors.gold : colors.border,
                  backgroundColor: active ? colors.gold : colors.surfaceAlt,
                }}
              >
                <Text style={{ color: active ? colors.bg : colors.text, fontFamily: fonts.bodyMedium }}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Button title="Done" style={{ marginTop: space.lg }} onPress={() => setOpen(false)} />
      </BottomSheet>
    </View>
  );
}
