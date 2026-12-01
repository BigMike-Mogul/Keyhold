import { Redirect } from 'expo-router';

/** Google sign-in returns here; the auth session handles the code, so just go home. */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
