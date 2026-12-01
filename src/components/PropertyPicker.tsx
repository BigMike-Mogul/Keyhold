import { useProperties, useUnits } from '@/lib/api';

import { SelectField } from './ui';

export function PropertyPicker({
  value,
  onChange,
  optional,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  optional?: boolean;
}) {
  const properties = useProperties();
  const options = [
    ...(optional ? [{ value: 'none', label: 'No specific property' }] : []),
    ...(properties.data ?? []).map((p) => ({ value: p.id, label: p.name })),
  ];
  return (
    <SelectField
      label="Property"
      value={value ?? (optional ? 'none' : null)}
      options={options}
      onChange={(v) => onChange(v === 'none' ? null : v)}
      placeholder={properties.isLoading ? 'Loading…' : 'Choose a property'}
    />
  );
}

export function UnitPicker({
  propertyId,
  value,
  onChange,
}: {
  propertyId: string | null;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const units = useUnits(propertyId ?? undefined);
  if (!propertyId || (units.data ?? []).length === 0) return null;
  return (
    <SelectField
      label="Unit"
      value={value ?? 'none'}
      options={[{ value: 'none', label: 'Whole property' }, ...(units.data ?? []).map((u) => ({ value: u.id, label: u.label }))]}
      onChange={(v) => onChange(v === 'none' ? null : v)}
    />
  );
}
