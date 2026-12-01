import { router, useLocalSearchParams } from 'expo-router';

import { PropertyForm } from '@/components/PropertyForm';
import { ErrorNote, Loading, Screen } from '@/components/ui';
import { useProperty, useSaveProperty } from '@/lib/api';
import { success } from '@/lib/haptics';

export default function EditProperty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const property = useProperty(id);
  const save = useSaveProperty();

  return (
    <Screen>
      <ErrorNote error={property.error} />
      {property.isLoading || !property.data ? (
        <Loading />
      ) : (
        <PropertyForm
          initial={property.data}
          submitLabel="Save changes"
          onSubmit={async (values) => {
            await save.mutateAsync({ id, ...values });
            success();
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
