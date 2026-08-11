import { apiFetch } from '@/lib/api';
import type { ProductDetail, ProductSummary } from './types';

export function getProducts(): Promise<ProductSummary[]> {
  return apiFetch<ProductSummary[]>('/api/v1/products');
}

export function getProduct(slug: string): Promise<ProductDetail> {
  return apiFetch<ProductDetail>(`/api/v1/products/${slug}`);
}
