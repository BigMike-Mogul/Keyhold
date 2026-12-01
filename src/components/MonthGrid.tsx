import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { tap } from '@/lib/haptics';
import { colors, fonts, space } from '@/lib/theme';

import { Row } from './ui';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** A month calendar grid. `dots` maps a day key (YYYY-M-D) to dot colors. */
export function MonthGrid({
  month,
  selected,
  onSelect,
  onChangeMonth,
  dots = {},
}: {
  month: Date;
  selected: Date | null;
  onSelect: (d: Date) => void;
  onChangeMonth: (d: Date) => void;
  dots?: Record<string, string[]>;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  while (cells.length % 7 !== 0) cells.push(null);
  const today = new Date();

  return (
    <View>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          hitSlop={10}
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.gold} />
        </Pressable>
        <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 17 }}>
          {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          hitSlop={10}
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.gold} />
        </Pressable>
      </Row>
      <Row gap={0}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: colors.textFaint, fontFamily: fonts.bodyMedium, fontSize: 12 }}>
            {w}
          </Text>
        ))}
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm }}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
          const isSelected = selected && sameDay(d, selected);
          const isToday = sameDay(d, today);
          const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={d.toDateString()}
              accessibilityState={{ selected: !!isSelected }}
              onPress={() => {
                tap();
                onSelect(d);
              }}
              style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSelected ? colors.gold : 'transparent',
                  borderWidth: isToday && !isSelected ? 1 : 0,
                  borderColor: colors.gold,
                }}
              >
                <Text style={{ color: isSelected ? colors.bg : colors.text, fontFamily: fonts.bodyMedium, fontSize: 15 }}>
                  {d.getDate()}
                </Text>
              </View>
              <Row gap={2} style={{ position: 'absolute', bottom: 2 }}>
                {(dots[key] ?? []).slice(0, 3).map((c, j) => (
                  <View key={j} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c }} />
                ))}
              </Row>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
