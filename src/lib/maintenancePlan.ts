import { supabase } from './supabase';

/** Standard upkeep reminders created for every new property (first 12 months). */
const PLAN: { title: string; everyMonths: number; firstInMonths: number }[] = [
  { title: 'Replace HVAC filter', everyMonths: 3, firstInMonths: 1 },
  { title: 'Test smoke & CO detectors', everyMonths: 6, firstInMonths: 1 },
  { title: 'Service HVAC system', everyMonths: 6, firstInMonths: 2 },
  { title: 'Flush water heater', everyMonths: 12, firstInMonths: 3 },
];

function atNineAm(monthsAhead: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead, 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

function nextFall() {
  const now = new Date();
  const year = now.getMonth() > 9 ? now.getFullYear() + 1 : now.getFullYear();
  return new Date(year, 9, 15, 9, 0, 0);
}

export async function createMaintenancePlan(propertyId: string, ownerId: string, propertyName: string) {
  const rows: Record<string, unknown>[] = [];
  for (const item of PLAN) {
    for (let m = item.firstInMonths; m <= 12; m += item.everyMonths) {
      rows.push({
        owner_id: ownerId,
        property_id: propertyId,
        title: `${item.title} · ${propertyName}`,
        type: 'maintenance',
        starts_at: atNineAm(m).toISOString(),
        reminder_minutes: 24 * 60,
      });
    }
  }
  rows.push({
    owner_id: ownerId,
    property_id: propertyId,
    title: `Clean gutters · ${propertyName}`,
    type: 'maintenance',
    starts_at: nextFall().toISOString(),
    reminder_minutes: 24 * 60,
  });
  const { error } = await supabase.from('scheduled_events').insert(rows);
  if (error) throw new Error(error.message);
  return rows.length;
}
