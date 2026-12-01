import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SocialSignIn } from '@/components/SocialSignIn';
import { Button, ErrorNote, Field, H1, IconButton, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, space } from '@/lib/theme';

export default function SignUp() {
  const insets = useSafeAreaInsets();
  const { signUpWithEmail } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    if (!name.trim() || !email.trim()) return setError(new Error('Enter your name and email.'));
    if (password.length < 8) return setError(new Error('Use a password with at least 8 characters.'));
    setBusy(true);
    try {
      const { needsConfirmation } = await signUpWithEmail(email, password, name);
      if (needsConfirmation) {
        Alert.alert('Confirm your email', 'We sent you a link. Tap it, then come back and sign in.');
        router.replace('/(auth)/sign-in');
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ paddingTop: insets.top }}>
        <IconButton icon="chevron-back" label="Back" color={colors.gold} onPress={() => router.back()} />
        <H1 style={{ marginTop: space.lg }}>Create your account</H1>
        <Muted style={{ marginBottom: space.xl }}>Free to start. No card needed.</Muted>
        <ErrorNote error={error} />
        <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters" autoComplete="new-password" textContentType="newPassword" />
        <Button title="Create account" onPress={submit} loading={busy} />
        <SocialSignIn />
        <Muted style={{ textAlign: 'center', marginTop: space.xl, fontSize: 12 }}>
          By continuing you agree to our{' '}
          <Link href="/legal" style={{ color: colors.gold }}>
            Terms and Privacy Policy
          </Link>
          .
        </Muted>
        <Muted style={{ textAlign: 'center', marginTop: space.md }}>
          Have an account?{' '}
          <Link href="/(auth)/sign-in" replace style={{ color: colors.gold }}>
            Sign in
          </Link>
        </Muted>
      </View>
    </Screen>
  );
}
