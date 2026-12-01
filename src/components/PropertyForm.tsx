import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { useUserId } from '@/lib/auth';
import { num } from '@/lib/format';
import { pickImages, uploadFile, useSignedUrl } from '@/lib/upload';
import { colors, radius, space } from '@/lib/theme';
import type { Property, PropertyType } from '@/lib/types';

import { BottomSheet, Button, ErrorNote, Field, ListRow, Muted, Row, SelectField } from './ui';

export const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'single_family', label: 'Single family' },
  { value: 'condo', label: 'Condo' },
  { value: 'multi_family', label: 'Multi-family' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'land', label: 'Land' },
  { value: 'commercial', label: 'Commercial' },
];

const STATUSES: { value: Property['status']; label: string }[] = [
  { value: 'occupied', label: 'Occupied' },
  { value: 'vacant', label: 'Vacant' },
  { value: 'renovating', label: 'Renovating' },
  { value: 'for_sale', label: 'For sale' },
];

const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

export function PropertyForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Property;
  submitLabel: string;
  onSubmit: (values: Partial<Property>) => Promise<void>;
}) {
  const userId = useUserId();
  const [f, setF] = useState({
    name: initial?.name ?? '',
    address: initial?.address ?? '',
    city: initial?.city ?? '',
    state: initial?.state ?? '',
    type: (initial?.type ?? 'single_family') as PropertyType,
    status: (initial?.status ?? 'occupied') as Property['status'],
    beds: str(initial?.beds),
    baths: str(initial?.baths),
    sqft: str(initial?.sqft),
    purchase_price: str(initial?.purchase_price),
    current_value: str(initial?.current_value),
    mortgage_balance: str(initial?.mortgage_balance),
    monthly_rent: str(initial?.monthly_rent),
    notes: initial?.notes ?? '',
  });
  const [imagePath, setImagePath] = useState<string | null>(initial?.image_path ?? null);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const remote = useSignedUrl(localImage ? null : imagePath);
  const set = (key: keyof typeof f) => (value: string) => setF((prev) => ({ ...prev, [key]: value }));

  async function choose(source: 'camera' | 'library') {
    setSheet(false);
    try {
      const [uri] = await pickImages(source);
      if (uri) setLocalImage(uri);
    } catch (e) {
      setError(e);
    }
  }

  async function submit() {
    setError(null);
    if (!f.name.trim()) return setError(new Error('Give the property a name, like "Maple St duplex".'));
    setBusy(true);
    try {
      let path = imagePath;
      if (localImage && userId) path = await uploadFile(userId, localImage, 'properties');
      await onSubmit({
        name: f.name.trim(),
        address: f.address.trim() || null,
        city: f.city.trim() || null,
        state: f.state.trim().toUpperCase() || null,
        type: f.type,
        status: f.status,
        beds: num(f.beds),
        baths: num(f.baths),
        sqft: num(f.sqft),
        purchase_price: num(f.purchase_price),
        current_value: num(f.current_value),
        mortgage_balance: num(f.mortgage_balance),
        monthly_rent: num(f.monthly_rent),
        notes: f.notes.trim() || null,
        image_path: path,
      });
      setImagePath(path);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const preview = localImage ?? remote.data ?? null;

  return (
    <View>
      <ErrorNote error={error} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a property photo"
        onPress={() => setSheet(true)}
        style={{
          height: 160,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderStyle: preview ? 'solid' : 'dashed',
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: space.lg,
        }}
      >
        {preview ? (
          <Image source={{ uri: preview }} style={{ width: '100%', height: '100%' }} />
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Ionicons name="camera" size={28} color={colors.gold} />
            <Muted>Add a photo</Muted>
          </View>
        )}
      </Pressable>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Property photo">
        <ListRow icon="camera" title="Take a photo" onPress={() => choose('camera')} />
        <ListRow icon="images" title="Choose from library" onPress={() => choose('library')} />
      </BottomSheet>

      <Field label="Name" value={f.name} onChangeText={set('name')} placeholder="Maple St duplex" />
      <Field label="Street address" value={f.address} onChangeText={set('address')} placeholder="123 Maple St" />
      <Row gap={space.md}>
        <View style={{ flex: 2 }}>
          <Field label="City" value={f.city} onChangeText={set('city')} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="State" value={f.state} onChangeText={set('state')} autoCapitalize="characters" maxLength={2} placeholder="CT" />
        </View>
      </Row>
      <SelectField label="Type" value={f.type} options={PROPERTY_TYPES} onChange={(v) => setF((p) => ({ ...p, type: v }))} />
      <SelectField label="Status" value={f.status} options={STATUSES} onChange={(v) => setF((p) => ({ ...p, status: v }))} />
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Field label="Beds" value={f.beds} onChangeText={set('beds')} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Baths" value={f.baths} onChangeText={set('baths')} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Sq ft" value={f.sqft} onChangeText={set('sqft')} keyboardType="number-pad" />
        </View>
      </Row>
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Field label="Purchase price" value={f.purchase_price} onChangeText={set('purchase_price')} keyboardType="decimal-pad" placeholder="$" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Current value" value={f.current_value} onChangeText={set('current_value')} keyboardType="decimal-pad" placeholder="$" />
        </View>
      </Row>
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Field label="Mortgage balance" value={f.mortgage_balance} onChangeText={set('mortgage_balance')} keyboardType="decimal-pad" placeholder="$" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Monthly rent" value={f.monthly_rent} onChangeText={set('monthly_rent')} keyboardType="decimal-pad" placeholder="$" />
        </View>
      </Row>
      <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline />
      <Button title={submitLabel} onPress={submit} loading={busy} />
    </View>
  );
}
