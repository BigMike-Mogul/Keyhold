import { router } from 'expo-router';
import { Alert } from 'react-native';

import { PropertyForm } from '@/components/PropertyForm';
import { Screen } from '@/components/ui';
import { useSaveProperty } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { success } from '@/lib/haptics';
import { createMaintenancePlan } from '@/lib/maintenancePlan';

export default function NewProperty() {
  const save = useSaveProperty();
  const userId = useUserId();

  return (
    <Screen>
      <PropertyForm
        submitLabel="Save property"
        onSubmit={async (values) => {
          const property = await save.mutateAsync(values);
          success();
          let scheduled = 0;
          try {
            if (userId) scheduled = await createMaintenancePlan(property.id, userId, property.name);
          } catch {
            // The property is saved; the reminders are a bonus.
          }
          router.replace(`/property/${property.id}`);
          if (scheduled > 0) {
            Alert.alert('Maintenance plan added', `We put ${scheduled} upkeep reminders on your calendar for the next year. You can edit or delete any of them.`);
          }
        }}
      />
    </Screen>
  );
}
