import { apiFetch } from '@/lib/api';
import type { CreateTryOnPayload, PresetModel, TryOnJob } from './types';

export function createTryOn(payload: CreateTryOnPayload): Promise<TryOnJob> {
  const form = new FormData();
  form.append('personSource', payload.personSource);
  form.append('garmentSource', payload.garmentSource);

  if (payload.presetModelId) form.append('presetModelId', payload.presetModelId);
  if (payload.personImage) form.append('personImage', payload.personImage);
  if (payload.productId) form.append('productId', payload.productId);
  if (payload.garmentImage) form.append('garmentImage', payload.garmentImage);
  if (payload.garmentCategory) form.append('garmentCategory', payload.garmentCategory);

  // apiFetch omits the JSON Content-Type for FormData, so the browser sets the
  // multipart boundary itself.
  return apiFetch<TryOnJob>('/api/v1/try-on', { method: 'POST', body: form });
}

export function getTryOn(id: string): Promise<TryOnJob> {
  return apiFetch<TryOnJob>(`/api/v1/try-on/${id}`);
}

export function getPresetModels(): Promise<PresetModel[]> {
  return apiFetch<PresetModel[]>('/api/v1/preset-models');
}
