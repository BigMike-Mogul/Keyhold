// Community board: shared posts to find contractors, agents, lenders and more.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { friendlyError } from './api';
import { useUserId } from './auth';
import { supabase } from './supabase';

export type MemberType = 'investor' | 'homeowner' | 'contractor' | 'agent' | 'lender' | 'property_manager' | 'other';
export type PostKind = 'looking_for' | 'offering' | 'discussion';
export type Topic = 'contractors' | 'agents' | 'lenders' | 'property_managers' | 'general';

export type MemberProfile = {
  user_id: string;
  display_name: string;
  member_type: MemberType;
  company: string | null;
  trade: string | null;
  city: string | null;
  state: string | null;
  bio: string | null;
  website: string | null;
  phone: string | null;
  created_at: string;
};

export type Post = {
  id: string;
  author_id: string;
  kind: PostKind;
  topic: Topic;
  title: string;
  body: string;
  city: string | null;
  state: string | null;
  comment_count: number;
  helpful_count: number;
  created_at: string;
  author?: MemberProfile;
};

export type Comment = {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: MemberProfile;
};

export const MEMBER_TYPES: { value: MemberType; label: string }[] = [
  { value: 'investor', label: 'Investor / landlord' },
  { value: 'homeowner', label: 'Homeowner' },
  { value: 'contractor', label: 'Contractor' },
  { value: 'agent', label: 'Real estate agent' },
  { value: 'lender', label: 'Mortgage lender' },
  { value: 'property_manager', label: 'Property manager' },
  { value: 'other', label: 'Other' },
];

export const TOPICS: { value: Topic; label: string }[] = [
  { value: 'contractors', label: 'Contractors' },
  { value: 'agents', label: 'Agents' },
  { value: 'lenders', label: 'Lenders' },
  { value: 'property_managers', label: 'Property managers' },
  { value: 'general', label: 'General' },
];

export const KINDS: { value: PostKind; label: string }[] = [
  { value: 'looking_for', label: 'Looking for' },
  { value: 'offering', label: 'Offering services' },
  { value: 'discussion', label: 'Discussion' },
];

export const memberTypeLabel = (t: MemberType) => MEMBER_TYPES.find((m) => m.value === t)?.label ?? 'Member';
export const isPro = (t: MemberType) => t === 'contractor' || t === 'agent' || t === 'lender' || t === 'property_manager';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendlyError(res.error.message));
  return res.data as T;
}

/** Attach author profiles (one extra query instead of a join keeps this simple and fast). */
async function withAuthors<T extends { author_id: string }>(rows: T[]): Promise<(T & { author?: MemberProfile })[]> {
  const ids = [...new Set(rows.map((r) => r.author_id))];
  if (ids.length === 0) return rows;
  const profiles = check(await supabase.from('member_profiles').select('*').in('user_id', ids)) as MemberProfile[];
  const byId = new Map(profiles.map((p) => [p.user_id, p]));
  return rows.map((r) => ({ ...r, author: byId.get(r.author_id) }));
}

// ---------- My public profile ----------
export function useMyMemberProfile() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['member-profile', 'me', uid],
    enabled: !!uid,
    queryFn: async () => check(await supabase.from('member_profiles').select('*').eq('user_id', uid!).maybeSingle()) as MemberProfile | null,
  });
}

export function useSaveMemberProfile() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (input: Omit<MemberProfile, 'user_id' | 'created_at'>) =>
      check(await supabase.from('member_profiles').upsert({ user_id: uid, ...input }, { onConflict: 'user_id' }).select().single()) as MemberProfile,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['member-profile'] });
      qc.invalidateQueries({ queryKey: ['community'] });
    },
  });
}

export function useMemberProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ['member-profile', userId],
    enabled: !!userId,
    queryFn: async () => check(await supabase.from('member_profiles').select('*').eq('user_id', userId!).maybeSingle()) as MemberProfile | null,
  });
}

// ---------- Posts ----------
export function usePosts(filter: { topic?: Topic; state?: string; search?: string; authorId?: string }) {
  return useQuery({
    queryKey: ['community', 'posts', filter],
    queryFn: async () => {
      let q = supabase.from('community_posts').select('*').order('created_at', { ascending: false }).limit(50);
      if (filter.topic) q = q.eq('topic', filter.topic);
      if (filter.state) q = q.eq('state', filter.state.toUpperCase());
      if (filter.authorId) q = q.eq('author_id', filter.authorId);
      if (filter.search) {
        const s = filter.search.replace(/[%,()\\]/g, '');
        q = q.or(`title.ilike.%${s}%,body.ilike.%${s}%,city.ilike.%${s}%`);
      }
      return withAuthors(check(await q) as Post[]);
    },
  });
}

export function usePost(id: string | undefined) {
  return useQuery({
    queryKey: ['community', 'post', id],
    enabled: !!id,
    queryFn: async () => {
      const post = check(await supabase.from('community_posts').select('*').eq('id', id!).maybeSingle()) as Post | null;
      if (!post) return null;
      return (await withAuthors([post]))[0];
    },
  });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Pick<Post, 'kind' | 'topic' | 'title' | 'body' | 'city' | 'state'>) =>
      check(await supabase.from('community_posts').insert(input).select().single()) as Post,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('community_posts').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}

// ---------- Comments ----------
export function useComments(postId: string | undefined) {
  return useQuery({
    queryKey: ['community', 'comments', postId],
    enabled: !!postId,
    queryFn: async () =>
      withAuthors(check(await supabase.from('community_comments').select('*').eq('post_id', postId!).order('created_at', { ascending: true }).limit(200)) as Comment[]),
  });
}

export function useAddComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { post_id: string; body: string }) =>
      check(await supabase.from('community_comments').insert(input).select().single()) as Comment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}

export function useDeleteComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('community_comments').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}

// ---------- Helpful ----------
export function useMyHelpful() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['community', 'helpful', uid],
    enabled: !!uid,
    queryFn: async () => new Set((check(await supabase.from('community_helpful').select('post_id').eq('user_id', uid!)) as { post_id: string }[]).map((r) => r.post_id)),
  });
}

export function useToggleHelpful() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async ({ postId, on }: { postId: string; on: boolean }) =>
      on
        ? check(await supabase.from('community_helpful').insert({ post_id: postId, user_id: uid }))
        : check(await supabase.from('community_helpful').delete().eq('post_id', postId).eq('user_id', uid!)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}

// ---------- Safety ----------
export function useReport() {
  return useMutation({
    mutationFn: async (input: { post_id?: string; comment_id?: string; reason: string; details?: string }) => {
      const res = await supabase.from('community_reports').insert(input);
      if (res.error && !res.error.message.includes('duplicate')) throw new Error(friendlyError(res.error.message));
      return true;
    },
  });
}

export function useBlockedIds() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['community', 'blocks', uid],
    enabled: !!uid,
    queryFn: async () => (check(await supabase.from('community_blocks').select('blocked_id').eq('blocker_id', uid!)) as { blocked_id: string }[]).map((b) => b.blocked_id),
  });
}

export function useBlock() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async ({ userId, block }: { userId: string; block: boolean }) =>
      block
        ? check(await supabase.from('community_blocks').insert({ blocker_id: uid, blocked_id: userId }))
        : check(await supabase.from('community_blocks').delete().eq('blocker_id', uid!).eq('blocked_id', userId)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
  });
}
