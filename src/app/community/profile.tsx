import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorNote, Field, Loading, Muted, Notice, Row, Screen, SelectField } from '@/components/ui';
import { MEMBER_TYPES, useMyMemberProfile, useSaveMemberProfile, type MemberProfile, type MemberType } from '@/lib/community';
import { success } from '@/lib/haptics';
import { space } from '@/lib/theme';

export default function MyCommunityProfile() {
  const me = useMyMemberProfile();
  if (me.isLoading) return <Loading />;
  return <ProfileForm initial={me.data ?? null} />;
}

function ProfileForm({ initial }: { initial: MemberProfile | null }) {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const save = useSaveMemberProfile();
  const [f, setF] = useState({
    display_name: initial?.display_name ?? '',
    member_type: (initial?.member_type ?? 'investor') as MemberType,
    company: initial?.company ?? '',
    trade: initial?.trade ?? '',
    city: initial?.city ?? '',
    state: initial?.state ?? '',
    bio: initial?.bio ?? '',
    website: initial?.website ?? '',
    phone: initial?.phone ?? '',
  });
  const [error, setError] = useState<unknown>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const pro = ['contractor', 'agent', 'lender', 'property_manager'].includes(f.member_type);

  async function submit() {
    setError(null);
    if (f.display_name.trim().length < 2) return setError(new Error('Add a display name (at least 2 characters).'));
    try {
      await save.mutateAsync({
        display_name: f.display_name.trim(),
        member_type: f.member_type,
        company: f.company.trim() || null,
        trade: f.trade.trim() || null,
        city: f.city.trim() || null,
        state: f.state.trim().toUpperCase() || null,
        bio: f.bio.trim() || null,
        website: f.website.trim() || null,
        phone: f.phone.trim() || null,
      });
      success();
      if (next === 'new') router.replace('/community/new');
      else router.back();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <Muted style={{ marginBottom: space.lg }}>
        This is what other members see. Your properties, leases and money are never shown in the community.
      </Muted>
      <ErrorNote error={error} />
      <Field label="Display name" value={f.display_name} onChangeText={set('display_name')} placeholder="Mike L." maxLength={40} />
      <SelectField label="I am a…" value={f.member_type} options={MEMBER_TYPES} onChange={(v) => setF((p) => ({ ...p, member_type: v }))} />
      {pro && (
        <>
          <Field label="Business name" value={f.company} onChangeText={set('company')} maxLength={80} />
          <Field label="Specialty" value={f.trade} onChangeText={set('trade')} placeholder="Roofing, FHA loans, multifamily…" maxLength={60} />
        </>
      )}
      <Row gap={space.md}>
        <View style={{ flex: 2 }}>
          <Field label="City" value={f.city} onChangeText={set('city')} maxLength={60} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="State" value={f.state} onChangeText={(v) => set('state')(v.toUpperCase())} autoCapitalize="characters" maxLength={2} />
        </View>
      </Row>
      <Field label="About" value={f.bio} onChangeText={set('bio')} multiline maxLength={500} />
      {pro && (
        <>
          <Field label="Website (optional, public)" value={f.website} onChangeText={set('website')} autoCapitalize="none" keyboardType="url" maxLength={200} />
          <Field label="Business phone (optional, public)" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={30} />
        </>
      )}
      <Notice>Anything you add here is visible to all Keyhold members. Leave fields empty if you don&apos;t want to share them.</Notice>
      <Button title="Save profile" onPress={submit} loading={save.isPending} />
    </Screen>
  );
}
