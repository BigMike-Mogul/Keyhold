import Ionicons from '@expo/vector-icons/Ionicons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, Text, View } from 'react-native';

import { Button } from '@/components/ui';

import { colors, fonts, space } from './theme';

export const BIOMETRIC_KEY = 'keyhold_biometric_lock';

/** Covers the app with a lock screen when Face ID / fingerprint lock is turned on. */
export function BiometricGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(false);
  const enabled = useRef(false);

  const unlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Keyhold' });
    if (res.success) setLocked(false);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    (async () => {
      enabled.current = (await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1';
      if (enabled.current) {
        setLocked(true);
        unlock();
      }
    })().catch(() => undefined);

    let lastBackground = 0;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background') lastBackground = Date.now();
      if (state === 'active') {
        enabled.current = (await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1';
        // Re-lock after 2+ minutes away.
        if (enabled.current && lastBackground && Date.now() - lastBackground > 120_000) {
          setLocked(true);
          unlock();
        }
      }
    });
    return () => sub.remove();
  }, [unlock]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked && (
        <View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: colors.bg,
            alignItems: 'center',
            justifyContent: 'center',
            padding: space.xl,
          }}
        >
          <Ionicons name="lock-closed" size={44} color={colors.gold} />
          <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 22, marginVertical: space.lg }}>Keyhold is locked</Text>
          <Button title="Unlock" icon="finger-print" onPress={unlock} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </View>
  );
}
