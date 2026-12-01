import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Sora_600SemiBold, Sora_700Bold, useFonts } from '@expo-google-fonts/sora';
import { QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { DarkTheme, SplashScreen, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupNeeded } from '@/components/SetupNeeded';
import { claimPurchases } from '@/lib/api2';
import { AuthProvider, useAuth } from '@/lib/auth';
import { BiometricGate } from '@/lib/lock';
import { registerForPush } from '@/lib/notifications';
import { configurePurchases, resetPurchasesUser } from '@/lib/purchases';
import { queryClient } from '@/lib/queryClient';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors, fonts } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.gold, text: colors.text, border: colors.border },
};

function RootNavigator() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => undefined);
  }, [loading]);

  useEffect(() => {
    if (userId) {
      configurePurchases(userId);
      registerForPush(userId).catch(() => undefined);
      // Attach any website purchases made with this (verified) email.
      claimPurchases().then((r) => {
        if (r.claimed > 0) queryClient.invalidateQueries();
      });
    } else {
      resetPurchasesUser();
    }
  }, [userId]);

  // Tapping a notification opens the right screen.
  useEffect(() => {
    if (!userId) return;
    const open = (data: Record<string, unknown> | undefined) => {
      if (!data) return;
      if (typeof data.eventId === 'string') router.push(`/event/${data.eventId}`);
      else if (data.screen === 'rent') router.push('/rent');
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification.request.content.data);
    return () => sub.remove();
  }, [userId]);

  if (loading) return null;

  return (
    <BiometricGate>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.gold,
        headerTitleStyle: { fontFamily: fonts.heading, color: colors.text },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="property/new" options={{ title: 'New property', presentation: 'modal' }} />
        <Stack.Screen name="property/[id]" options={{ title: '' }} />
        <Stack.Screen name="property/edit/[id]" options={{ title: 'Edit property', presentation: 'modal' }} />
        <Stack.Screen name="lease/new" options={{ title: 'New lease', presentation: 'modal' }} />
        <Stack.Screen name="lease/[id]" options={{ title: 'Lease' }} />
        <Stack.Screen name="transaction/new" options={{ title: 'Add transaction', presentation: 'modal' }} />
        <Stack.Screen name="diagnosis/new" options={{ title: 'Diagnose an issue', presentation: 'modal' }} />
        <Stack.Screen name="diagnosis/[id]" options={{ title: 'Diagnosis' }} />
        <Stack.Screen name="event/new" options={{ title: 'New event', presentation: 'modal' }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Event' }} />
        <Stack.Screen name="contractors" options={{ title: 'Contractors' }} />
        <Stack.Screen name="leases" options={{ title: 'All leases' }} />
        <Stack.Screen name="paywall" options={{ title: 'Upgrade', presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="rent" options={{ title: 'Rent' }} />
        <Stack.Screen name="email" options={{ title: 'Email' }} />
        <Stack.Screen name="admin/index" options={{ title: 'Admin' }} />
        <Stack.Screen name="admin/user/[id]" options={{ title: 'User' }} />
      </Stack.Protected>
      <Stack.Screen name="legal" options={{ title: 'Terms & Privacy' }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
    </Stack>
    </BiometricGate>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Sora_600SemiBold,
    Sora_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={navTheme}>
          <StatusBar style="light" />
          {isSupabaseConfigured ? (
            <QueryClientProvider client={queryClient}>
              <AuthProvider>
                <RootNavigator />
              </AuthProvider>
            </QueryClientProvider>
          ) : (
            <SetupNeeded />
          )}
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
