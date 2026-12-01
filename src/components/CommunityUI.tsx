import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { isPro, KINDS, memberTypeLabel, TOPICS, type MemberProfile, type Post } from '@/lib/community';
import { colors, fonts, space } from '@/lib/theme';

import { Card, Muted, Pill, Row } from './ui';

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.goldSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: colors.gold, fontFamily: fonts.bodySemi, fontSize: size * 0.38 }}>{initials(name || '?')}</Text>
    </View>
  );
}

export function AuthorLine({ author, when }: { author?: MemberProfile; when?: string }) {
  const name = author?.display_name ?? 'Member';
  return (
    <Row gap={space.sm}>
      <Avatar name={name} size={34} />
      <View style={{ flex: 1 }}>
        <Row gap={6}>
          <Text style={{ color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 }} numberOfLines={1}>
            {name}
          </Text>
          {author && isPro(author.member_type) && <Ionicons name="briefcase" size={13} color={colors.gold} accessibilityLabel="Professional" />}
        </Row>
        <Muted style={{ fontSize: 12 }} numberOfLines={1}>
          {[author ? memberTypeLabel(author.member_type) : null, author?.company, when].filter(Boolean).join(' · ')}
        </Muted>
      </View>
    </Row>
  );
}

const kindColor = {
  looking_for: { color: colors.blue, bg: 'rgba(96,165,250,0.12)' },
  offering: { color: colors.green, bg: colors.greenSoft },
  discussion: { color: colors.textMuted, bg: colors.surfaceAlt },
};

export function PostCard({ post }: { post: Post }) {
  const kind = KINDS.find((k) => k.value === post.kind)!;
  return (
    <Card onPress={() => router.push(`/community/${post.id}`)} style={{ marginBottom: space.md }}>
      <AuthorLine author={post.author} when={timeAgo(post.created_at)} />
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }} gap={6}>
        <Pill label={kind.label} color={kindColor[post.kind].color} bg={kindColor[post.kind].bg} />
        <Pill label={TOPICS.find((t) => t.value === post.topic)?.label ?? ''} color={colors.gold} bg={colors.goldSoft} />
        {(post.city || post.state) && <Pill label={[post.city, post.state].filter(Boolean).join(', ')} color={colors.textMuted} bg={colors.surfaceAlt} />}
      </Row>
      <Text style={{ color: colors.text, fontFamily: fonts.heading, fontSize: 16, marginTop: space.sm }}>{post.title}</Text>
      <Muted numberOfLines={3} style={{ marginTop: 4 }}>
        {post.body}
      </Muted>
      <Row style={{ marginTop: space.md }} gap={space.lg}>
        <Row gap={4}>
          <Ionicons name="chatbubble-outline" size={15} color={colors.textMuted} />
          <Muted style={{ fontSize: 13 }}>{post.comment_count}</Muted>
        </Row>
        <Row gap={4}>
          <Ionicons name="thumbs-up-outline" size={15} color={colors.textMuted} />
          <Muted style={{ fontSize: 13 }}>{post.helpful_count} helpful</Muted>
        </Row>
      </Row>
    </Card>
  );
}
