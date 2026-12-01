import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { space } from '@/lib/theme';

import { Button, ErrorNote, Muted } from './ui';

export function SocialSignIn() {
  const { signInWithApple, signInWithGoogle } = useAuth();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'ERR_REQUEST_CANCELED') setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.md, marginTop: space.lg }}>
      <Muted style={{ textAlign: 'center' }}>or</Muted>
      <ErrorNote error={error} />
      {Platform.OS === 'ios' && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={12}
          style={{ height: 50 }}
          onPress={() => run(signInWithApple)}
        />
      )}
      <Button title="Continue with Google" icon="logo-google" variant="secondary" loading={busy} onPress={() => run(signInWithGoogle)} />
    </View>
  );
}
