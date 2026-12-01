import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/DateField';
import { PropertyPicker, UnitPicker } from '@/components/PropertyPicker';
import { Button, ErrorNote, Field, Row, Screen } from '@/components/ui';
import { useSaveEvent, useSaveLease } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { num, parseDay } from '@/lib/format';
import { success } from '@/lib/haptics';
import { space } from '@/lib/theme';

export default function NewLease() {
  const params = useLocalSearchParams<{ propertyId?: string }>();
  const userId = useUserId();
  const save = useSaveLease();
  const saveEvent = useSaveEvent();
  const [propertyId, setPropertyId] = useState<string | null>(params.propertyId ?? null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [tenant, setTenant] = useState({ name: '', email: '', phone: '' });
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [dueDay, setDueDay] = useState('1');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setError(null);
    if (!propertyId) return setError(new Error('Choose a property.'));
    if (!tenant.name.trim()) return setError(new Error("Enter the tenant's name."));
    if (start && end && end < start) return setError(new Error('The end date must be after the start date.'));
    try {
      const lease = await save.mutateAsync({
        property_id: propertyId,
        unit_id: unitId,
        tenant_name: tenant.name.trim(),
        tenant_email: tenant.email.trim() || null,
        tenant_phone: tenant.phone.trim() || null,
        start_date: start,
        end_date: end,
        monthly_rent: num(rent),
        deposit: num(deposit),
        rent_due_day: Math.min(28, Math.max(1, Math.round(num(dueDay) ?? 1))),
        notes: notes.trim() || null,
      });
      // Put the lease end on the calendar automatically.
      if (end && userId) {
        const at = parseDay(end);
        at.setHours(9, 0, 0, 0);
        await saveEvent
          .mutateAsync({
            property_id: propertyId,
            title: `Lease ends · ${tenant.name.trim()}`,
            type: 'lease',
            starts_at: at.toISOString(),
            reminder_minutes: 30 * 24 * 60,
          })
          .catch(() => undefined);
      }
      success();
      router.replace(`/lease/${lease.id}`);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <ErrorNote error={error} />
      <PropertyPicker value={propertyId} onChange={(id) => { setPropertyId(id); setUnitId(null); }} />
      <UnitPicker propertyId={propertyId} value={unitId} onChange={setUnitId} />
      <Field label="Tenant name" value={tenant.name} onChangeText={(v) => setTenant((t) => ({ ...t, name: v }))} />
      <Field label="Tenant email" value={tenant.email} onChangeText={(v) => setTenant((t) => ({ ...t, email: v }))} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Tenant phone" value={tenant.phone} onChangeText={(v) => setTenant((t) => ({ ...t, phone: v }))} keyboardType="phone-pad" />
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <DateField label="Start date" value={start} onChange={setStart} />
        </View>
        <View style={{ flex: 1 }}>
          <DateField label="End date" value={end} onChange={setEnd} />
        </View>
      </Row>
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Field label="Monthly rent" value={rent} onChangeText={setRent} keyboardType="decimal-pad" placeholder="$" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Security deposit" value={deposit} onChangeText={setDeposit} keyboardType="decimal-pad" placeholder="$" />
        </View>
      </Row>
      <Field label="Rent due on day" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" maxLength={2} hint="Day of the month rent is due (1–28)" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Save lease" onPress={submit} loading={save.isPending} />
    </Screen>
  );
}
