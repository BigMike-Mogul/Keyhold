import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { DateField } from '@/components/DateField';
import { PropertyPicker, UnitPicker } from '@/components/PropertyPicker';
import { Button, ErrorNote, Field, Row, Screen, Segmented, SelectField } from '@/components/ui';
import { useSaveTransaction } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { num, toDay } from '@/lib/format';
import { success } from '@/lib/haptics';
import { pickImages, uploadFile } from '@/lib/upload';
import { radius, space } from '@/lib/theme';
import { TRANSACTION_CATEGORIES, type TransactionCategory } from '@/lib/types';

export default function NewTransaction() {
  const params = useLocalSearchParams<{ propertyId?: string }>();
  const userId = useUserId();
  const save = useSaveTransaction();
  const [kind, setKind] = useState<'income' | 'expense'>('income');
  const [propertyId, setPropertyId] = useState<string | null>(params.propertyId ?? null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [category, setCategory] = useState<TransactionCategory>('Rent');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<string | null>(toDay(new Date()));
  const [description, setDescription] = useState('');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function snapReceipt() {
    try {
      const [uri] = await pickImages('camera');
      if (uri) setReceipt(uri);
    } catch (e) {
      setError(e);
    }
  }

  async function submit() {
    setError(null);
    const value = num(amount);
    if (!propertyId) return setError(new Error('Choose a property.'));
    if (!value || value <= 0) return setError(new Error('Enter an amount.'));
    setBusy(true);
    try {
      const receiptPath = receipt && userId ? await uploadFile(userId, receipt, 'receipts') : null;
      await save.mutateAsync({
        property_id: propertyId,
        unit_id: unitId,
        kind,
        category,
        amount: value,
        date: date ?? toDay(new Date()),
        description: description.trim() || null,
        receipt_path: receiptPath,
      });
      success();
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ErrorNote error={error} />
      <Segmented
        options={[
          { value: 'income', label: 'Income' },
          { value: 'expense', label: 'Expense' },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setCategory(k === 'income' ? 'Rent' : 'Repairs');
        }}
      />
      <View style={{ height: space.md }} />
      <PropertyPicker value={propertyId} onChange={(id) => { setPropertyId(id); setUnitId(null); }} />
      <UnitPicker propertyId={propertyId} value={unitId} onChange={setUnitId} />
      <SelectField
        label="Category"
        value={category}
        options={TRANSACTION_CATEGORIES.map((c) => ({ value: c, label: c }))}
        onChange={setCategory}
      />
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="$0.00" />
        </View>
        <View style={{ flex: 1 }}>
          <DateField label="Date" value={date} onChange={setDate} />
        </View>
      </Row>
      <Field label="Description" value={description} onChangeText={setDescription} placeholder={kind === 'income' ? 'March rent, Unit 2B' : 'Plumber, kitchen sink'} />
      {kind === 'expense' && (
        <>
          {receipt && <Image source={{ uri: receipt }} style={{ height: 160, borderRadius: radius.md, marginBottom: space.md }} />}
          <Button title={receipt ? 'Retake receipt' : 'Snap receipt'} icon="receipt" variant="secondary" onPress={snapReceipt} style={{ marginBottom: space.lg }} />
        </>
      )}
      <Button title="Save" onPress={submit} loading={busy} />
    </Screen>
  );
}
