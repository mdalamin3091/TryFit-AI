import { apiFetch } from '@/lib/api';
import type { HistoryEntry, StorePlatform, User } from './types';

export function getMe(): Promise<User> {
  return apiFetch<User>('/api/v1/users/me');
}

export function getHistory(): Promise<HistoryEntry[]> {
  return apiFetch<HistoryEntry[]>('/api/v1/try-on/history');
}

export function signIn(email: string): Promise<User> {
  return apiFetch<User>('/api/v1/users/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function connectStore(input: { platform: StorePlatform; storeName: string }): Promise<User> {
  return apiFetch<User>('/api/v1/users/me/store', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
