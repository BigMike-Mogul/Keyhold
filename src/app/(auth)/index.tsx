import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Muted, type IconName } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isDemo } from '@/lib/supabase';
import { colors, fonts, space } from '@/lib/theme';

const { width } = Dimensions.get('window');

const SLIDES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'key', title: 'Every property.\nOne place.', text: 'Track your homes and rentals, leases, cash flow and maintenance from your phone.' },
  { icon: 'calendar', title: 'Never miss\na date.', text: 'Inspections, lease renewals, repairs and rent days, all on one calendar with reminders.' },
  { icon: 'sparkles', title: 'Meet Holly,\nyour AI helper.', text: 'Snap a photo of a problem for an instant diagnosis, or ask Holly about your leases and numbers.' },
];

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList>(null);
  const { signInWithEmail } = useAuth();

  return (
    <View style={[styles.container, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
      <Text style={styles.wordmark}>KEYHOLD</Text>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, paddingHorizontal: space.xl, justifyContent: 'center' }}>
            <View style={styles.icon}>
              <Ionicons name={item.icon} size={40} color={colors.gold} />
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Muted style={{ fontSize: 16, lineHeight: 24 }}>{item.text}</Muted>
          </View>
        )}
      />
      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <View key={s.title} style={[styles.dot, i === index && { backgroundColor: colors.gold, width: 22 }]} />
        ))}
      </View>
      <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
        {isDemo && <Button title="Explore the demo" icon="sparkles" onPress={() => signInWithEmail('demo@keyhold.app', 'demo')} />}
        <Button title="Create account" variant={isDemo ? 'secondary' : 'primary'} onPress={() => router.push('/(auth)/sign-up')} />
        <Button title="I already have an account" variant="secondary" onPress={() => router.push('/(auth)/sign-in')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  wordmark: { fontFamily: fonts.headingBold, fontSize: 18, letterSpacing: 6, color: colors.gold, textAlign: 'center' },
  icon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xl,
  },
  title: { fontFamily: fonts.headingBold, fontSize: 36, lineHeight: 44, color: colors.text, marginBottom: space.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: space.xl },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
});
