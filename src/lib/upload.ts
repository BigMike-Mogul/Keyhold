import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';

import { rememberDemoFile } from './demo/client';
import { isDemo, supabase } from './supabase';

const MAX_BYTES = 15 * 1024 * 1024;

/** Upload a local file (from the camera, photo library or document picker) to the private bucket. */
export async function uploadFile(
  userId: string,
  uri: string,
  folder: 'properties' | 'diagnoses' | 'leases' | 'receipts',
  contentType = 'image/jpeg',
) {
  if (isDemo) {
    const path = `${userId}/${folder}/${Date.now()}.${contentType === 'application/pdf' ? 'pdf' : 'jpg'}`;
    rememberDemoFile(path, uri);
    return path;
  }
  const res = await fetch(uri);
  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_BYTES) throw new Error('That file is too large. Please use one under 15 MB.');
  const ext = contentType === 'application/pdf' ? 'pdf' : contentType.includes('png') ? 'png' : 'jpg';
  const path = `${userId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('uploads').upload(path, body, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

/** Short-lived signed URL for showing a private file. */
export function useSignedUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed-url', path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('uploads').createSignedUrl(path!, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

/** Ask for permission when needed, then take a photo or pick one. Returns the local URIs. */
export async function pickImages(source: 'camera' | 'library', multiple = false): Promise<string[]> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.6,
    allowsMultipleSelection: multiple && source === 'library',
    selectionLimit: multiple ? 4 : 1,
  };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera access is off. You can turn it on in Settings.');
    const result = await ImagePicker.launchCameraAsync(options);
    return result.canceled ? [] : result.assets.map((a) => a.uri);
  }
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Photo access is off. You can turn it on in Settings.');
  const result = await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? [] : result.assets.map((a) => a.uri);
}
