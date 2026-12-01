import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/lib/theme';

/** Small badge so nobody mistakes demo data for real data. */
export function DemoBanner() {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: insets.top + 6,
        alignSelf: 'center',
        backgroundColor: colors.gold,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      <Text style={{ color: colors.bg, fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 1 }}>DEMO · SAMPLE DATA</Text>
    </View>
  );
}
