import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Linking, Text, View } from 'react-native';

import { Avatar, PostCard } from '@/components/CommunityUI';
import { Button, Card, EmptyState, Loading, Muted, Pill, Row, Screen, Section } from '@/components/ui';
import { useUserId } from '@/lib/auth';
import { isPro, memberTypeLabel, useBlock, useMemberProfile, usePosts } from '@/lib/community';
import { colors, fonts, space } from '@/lib/theme';

export default function MemberProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const profile = useMemberProfile(id);
  const posts = usePosts({ authorId: id });
  const block = useBlock();

  if (profile.isLoading) return <Loading />;
  const m = profile.data;
  if (!m)
    return (
      <Screen>
        <EmptyState icon="person" title="Profile not available" message="This member may have left or is hidden for you." />
      </Screen>
    );
  const me = m.user_id === uid;
  const site = m.website ? (m.website.startsWith('http') ? m.website : `https://${m.website}`) : null;

  return (
    <Screen onRefresh={() => { profile.refetch(); posts.refetch(); }} refreshing={profile.isRefetching}>
      <View style={{ alignItems: 'center', marginTop: space.md }}>
        <Avatar name={m.display_name} size={72} />
        <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 22, marginTop: space.md }}>{m.display_name}</Text>
        <Row style={{ marginTop: space.sm }}>
          <Pill label={memberTypeLabel(m.member_type)} />
          {m.trade ? <Pill label={m.trade} color={colors.textMuted} bg={colors.surfaceAlt} /> : null}
        </Row>
        {m.company ? <Muted style={{ marginTop: space.sm }}>{m.company}</Muted> : null}
        {m.city || m.state ? <Muted>{[m.city, m.state].filter(Boolean).join(', ')}</Muted> : null}
      </View>

      {m.bio ? (
        <Card style={{ marginTop: space.lg }}>
          <Text selectable style={{ color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 }}>
            {m.bio}
          </Text>
        </Card>
      ) : null}

      {isPro(m.member_type) && (m.phone || site) && (
        <Row style={{ marginTop: space.lg }} gap={space.sm}>
          {m.phone ? <Button title="Call" icon="call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${m.phone}`)} /> : null}
          {site ? <Button title="Website" icon="globe" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(site)} /> : null}
        </Row>
      )}
      {me ? (
        <Button title="Edit my profile" variant="secondary" icon="create" style={{ marginTop: space.lg }} onPress={() => router.push('/community/profile')} />
      ) : (
        <Button
          title="Block member"
          variant="ghost"
          icon="ban"
          style={{ marginTop: space.md }}
          onPress={() =>
            Alert.alert(`Block ${m.display_name}?`, "You won't see their posts or comments anymore.", [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Block',
                style: 'destructive',
                onPress: async () => {
                  await block.mutateAsync({ userId: m.user_id, block: true });
                  router.back();
                },
              },
            ])
          }
        />
      )}
      <Muted style={{ textAlign: 'center', marginTop: space.sm, fontSize: 12 }}>
        Keyhold doesn&apos;t vet community members. Check licenses and insurance before hiring.
      </Muted>

      <Section title="Posts">
        {(posts.data ?? []).length === 0 ? <Muted>No posts yet.</Muted> : (posts.data ?? []).map((p) => <PostCard key={p.id} post={p} />)}
      </Section>
    </Screen>
  );
}
