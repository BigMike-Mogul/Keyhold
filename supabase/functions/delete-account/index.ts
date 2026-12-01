// In-app account deletion (required by the App Store): removes files, then the user (data cascades).
import { admin, getUser, json, serve } from '../_shared/util.ts';

async function listAll(prefix: string): Promise<string[]> {
  const out: string[] = [];
  const { data } = await admin.storage.from('uploads').list(prefix, { limit: 1000 });
  for (const item of data ?? []) {
    const path = `${prefix}/${item.name}`;
    if (item.id === null) out.push(...(await listAll(path))); // folder
    else out.push(path);
  }
  return out;
}

serve(async (req) => {
  const { user } = await getUser(req);

  const files = await listAll(user.id);
  for (let i = 0; i < files.length; i += 100) {
    await admin.storage.from('uploads').remove(files.slice(i, i + 100));
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw error;
  return json({ ok: true });
});
