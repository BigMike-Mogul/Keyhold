import { SplashScreen } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { colors, space } from '@/lib/theme';

import { Body, Card, H1, Muted } from './ui';

/** Shown when the Supabase keys have not been added to .env yet. */
export function SetupNeeded() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: space.xl }}>
      <H1>Keyhold</H1>
      <Muted style={{ marginTop: space.sm, marginBottom: space.xl }}>Almost there. The app is not connected yet.</Muted>
      <Card>
        <Body>
          Copy .env.example to .env and fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY from your
          Supabase project (Project Settings → API). Then restart with npx expo start.
        </Body>
      </Card>
    </View>
  );
}
