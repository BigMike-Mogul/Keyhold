import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, ErrorNote, Field, Muted, Notice, Row, Screen, Segmented, SelectField } from '@/components/ui';
import { KINDS, TOPICS, useCreatePost, useMyMemberProfile, type PostKind, type Topic } from '@/lib/community';
import { success } from '@/lib/haptics';
import { colors, space } from '@/lib/theme';

const PLACEHOLDER: Record<PostKind, { title: string; body: string }> = {
  looking_for: { title: 'Need a reliable roofer in Fairfield County', body: 'Small leak on a 2-family, asphalt shingles. Anyone you trust and would hire again?' },
  offering: { title: 'Licensed electrician: panel upgrades and rentals', body: 'Serving Fairfield and New Haven counties. 15 years, licensed and insured. Landlord discounts.' },
  discussion: { title: 'Best way to screen tenants in 2026?', body: 'What do you all use for background and income checks?' },
};

export default function NewPost() {
  const me = useMyMemberProfile();
  const create = useCreatePost();
  const [kind, setKind] = useState<PostKind>('looking_for');
  const [topic, setTopic] = useState<Topic>('contractors');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [city, setCity] = useState(me.data?.city ?? '');
  const [state, setState] = useState(me.data?.state ?? '');
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setError(null);
    if (title.trim().length < 4) return setError(new Error('Add a short title.'));
    if (!body.trim()) return setError(new Error('Add some details.'));
    try {
      const post = await create.mutateAsync({
        kind,
        topic,
        title: title.trim(),
        body: body.trim(),
        city: city.trim() || null,
        state: state.trim().toUpperCase() || null,
      });
      success();
      router.replace(`/community/${post.id}`);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <ErrorNote error={error} />
      <Segmented options={KINDS} value={kind} onChange={setKind} />
      <View style={{ height: space.md }} />
      <SelectField label="Topic" value={topic} options={TOPICS} onChange={setTopic} />
      <Field label="Title" value={title} onChangeText={setTitle} placeholder={PLACEHOLDER[kind].title} maxLength={120} />
      <Field label="Details" value={body} onChangeText={setBody} multiline placeholder={PLACEHOLDER[kind].body} maxLength={4000} />
      <Row gap={space.md}>
        <View style={{ flex: 2 }}>
          <Field label="City" value={city} onChangeText={setCity} maxLength={60} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="State" value={state} onChangeText={(v) => setState(v.toUpperCase())} autoCapitalize="characters" maxLength={2} />
        </View>
      </Row>
      <Notice>Everyone in the Keyhold community can see this. Don&apos;t include tenant names, addresses or account numbers.</Notice>
      <Button title="Post" icon="send" onPress={submit} loading={create.isPending} />
      <Muted style={{ textAlign: 'center', marginTop: space.md, fontSize: 12 }}>Keep it helpful and professional. Posts that break the{' '}
        <Text style={{ color: colors.gold }} onPress={() => router.push('/legal/terms')}>
          community rules
        </Text>{' '}
        are removed. Keyhold doesn&apos;t vet members, so verify licenses and insurance before hiring.
      </Muted>
    </Screen>
  );
}
