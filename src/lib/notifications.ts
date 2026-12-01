import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';
import type { ScheduledEvent } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensurePermission() {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** Register this phone for push notifications and save the token for the server. */
export async function registerForPush(userId: string) {
  if (!Device.isDevice) return null;
  if (!(await ensurePermission())) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Keyhold',
      // eslint-disable-next-line import/namespace -- exported at runtime; the lint rule cannot see it
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#c9a227',
    });
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
  if (!projectId) return null; // set after running `eas init`
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase
    .from('device_push_tokens')
    .upsert(
      { owner_id: userId, token, platform: Platform.OS, last_seen_at: new Date().toISOString() },
      { onConflict: 'owner_id,token' },
    );
  return token;
}

/** Schedule a local reminder before a calendar event. Returns false if not allowed. */
export async function scheduleEventReminder(event: Pick<ScheduledEvent, 'id' | 'title' | 'starts_at' | 'reminder_minutes'>) {
  if (!event.reminder_minutes) return false;
  const fireAt = new Date(new Date(event.starts_at).getTime() - event.reminder_minutes * 60_000);
  if (fireAt.getTime() <= Date.now()) return false;
  if (!(await ensurePermission())) return false;
  await Notifications.cancelScheduledNotificationAsync(event.id).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: event.id,
    content: { title: 'Coming up', body: event.title, data: { eventId: event.id } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt },
  });
  return true;
}

export async function cancelEventReminder(eventId: string) {
  await Notifications.cancelScheduledNotificationAsync(eventId).catch(() => undefined);
}
