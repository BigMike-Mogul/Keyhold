// Data hooks for phase 2: rent collection, email, admin and web checkout.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { friendlyError } from './api';
import { callFunction, supabase } from './supabase';
import type { EmailLog, RentPayment } from './types';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendlyError(res.error.message));
  return res.data as T;
}

export function currentPeriod(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// ---------- Rent ----------
/** Creates any missing charges for the month (idempotent on the server), then loads them. */
export function useRentPayments(period: string) {
  return useQuery({
    queryKey: ['rent', period],
    queryFn: async () => {
      await supabase.rpc('generate_rent_charges', { for_user: null, for_period: period });
      return check(
        await supabase.from('rent_payments').select('*').eq('period', period).order('due_date').order('tenant_name'),
      ) as RentPayment[];
    },
  });
}

export function useOverdueRent() {
  return useQuery({
    queryKey: ['rent', 'overdue'],
    queryFn: async () => {
      // Refresh this month's charges and late flags first (no-op on the free plan).
      await supabase.rpc('generate_rent_charges', { for_user: null, for_period: currentPeriod() });
      return check(await supabase.from('rent_payments').select('*').eq('status', 'overdue').order('due_date').limit(50)) as RentPayment[];
    },
  });
}

export function useMarkRent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, paid }: { id: string; paid: boolean; period: string }) =>
      paid
        ? check(await supabase.rpc('mark_rent_paid', { payment_id: id }))
        : check(await supabase.rpc('mark_rent_unpaid', { payment_id: id })),
    // Optimistic: the row flips right away and rolls back if the server says no.
    onMutate: async ({ id, paid, period }) => {
      await qc.cancelQueries({ queryKey: ['rent', period] });
      const prev = qc.getQueryData<RentPayment[]>(['rent', period]);
      if (prev) {
        qc.setQueryData<RentPayment[]>(
          ['rent', period],
          prev.map((p) => (p.id === id ? { ...p, status: paid ? 'paid' : 'pending', paid_date: paid ? new Date().toISOString().slice(0, 10) : null } : p)),
        );
      }
      return { prev, period };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['rent', ctx.period], ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['rent'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useSendRentReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (paymentId: string) => callFunction<{ sent: boolean; via?: string; reason?: string }>('rent-reminders', { mode: 'manual', paymentId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rent'] }),
  });
}

// ---------- Email ----------
export function useGmailStatus() {
  return useQuery({
    queryKey: ['gmail-status'],
    queryFn: () => callFunction<{ connected: boolean; email: string | null }>('gmail', { action: 'status' }),
    staleTime: 60_000,
  });
}

export async function gmailConnectUrl() {
  const { url } = await callFunction<{ url: string }>('gmail', { action: 'start' });
  return url;
}

export function useGmailDisconnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => callFunction('gmail', { action: 'disconnect' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gmail-status'] }),
  });
}

export function useSendEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { to: string; subject: string; body: string }) =>
      callFunction<{ sent: boolean; from: string }>('gmail', { action: 'send', ...input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['email-log'] }),
  });
}

export function useEmailLog() {
  return useQuery({
    queryKey: ['email-log'],
    queryFn: async () => check(await supabase.from('email_log').select('*').order('created_at', { ascending: false }).limit(30)) as EmailLog[],
  });
}

// ---------- Settings & billing ----------
export function usePublicSettings() {
  return useQuery({
    queryKey: ['public-settings'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const rows = check(await supabase.from('platform_settings').select('key,value').eq('is_public', true)) as { key: string; value: unknown }[];
      return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
    },
  });
}

export async function startWebCheckout(productId: string, quantity = 1) {
  const { url } = await callFunction<{ url: string }>('stripe-checkout', { productId, quantity });
  return url;
}

// ---------- Admin ----------
export function adminCall<T>(action: string, extra: Record<string, unknown> = {}) {
  return callFunction<T>('admin', { action, ...extra });
}

export function useAdmin<T>(action: string, extra: Record<string, unknown> = {}, enabled = true) {
  return useQuery({
    queryKey: ['admin', action, extra],
    enabled,
    queryFn: () => adminCall<T>(action, extra),
  });
}

export function useAdminMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, ...extra }: { action: string } & Record<string, unknown>) => adminCall(action, extra),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}
