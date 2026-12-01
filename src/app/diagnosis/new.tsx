import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { PropertyPicker } from '@/components/PropertyPicker';
import { BottomSheet, Button, ErrorNote, Field, ListRow, Muted, Notice, Row, Screen } from '@/components/ui';
import { usePlan, useRunDiagnosis } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { success } from '@/lib/haptics';
import { pickImages, uploadFile } from '@/lib/upload';
import { colors, radius, space } from '@/lib/theme';

export default function NewDiagnosis() {
  const params = useLocalSearchParams<{ propertyId?: string }>();
  const userId = useUserId();
  const plan = usePlan();
  const run = useRunDiagnosis();
  const [propertyId, setPropertyId] = useState<string | null>(params.propertyId ?? null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const [stage, setStage] = useState<'idle' | 'uploading' | 'analyzing'>('idle');
  const [error, setError] = useState<unknown>(null);

  const remaining = plan.data ? Math.max(0, plan.data.monthly_diagnoses - plan.data.diagnoses_used) + (plan.data.bonus_diagnoses ?? 0) : null;

  async function add(source: 'camera' | 'library') {
    setSheet(false);
    try {
      const uris = await pickImages(source, true);
      setPhotos((p) => [...p, ...uris].slice(0, 4));
    } catch (e) {
      setError(e);
    }
  }

  async function submit() {
    setError(null);
    if (!title.trim() && !description.trim()) return setError(new Error('Describe the problem or give it a short title.'));
    if (remaining === 0) {
      router.push('/paywall');
      return;
    }
    try {
      setStage('uploading');
      const paths: string[] = [];
      for (const uri of photos) if (userId) paths.push(await uploadFile(userId, uri, 'diagnoses'));
      setStage('analyzing');
      const { diagnosis } = await run.mutateAsync({
        propertyId,
        title: title.trim() || description.trim().slice(0, 60),
        description: description.trim(),
        imagePaths: paths,
      });
      success();
      router.replace(`/diagnosis/${diagnosis.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setStage('idle');
    }
  }

  return (
    <Screen>
      <Muted style={{ marginBottom: space.lg }}>
        Take a photo of the problem and describe what you&apos;re seeing. Holly will tell you how serious it is, what it might cost, and whether you can fix it yourself.
      </Muted>
      <ErrorNote error={error} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, marginBottom: space.lg }}>
        {photos.map((uri) => (
          <View key={uri}>
            <Image source={{ uri }} style={{ width: 96, height: 96, borderRadius: radius.md }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              onPress={() => setPhotos((p) => p.filter((x) => x !== uri))}
              style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 12 }}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
        ))}
        {photos.length < 4 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add photo"
            onPress={() => setSheet(true)}
            style={{
              width: 96,
              height: 96,
              borderRadius: radius.md,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: colors.gold,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.goldSoft,
            }}
          >
            <Ionicons name="camera" size={26} color={colors.gold} />
          </Pressable>
        )}
      </ScrollView>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Add photos">
        <ListRow icon="camera" title="Take a photo" onPress={() => add('camera')} />
        <ListRow icon="images" title="Choose from library" onPress={() => add('library')} />
      </BottomSheet>

      <PropertyPicker value={propertyId} onChange={setPropertyId} optional />
      <Field label="Short title" value={title} onChangeText={setTitle} placeholder="Water stain on ceiling" />
      <Field
        label="What's going on?"
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Brown stain about a foot wide, appeared after last week's rain. Upstairs bathroom is above it."
      />
      <Button
        title={stage === 'uploading' ? 'Uploading photos…' : stage === 'analyzing' ? 'Holly is looking…' : 'Diagnose'}
        icon="sparkles"
        onPress={submit}
        loading={stage !== 'idle'}
      />
      {remaining !== null && (
        <Row style={{ justifyContent: 'center', marginTop: space.sm }}>
          <Muted style={{ fontSize: 12 }}>
            {remaining} diagnoses left this month{plan.data?.bonus_diagnoses ? ` (incl. ${plan.data.bonus_diagnoses} extra)` : ''}
          </Muted>
        </Row>
      )}
      <Notice icon="warning" tone="danger">
        For gas smells, sparking, flooding or anything that feels dangerous, leave the area and call 911 or a licensed professional now.
      </Notice>
    </Screen>
  );
}
