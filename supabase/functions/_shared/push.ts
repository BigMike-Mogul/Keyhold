// Server push notifications through the Expo push service.
import { admin } from './util.ts';

export async function sendPush(userId: string, title: string, body: string, data: Record<string, string> = {}) {
  const { data: tokens } = await admin.from('device_push_tokens').select('token').eq('owner_id', userId);
  const messages = (tokens ?? [])
    .map((t) => t.token)
    .filter((t) => typeof t === 'string' && t.startsWith('ExponentPushToken'))
    .map((to) => ({ to, title: title.slice(0, 100), body: body.slice(0, 200), data, sound: 'default' }));
  if (messages.length === 0) return;
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
    const json = await res.json().catch(() => null);
    // Drop tokens for apps that were uninstalled.
    const results: { status: string; details?: { error?: string } }[] = json?.data ?? [];
    for (let i = 0; i < results.length; i++) {
      if (results[i]?.details?.error === 'DeviceNotRegistered') {
        await admin.from('device_push_tokens').delete().eq('owner_id', userId).eq('token', messages[i].to);
      }
    }
  } catch (e) {
    console.error('Push failed', e instanceof Error ? e.message : 'unknown');
  }
}
