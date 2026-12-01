import { router } from 'expo-router';
import { Image, Text, View } from 'react-native';

import { PROPERTY_TYPES } from '@/components/PropertyForm';
import { Button, Card, EmptyState, ErrorNote, Fab, Muted, Pill, Row, Screen, Skeleton } from '@/components/ui';
import { usePlan, useProperties } from '@/lib/api';
import { labelize, money } from '@/lib/format';
import { useSignedUrl } from '@/lib/upload';
import { colors, fonts, radius, space } from '@/lib/theme';
import type { Property } from '@/lib/types';

export default function Properties() {
  const properties = useProperties();
  const plan = usePlan();
  const list = properties.data ?? [];

  function add() {
    const p = plan.data;
    if (p && p.properties_used >= p.max_properties) {
      router.push('/paywall');
      return;
    }
    router.push('/property/new');
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={() => properties.refetch()} refreshing={properties.isRefetching}>
        <ErrorNote error={properties.error} />
        {properties.isLoading ? (
          <Skeleton rows={3} />
        ) : list.length === 0 ? (
          <EmptyState
            icon="business"
            title="No properties yet"
            message="Add a home or rental to start tracking leases, money and maintenance."
            action={<Button title="Add property" icon="add" onPress={add} />}
          />
        ) : (
          <>
            {plan.data && plan.data.plan === 'free' && (
              <Muted style={{ marginBottom: space.md }}>
                Free plan: {plan.data.properties_used} of {plan.data.max_properties} property used.
              </Muted>
            )}
            {list.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </>
        )}
      </Screen>
      {list.length > 0 && <Fab onPress={add} label="Add property" />}
    </View>
  );
}

function PropertyCard({ property }: { property: Property }) {
  const image = useSignedUrl(property.image_path);
  return (
    <Card onPress={() => router.push(`/property/${property.id}`)} style={{ marginBottom: space.md, padding: 0, overflow: 'hidden' }}>
      {image.data ? (
        <Image source={{ uri: image.data }} style={{ height: 140, width: '100%' }} accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ height: 70, backgroundColor: colors.surfaceAlt, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }} />
      )}
      <View style={{ padding: space.lg }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 17, flex: 1 }} numberOfLines={1}>
            {property.name}
          </Text>
          <Pill
            label={labelize(property.status)}
            color={property.status === 'vacant' ? colors.orange : colors.gold}
            bg={property.status === 'vacant' ? 'rgba(251,146,60,0.12)' : colors.goldSoft}
          />
        </Row>
        <Muted numberOfLines={1}>
          {[property.address, property.city, property.state].filter(Boolean).join(', ') || 'No address yet'}
        </Muted>
        <Row style={{ marginTop: space.sm }} gap={space.lg}>
          <Muted style={{ fontSize: 13 }}>{PROPERTY_TYPES.find((t) => t.value === property.type)?.label}</Muted>
          {property.monthly_rent ? <Muted style={{ fontSize: 13 }}>{money(property.monthly_rent)}/mo</Muted> : null}
        </Row>
      </View>
    </Card>
  );
}
