import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PostCard } from '@/components/CommunityUI';
import { Button, Card, EmptyState, ErrorNote, Fab, Field, Muted, Row, Screen, Segmented, Skeleton } from '@/components/ui';
import { TOPICS, useMyMemberProfile, usePosts, type Topic } from '@/lib/community';
import { colors, space } from '@/lib/theme';

export default function Community() {
  const me = useMyMemberProfile();
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [state, setState] = useState('');
  const posts = usePosts({ topic: topic === 'all' ? undefined : topic, search: query || undefined, state: state.length === 2 ? state : undefined });
  const list = posts.data ?? [];

  function newPost() {
    router.push(me.data ? '/community/new' : '/community/profile?next=new');
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={() => posts.refetch()} refreshing={posts.isRefetching}>
        <Muted style={{ marginBottom: space.md }}>
          Find and recommend contractors, agents, lenders and property managers. Ask the community, or offer your services.
        </Muted>
        {!me.isLoading && !me.data && (
          <Card style={{ marginBottom: space.md, borderColor: colors.gold }}>
            <Muted style={{ marginBottom: space.sm }}>Set up your community profile to post and comment. Only what you add there is shown to other members.</Muted>
            <Button title="Set up profile" icon="person-circle" onPress={() => router.push('/community/profile')} />
          </Card>
        )}
        <Row gap={space.sm}>
          <View style={{ flex: 3 }}>
            <Field label="Search" value={search} onChangeText={setSearch} onSubmitEditing={() => setQuery(search.trim())} returnKeyType="search" placeholder="roofer, FHA lender…" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="State" value={state} onChangeText={(v) => setState(v.toUpperCase())} autoCapitalize="characters" maxLength={2} placeholder="CT" />
          </View>
        </Row>
        <Segmented options={[{ value: 'all', label: 'All' }, ...TOPICS]} value={topic} onChange={setTopic} />
        <ErrorNote error={posts.error} />
        <View style={{ marginTop: space.md }}>
          {posts.isLoading ? (
            <Skeleton rows={3} />
          ) : list.length === 0 ? (
            <EmptyState
              icon="people"
              title="No posts here yet"
              message="Be the first: ask for a recommendation or tell people what you offer."
              action={<Button title="Write a post" icon="create" onPress={newPost} />}
            />
          ) : (
            list.map((p) => <PostCard key={p.id} post={p} />)
          )}
        </View>
      </Screen>
      <Fab label="New post" onPress={newPost} />
    </View>
  );
}
