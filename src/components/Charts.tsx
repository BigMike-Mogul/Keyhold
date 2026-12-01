import { Text, View } from 'react-native';

import { compactMoney, money } from '@/lib/format';
import type { MonthTotals } from '@/lib/portfolio';
import { colors, fonts, radius, space } from '@/lib/theme';

import { Muted, Row } from './ui';

/** Side-by-side income (gold) and expense (gray) bars per month. */
export function IncomeExpenseChart({ data }: { data: MonthTotals[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const height = 120;
  return (
    <View accessible accessibilityLabel={data.map((d) => `${d.label}: income ${money(d.income)}, expenses ${money(d.expense)}`).join('. ')}>
      <Row style={{ alignItems: 'flex-end', justifyContent: 'space-between', height }} gap={4}>
        {data.map((d) => (
          <View key={d.key} style={{ flex: 1, alignItems: 'center' }}>
            <Row gap={3} style={{ alignItems: 'flex-end', height }}>
              <View style={{ width: 12, height: Math.max(2, (d.income / max) * height), backgroundColor: colors.gold, borderRadius: 3 }} />
              <View style={{ width: 12, height: Math.max(2, (d.expense / max) * height), backgroundColor: colors.textFaint, borderRadius: 3 }} />
            </Row>
          </View>
        ))}
      </Row>
      <Row style={{ justifyContent: 'space-between', marginTop: space.sm }} gap={4}>
        {data.map((d) => (
          <Text key={d.key} style={{ flex: 1, textAlign: 'center', color: colors.textMuted, fontFamily: fonts.body, fontSize: 11 }}>
            {d.label}
          </Text>
        ))}
      </Row>
      <Row style={{ marginTop: space.md }} gap={space.lg}>
        <Legend color={colors.gold} label="Income" />
        <Legend color={colors.textFaint} label="Expenses" />
      </Row>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <Muted style={{ fontSize: 12 }}>{label}</Muted>
    </Row>
  );
}

/** Horizontal bars for spending by category. */
export function CategoryBars({ data }: { data: { category: string; total: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <View style={{ gap: space.md }}>
      {data.slice(0, 6).map((d) => (
        <View key={d.category}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <Muted style={{ fontSize: 13 }}>{d.category}</Muted>
            <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 13 }}>{compactMoney(d.total)}</Text>
          </Row>
          <View style={{ height: 8, backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }}>
            <View style={{ height: 8, width: `${(d.total / max) * 100}%`, backgroundColor: colors.gold, borderRadius: radius.pill }} />
          </View>
        </View>
      ))}
    </View>
  );
}
