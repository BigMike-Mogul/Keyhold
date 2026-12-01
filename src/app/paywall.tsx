import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';

import { Button, Card, ErrorNote, H1, Muted, Pill, Row, Screen, Segmented } from '@/components/ui';
import { usePlan } from '@/lib/api';
import { success } from '@/lib/haptics';
import { buy, loadPackages, manageSubscription, purchasesAvailable, restore, type PlanPackage } from '@/lib/purchases';
import { colors, fonts, radius, space } from '@/lib/theme';

const PLANS = {
  pro: {
    name: 'Pro',
    blurb: 'For landlords growing a portfolio',
    features: ['Up to 10 properties', '30 AI diagnoses a month', 'Holly lease reviews', 'Rent tracking', 'Full calendar & reminders'],
  },
  portfolio: {
    name: 'Portfolio',
    blurb: 'For serious investors',
    features: ['Unlimited properties', '200 AI diagnoses a month', 'Everything in Pro', 'Priority support'],
  },
} as const;

const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL ?? 'https://keyhold.app/terms';
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? 'https://keyhold.app/privacy';
// Optional web checkout (Stripe) link, allowed on the US App Store. Leave empty to hide.
const WEB_CHECKOUT_URL = process.env.EXPO_PUBLIC_WEB_CHECKOUT_URL ?? '';

export default function Paywall() {
  const qc = useQueryClient();
  const plan = usePlan();
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('yearly');
  const [chosen, setChosen] = useState<'pro' | 'portfolio'>('pro');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const packages = useQuery({ queryKey: ['rc-packages'], queryFn: loadPackages, enabled: purchasesAvailable });

  const pkgFor = (p: 'pro' | 'portfolio') => packages.data?.find((x: PlanPackage) => x.plan === p && x.period === period);

  async function waitForEntitlement() {
    // The webhook updates our database; poll briefly so the new plan shows right away.
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const fresh = await plan.refetch();
      if (fresh.data && fresh.data.plan !== 'free') break;
    }
    qc.invalidateQueries();
  }

  async function purchase() {
    setError(null);
    const pkg = pkgFor(chosen);
    if (!pkg) {
      setError(new Error('Subscriptions are not available in this build yet. See README: RevenueCat setup.'));
      return;
    }
    setBusy(true);
    try {
      const ok = await buy(pkg.pkg);
      if (ok) {
        success();
        await waitForEntitlement();
        Alert.alert('Welcome to Keyhold ' + PLANS[chosen].name, 'Your new features are unlocked.');
        router.back();
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function doRestore() {
    setError(null);
    setBusy(true);
    try {
      await restore();
      await waitForEntitlement();
      Alert.alert('Purchases restored', 'If you had an active subscription, it is back on this account.');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const current = plan.data?.plan ?? 'free';

  return (
    <Screen>
      <H1>Unlock more of Keyhold</H1>
      <Muted style={{ marginTop: space.sm }}>
        You&apos;re on the <Text style={{ color: colors.gold }}>{current === 'free' ? 'Free' : PLANS[current].name}</Text> plan.
      </Muted>
      <ErrorNote error={error} />

      <Segmented
        options={[
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly · 2 months free' },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {(['pro', 'portfolio'] as const).map((key) => {
        const p = PLANS[key];
        const pkg = pkgFor(key);
        const selected = chosen === key;
        return (
          <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setChosen(key)}>
            <Card style={{ marginTop: space.md, borderColor: selected ? colors.gold : colors.border, borderWidth: selected ? 2 : 1 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 20 }}>{p.name}</Text>
                {current === key ? (
                  <Pill label="Current plan" />
                ) : (
                  <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi, fontSize: 16 }}>
                    {pkg ? `${pkg.pkg.product.priceString}/${period === 'yearly' ? 'yr' : 'mo'}` : ''}
                  </Text>
                )}
              </Row>
              <Muted style={{ marginBottom: space.sm }}>{p.blurb}</Muted>
              {p.features.map((f) => (
                <Row key={f} gap={space.sm} style={{ marginTop: 4 }}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.gold} />
                  <Text style={{ color: colors.text, fontFamily: fonts.body }}>{f}</Text>
                </Row>
              ))}
            </Card>
          </Pressable>
        );
      })}

      <View style={{ marginTop: space.xl, gap: space.sm }}>
        {current === 'free' || current !== chosen ? (
          <Button title={`Continue with ${PLANS[chosen].name}`} onPress={purchase} loading={busy} />
        ) : (
          <Button title="Manage subscription" variant="secondary" onPress={manageSubscription} />
        )}
        <Button title="Restore purchases" variant="ghost" onPress={doRestore} disabled={busy} />
        {WEB_CHECKOUT_URL && Platform.OS === 'ios' ? (
          <Button title="Or subscribe on our website" variant="ghost" icon="open-outline" onPress={() => Linking.openURL(WEB_CHECKOUT_URL)} />
        ) : null}
      </View>

      <View style={{ marginTop: space.lg, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface }}>
        <Muted style={{ fontSize: 11, lineHeight: 16 }}>
          Subscriptions renew automatically at the price shown unless canceled at least 24 hours before the end of the current period.
          Your {Platform.OS === 'ios' ? 'Apple ID' : 'Google Play'} account is charged at confirmation. Manage or cancel any time in your{' '}
          {Platform.OS === 'ios' ? 'App Store' : 'Google Play'} account settings.
        </Muted>
        <Row style={{ marginTop: space.sm }} gap={space.lg}>
          <Text style={{ color: colors.gold, fontSize: 12 }} onPress={() => Linking.openURL(TERMS_URL)}>
            Terms of Use
          </Text>
          <Text style={{ color: colors.gold, fontSize: 12 }} onPress={() => Linking.openURL(PRIVACY_URL)}>
            Privacy Policy
          </Text>
        </Row>
      </View>
    </Screen>
  );
}
