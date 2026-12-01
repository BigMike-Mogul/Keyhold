import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from './auth';
import { callFunction, supabase } from './supabase';
import type {
  ChatMessage,
  Contractor,
  Diagnosis,
  Lease,
  PlanInfo,
  Profile,
  Property,
  ScheduledEvent,
  Transaction,
  Unit,
} from './types';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendlyError(res.error.message));
  return res.data as T;
}

/** Turn database errors into messages a person can act on. */
export function friendlyError(message: string) {
  const limit = message.match(/(?:PLAN_LIMIT|COMMUNITY): (.*)/);
  if (limit) return limit[1];
  if (message.includes('row-level security')) return "You don't have access to do that.";
  return message;
}

// ---------- Profile & plan ----------
export function useProfile() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['profile', uid],
    enabled: !!uid,
    queryFn: async () => check(await supabase.from('profiles').select('*').eq('id', uid!).single()) as Profile,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, 'full_name' | 'user_type'>>) =>
      check(await supabase.from('profiles').update(patch).eq('id', uid!).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

export function usePlan() {
  const uid = useUserId();
  return useQuery({
    queryKey: ['plan', uid],
    enabled: !!uid,
    queryFn: async () => check(await supabase.rpc('my_plan')) as PlanInfo,
  });
}

// ---------- Properties ----------
export function useProperties() {
  return useQuery({
    queryKey: ['properties'],
    queryFn: async () =>
      check(await supabase.from('properties').select('*').order('created_at', { ascending: true })) as Property[],
  });
}

export function useProperty(id: string | undefined) {
  return useQuery({
    queryKey: ['properties', id],
    enabled: !!id,
    queryFn: async () => check(await supabase.from('properties').select('*').eq('id', id!).single()) as Property,
  });
}

export function useSaveProperty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<Property> & { id?: string }) => {
      const { id, ...rest } = input;
      if (id) return check(await supabase.from('properties').update(rest).eq('id', id).select().single()) as Property;
      return check(await supabase.from('properties').insert(rest).select().single()) as Property;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['properties'] });
      qc.invalidateQueries({ queryKey: ['plan'] });
    },
  });
}

export function useDeleteProperty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('properties').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries(),
  });
}

// ---------- Units ----------
export function useUnits(propertyId?: string) {
  return useQuery({
    queryKey: ['units', propertyId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('units').select('*').order('label');
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q) as Unit[];
    },
  });
}

export function useSaveUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<Unit> & { property_id: string }) =>
      check(await supabase.from('units').insert(input).select().single()) as Unit,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['units'] }),
  });
}

export function useDeleteUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('units').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['units'] }),
  });
}

// ---------- Leases ----------
export function useLeases(propertyId?: string) {
  return useQuery({
    queryKey: ['leases', propertyId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('leases').select('*').order('end_date', { ascending: true, nullsFirst: false });
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q) as Lease[];
    },
  });
}

export function useLease(id: string | undefined) {
  return useQuery({
    queryKey: ['leases', 'one', id],
    enabled: !!id,
    queryFn: async () => check(await supabase.from('leases').select('*').eq('id', id!).single()) as Lease,
  });
}

export function useSaveLease() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<Lease> & { id?: string }) => {
      const { id, ...rest } = input;
      if (id) return check(await supabase.from('leases').update(rest).eq('id', id).select().single()) as Lease;
      return check(await supabase.from('leases').insert(rest).select().single()) as Lease;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leases'] }),
  });
}

export function useDeleteLease() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('leases').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leases'] }),
  });
}

export function useAnalyzeLease() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (leaseId: string) => callFunction<{ analysis: Lease['analysis'] }>('lease-analyze', { leaseId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leases'] });
      qc.invalidateQueries({ queryKey: ['plan'] });
    },
  });
}

// ---------- Transactions ----------
export function useTransactions(propertyId?: string) {
  return useQuery({
    queryKey: ['transactions', propertyId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('transactions').select('*').order('date', { ascending: false }).limit(1000);
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q) as Transaction[];
    },
  });
}

export function useSaveTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<Transaction>) =>
      check(await supabase.from('transactions').insert(input).select().single()) as Transaction,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transactions'] }),
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('transactions').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transactions'] }),
  });
}

// ---------- Diagnoses ----------
export function useDiagnoses(propertyId?: string) {
  return useQuery({
    queryKey: ['diagnoses', propertyId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('diagnoses').select('*').order('created_at', { ascending: false });
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q) as Diagnosis[];
    },
  });
}

export function useDiagnosis(id: string | undefined) {
  return useQuery({
    queryKey: ['diagnoses', 'one', id],
    enabled: !!id,
    queryFn: async () => check(await supabase.from('diagnoses').select('*').eq('id', id!).single()) as Diagnosis,
  });
}

export function useRunDiagnosis() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      propertyId: string | null;
      title: string;
      description: string;
      imagePaths: string[];
    }) => callFunction<{ diagnosis: Diagnosis }>('diagnose', input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['diagnoses'] });
      qc.invalidateQueries({ queryKey: ['plan'] });
    },
  });
}

export function useUpdateDiagnosisStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Diagnosis['status'] }) =>
      check(await supabase.from('diagnoses').update({ status }).eq('id', id).select().single()),
    onMutate: async ({ id, status }) => {
      // Optimistic update so the status pill changes instantly.
      await qc.cancelQueries({ queryKey: ['diagnoses', 'one', id] });
      const prev = qc.getQueryData<Diagnosis>(['diagnoses', 'one', id]);
      if (prev) qc.setQueryData(['diagnoses', 'one', id], { ...prev, status });
      return { prev };
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.prev) qc.setQueryData(['diagnoses', 'one', id], ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['diagnoses'] }),
  });
}

// ---------- Calendar ----------
export function useEvents(range?: { from: Date; to: Date }, propertyId?: string) {
  return useQuery({
    queryKey: ['events', range?.from.toISOString(), range?.to.toISOString(), propertyId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('scheduled_events').select('*').order('starts_at');
      if (range) q = q.gte('starts_at', range.from.toISOString()).lt('starts_at', range.to.toISOString());
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q) as ScheduledEvent[];
    },
  });
}

export function useSaveEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<ScheduledEvent> & { id?: string }) => {
      const { id, ...rest } = input;
      if (id)
        return check(
          await supabase.from('scheduled_events').update(rest).eq('id', id).select().single(),
        ) as ScheduledEvent;
      return check(await supabase.from('scheduled_events').insert(rest).select().single()) as ScheduledEvent;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => check(await supabase.from('scheduled_events').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

// ---------- Contractors ----------
export function useContractors(filter: { category?: string; search?: string }) {
  return useQuery({
    queryKey: ['contractors', filter.category ?? '', filter.search ?? ''],
    queryFn: async () => {
      let q = supabase.from('contractors').select('*').limit(100);
      if (filter.category) q = q.ilike('category', filter.category);
      if (filter.search) {
        const s = filter.search.replace(/[%,()]/g, '');
        q = q.or(`city.ilike.%${s}%,state.ilike.%${s}%,name.ilike.%${s}%`);
      }
      const rows = check(await q) as Contractor[];
      return rows.sort((a, b) => contractorScore(b) - contractorScore(a));
    },
  });
}

/** Blend rating, review volume, price and trust signals into one ranking score. */
export function contractorScore(c: Contractor) {
  const rating = (c.rating ?? 0) / 5;
  const volume = Math.min(1, Math.log10((c.review_count ?? 0) + 1) / 3);
  const price = c.price_level ? (5 - c.price_level) / 4 : 0.5;
  const trust = (c.licensed_insured ? 0.6 : 0) + (c.offers_emergency ? 0.4 : 0);
  return rating * 0.5 + volume * 0.2 + price * 0.15 + trust * 0.15;
}

// ---------- Holly ----------
export function useChat() {
  return useQuery({
    queryKey: ['chat'],
    queryFn: async () =>
      check(
        await supabase.from('chat_messages').select('*').order('created_at', { ascending: true }).limit(200),
      ) as ChatMessage[],
  });
}

export function useSendChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (message: string) => callFunction<{ reply: string }>('holly-chat', { message }),
    onMutate: async (message) => {
      await qc.cancelQueries({ queryKey: ['chat'] });
      const prev = qc.getQueryData<ChatMessage[]>(['chat']) ?? [];
      qc.setQueryData<ChatMessage[]>(
        ['chat'],
        [...prev, { id: `tmp-${Date.now()}`, role: 'user', content: message, created_at: new Date().toISOString() }],
      );
      return { prev };
    },
    onError: (_e, _m, ctx) => ctx && qc.setQueryData(['chat'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['chat'] }),
  });
}

export function useClearChat() {
  const qc = useQueryClient();
  const uid = useUserId();
  return useMutation({
    mutationFn: async () => check(await supabase.from('chat_messages').delete().eq('owner_id', uid!)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chat'] }),
  });
}

// ---------- Account ----------
export async function deleteAccount() {
  await callFunction('delete-account', {});
  await supabase.auth.signOut();
}
