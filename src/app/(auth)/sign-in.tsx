import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SocialSignIn } from '@/components/SocialSignIn';
import { Button, ErrorNote, Field, H1, IconButton, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, space } from '@/lib/theme';

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const { signInWithEmail, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    if (!email || !password) return setError(new Error('Enter your email and password.'));
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    if (!email) return setError(new Error('Type your email first, then tap "Forgot password".'));
    try {
      await resetPassword(email);
      Alert.alert('Check your email', 'We sent you a link to reset your password.');
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <View style={{ paddingTop: insets.top }}>
        <IconButton icon="chevron-back" label="Back" color={colors.gold} onPress={() => router.back()} />
        <H1 style={{ marginTop: space.lg }}>Welcome back</H1>
        <Muted style={{ marginBottom: space.xl }}>Sign in to manage your properties.</Muted>
        <ErrorNote error={error} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
        <Button title="Sign in" onPress={submit} loading={busy} />
        <Button title="Forgot password?" variant="ghost" onPress={forgot} />
        <SocialSignIn />
        <Muted style={{ textAlign: 'center', marginTop: space.lg, fontSize: 12 }}>
          By continuing you agree to our{' '}
          <Link href="/legal/terms" style={{ color: colors.gold }}>
            Terms
          </Link>{' '}
          and{' '}
          <Link href="/legal/privacy" style={{ color: colors.gold }}>
            Privacy Policy
          </Link>
          .
        </Muted>
        <Muted style={{ textAlign: 'center', marginTop: space.xl }}>
          New here?{' '}
          <Link href="/(auth)/sign-up" replace style={{ color: colors.gold }}>
            Create an account
          </Link>
        </Muted>
      </View>
    </Screen>
  );
}
