import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';

/**
 * In-app subscriptions through RevenueCat (Apple In-App Purchase + Google Play Billing).
 * The app NEVER decides access on its own: after a purchase, RevenueCat calls our
 * `revenuecat-webhook` edge function, which writes the entitlement in the database.
 */

const iosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
const androidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';
const apiKey = Platform.select({ ios: iosKey, android: androidKey, default: '' });

let configuredFor: string | null = null;

export const purchasesAvailable = Boolean(apiKey) && Platform.OS !== 'web';

export async function configurePurchases(userId: string) {
  if (!purchasesAvailable) return;
  try {
    if (!configuredFor) {
      // appUserID = Supabase user id, so webhook events map straight to our users.
      Purchases.configure({ apiKey, appUserID: userId });
    } else if (configuredFor !== userId) {
      await Purchases.logIn(userId);
    }
    configuredFor = userId;
  } catch (e) {
    console.warn('RevenueCat not available in this build', e);
  }
}

export async function resetPurchasesUser() {
  if (!purchasesAvailable || !configuredFor) return;
  try {
    await Purchases.logOut();
  } catch {
    // anonymous user, nothing to log out
  }
  configuredFor = null;
}

export type PlanPackage = { plan: 'pro' | 'portfolio'; period: 'monthly' | 'yearly'; pkg: PurchasesPackage };

/**
 * Expects a RevenueCat "default" offering with packages whose identifiers are:
 * pro_monthly, pro_yearly, portfolio_monthly, portfolio_yearly.
 */
export async function loadPackages(): Promise<PlanPackage[]> {
  if (!purchasesAvailable) return [];
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  if (!current) return [];
  return current.availablePackages
    .map((pkg) => {
      const [plan, period] = pkg.identifier.split('_');
      if ((plan === 'pro' || plan === 'portfolio') && (period === 'monthly' || period === 'yearly')) {
        return { plan, period, pkg } as PlanPackage;
      }
      return null;
    })
    .filter((p): p is PlanPackage => p !== null);
}

export async function buy(pkg: PurchasesPackage) {
  try {
    await Purchases.purchasePackage(pkg);
    return true;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
}

export async function restore() {
  if (!purchasesAvailable) throw new Error('Purchases are not set up in this build yet.');
  await Purchases.restorePurchases();
}

export async function manageSubscription() {
  if (!purchasesAvailable) return;
  await Purchases.showManageSubscriptions();
}
