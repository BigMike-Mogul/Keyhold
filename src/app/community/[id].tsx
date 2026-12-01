import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import { AuthorLine, timeAgo } from '@/components/CommunityUI';
import { ReportSheet } from '@/components/ReportSheet';
import { BottomSheet, Button, Card, EmptyState, ErrorNote, IconButton, ListRow, Loading, Muted, Pill, Row, Screen, Section } from '@/components/ui';
import { useUserId } from '@/lib/auth';
import {
  KINDS,
  TOPICS,
  useAddComment,
  useBlock,
  useComments,
  useDeleteComment,
  useDeletePost,
  useMyHelpful,
  useMyMemberProfile,
  usePost,
  useToggleHelpful,
} from '@/lib/community';
import { tap } from '@/lib/haptics';
import { colors, fonts, radius, space } from '@/lib/theme';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const me = useMyMemberProfile();
  const post = usePost(id);
  const comments = useComments(id);
  const helpful = useMyHelpful();
  const toggle = useToggleHelpful();
  const addComment = useAddComment();
  const deleteComment = useDeleteComment();
  const deletePost = useDeletePost();
  const block = useBlock();
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ post_id?: string; comment_id?: string } | null>(null);

  if (post.isLoading) return <Loading />;
  const p = post.data;
  if (!p)
    return (
      <Screen>
        <EmptyState icon="chatbubbles" title="Post not available" message="It may have been deleted or removed." />
      </Screen>
    );

  const mine = p.author_id === uid;
  const isHelpful = helpful.data?.has(p.id) ?? false;

  async function send() {
    const body = text.trim();
    if (!body) return;
    if (!me.data) {
      router.push('/community/profile');
      return;
    }
    try {
      await addComment.mutateAsync({ post_id: p!.id, body });
      setText('');
    } catch {
      // shown below via addComment.error
    }
  }

  function blockAuthor(userId: string, name: string) {
    Alert.alert(`Block ${name}?`, "You won't see their posts or comments anymore. They won't be told.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          await block.mutateAsync({ userId, block: true });
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen onRefresh={() => { post.refetch(); comments.refetch(); }} refreshing={post.isRefetching}>
      <Stack.Screen options={{ headerRight: () => <IconButton icon="ellipsis-horizontal" label="More options" color={colors.gold} onPress={() => setMenu(true)} /> }} />

      <Pressable accessibilityRole="button" onPress={() => router.push(`/community/member/${p.author_id}`)}>
        <AuthorLine author={p.author} when={timeAgo(p.created_at)} />
      </Pressable>
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }} gap={6}>
        <Pill label={KINDS.find((k) => k.value === p.kind)?.label ?? ''} color={colors.textMuted} bg={colors.surfaceAlt} />
        <Pill label={TOPICS.find((t) => t.value === p.topic)?.label ?? ''} />
        {(p.city || p.state) && <Pill label={[p.city, p.state].filter(Boolean).join(', ')} color={colors.textMuted} bg={colors.surfaceAlt} />}
      </Row>
      <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 22, marginTop: space.md }}>{p.title}</Text>
      <Text selectable style={{ color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 23, marginTop: space.sm }}>
        {p.body}
      </Text>

      <Row style={{ marginTop: space.lg }} gap={space.sm}>
        <Button
          title={`Helpful · ${p.helpful_count}`}
          icon={isHelpful ? 'thumbs-up' : 'thumbs-up-outline'}
          variant={isHelpful ? 'primary' : 'secondary'}
          style={{ flex: 1 }}
          disabled={mine}
          onPress={() => toggle.mutate({ postId: p.id, on: !isHelpful })}
        />
        <Button title="Profile" icon="person" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/community/member/${p.author_id}`)} />
      </Row>

      <Section title={`Replies (${comments.data?.length ?? 0})`}>
        {(comments.data ?? []).length === 0 && <Muted>No replies yet. Know someone good? Share a recommendation.</Muted>}
        {(comments.data ?? []).map((c) => (
          <Card key={c.id} style={{ marginBottom: space.sm }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => router.push(`/community/member/${c.author_id}`)}>
                <AuthorLine author={c.author} when={timeAgo(c.created_at)} />
              </Pressable>
              <IconButton
                icon="ellipsis-horizontal"
                label="Reply options"
                color={colors.textMuted}
                onPress={() => {
                  tap();
                  if (c.author_id === uid) {
                    Alert.alert('Delete your reply?', undefined, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteComment.mutate(c.id) },
                    ]);
                  } else {
                    Alert.alert('Reply options', undefined, [
                      { text: 'Report', onPress: () => setReport({ comment_id: c.id }) },
                      { text: `Block ${c.author?.display_name ?? 'member'}`, style: 'destructive', onPress: () => blockAuthor(c.author_id, c.author?.display_name ?? 'this member') },
                      { text: 'Cancel', style: 'cancel' },
                    ]);
                  }
                }}
              />
            </Row>
            <Text selectable style={{ color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: space.sm }}>
              {c.body}
            </Text>
          </Card>
        ))}
      </Section>

      <ErrorNote error={addComment.error} />
      <Row style={{ marginTop: space.md, alignItems: 'flex-end' }} gap={space.sm}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={me.data ? 'Write a reply…' : 'Set up your profile to reply'}
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.gold}
          multiline
          maxLength={2000}
          accessibilityLabel="Write a reply"
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 140,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.md,
            paddingHorizontal: space.md,
            paddingTop: 12,
            paddingBottom: 12,
            color: colors.text,
            fontFamily: fonts.body,
            fontSize: 16,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send reply"
          onPress={send}
          disabled={addComment.isPending}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.gold : colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-up" size={22} color={text.trim() ? colors.bg : colors.textFaint} />
        </Pressable>
      </Row>

      <BottomSheet visible={menu} onClose={() => setMenu(false)} title="Post options">
        {mine ? (
          <ListRow
            icon="trash"
            title="Delete my post"
            onPress={() => {
              setMenu(false);
              Alert.alert('Delete this post?', 'Replies will be deleted too.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    await deletePost.mutateAsync(p.id);
                    router.back();
                  },
                },
              ]);
            }}
          />
        ) : (
          <View>
            <ListRow icon="flag" title="Report post" onPress={() => { setMenu(false); setReport({ post_id: p.id }); }} />
            <ListRow icon="ban" title={`Block ${p.author?.display_name ?? 'this member'}`} onPress={() => { setMenu(false); blockAuthor(p.author_id, p.author?.display_name ?? 'this member'); }} />
          </View>
        )}
      </BottomSheet>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}
