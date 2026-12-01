import { Alert, Text } from 'react-native';

import { useDeleteTransaction } from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import { colors, fonts } from '@/lib/theme';
import type { Transaction } from '@/lib/types';

import { ListRow } from './ui';

export function TransactionRow({ transaction: t, propertyName }: { transaction: Transaction; propertyName?: string }) {
  const remove = useDeleteTransaction();
  const income = t.kind === 'income';
  return (
    <ListRow
      icon={income ? 'arrow-down-circle' : 'arrow-up-circle'}
      title={t.description || t.category}
      subtitle={[t.category, shortDate(t.date), propertyName].filter(Boolean).join(' · ')}
      right={
        <Text style={{ color: income ? colors.green : colors.text, fontFamily: fonts.bodySemi, fontSize: 15 }}>
          {income ? '+' : '−'}
          {money(Number(t.amount), { cents: true })}
        </Text>
      }
      onPress={() =>
        Alert.alert(t.description || t.category, `${money(Number(t.amount), { cents: true })} on ${shortDate(t.date)}`, [
          { text: 'Close', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(t.id) },
        ])
      }
    />
  );
}
