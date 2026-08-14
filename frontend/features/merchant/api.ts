import type { ProductDetail } from '@/features/catalog';
import { apiFetch } from '@/lib/api';
import type { AnalyticsSummary } from './types';

export function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  return apiFetch<AnalyticsSummary>('/api/v1/analytics/summary');
}

export function updateCapabilities(
  id: string,
  body: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean },
): Promise<ProductDetail> {
  return apiFetch<ProductDetail>(`/api/v1/products/${id}/capabilities`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
