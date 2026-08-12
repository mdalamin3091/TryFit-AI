import type { APIRequestContext, APIResponse } from '@playwright/test';
import { expect } from '@playwright/test';

/**
 * Every success response is `{ success, message, meta, data }` — see
 * src/utils/sendResponse.ts. Tests assert on `data`, so unwrapping lives here
 * rather than being repeated in every spec.
 */
export interface Envelope<T> {
  success: boolean;
  message: string;
  meta: unknown;
  data: T;
}

/** Asserts the response is OK and returns its `data`. */
export async function dataOf<T>(response: APIResponse): Promise<T> {
  expect(
    response.ok(),
    `expected 2xx, got ${response.status()}: ${await response.text()}`,
  ).toBeTruthy();
  const body = (await response.json()) as Envelope<T>;
  expect(body.success).toBe(true);
  return body.data;
}

export interface ErrorBody {
  success: false;
  message: string;
  /** Present only for Zod failures — see src/errors/handleZodError.ts. */
  errorSources?: Array<{ path: string | number; message: string }>;
}

/** Asserts the response failed with `status` and returns the error message. */
export async function errorOf(response: APIResponse, status: number): Promise<string> {
  expect(
    response.status(),
    `expected ${status}, got ${response.status()}: ${await response.text()}`,
  ).toBe(status);
  const body = (await response.json()) as ErrorBody;
  expect(body.success).toBe(false);
  return body.message;
}

/**
 * Asserts a 400 whose Zod detail names `field`.
 *
 * A validation failure collapses to the message "Validation Error"; the field
 * that actually failed only appears in `errorSources`. That detail is what the
 * client needs in order to point at the right input, so it is what these tests
 * assert on rather than the generic message.
 */
export async function validationErrorOn(response: APIResponse, field: string): Promise<void> {
  expect(
    response.status(),
    `expected 400, got ${response.status()}: ${await response.text()}`,
  ).toBe(400);
  const body = (await response.json()) as ErrorBody;

  expect(body.message).toBe('Validation Error');
  expect(
    body.errorSources?.map((source) => source.path),
    `no errorSources entry for "${field}"`,
  ).toContain(field);
}

/**
 * Fetches a seeded product by slug. Fails the test if the seed is missing.
 *
 * The type parameter is constrained to `{ id: string }` only — callers that
 * need one field should be able to declare one field rather than restate the
 * whole product shape.
 */
export async function productBySlug<T extends { id: string }>(
  request: APIRequestContext,
  slug: string,
): Promise<T> {
  const response = await request.get(`/api/v1/products/${slug}`);
  expect(
    response.ok(),
    `product "${slug}" not found — run \`npm run db:seed\` before the tests`,
  ).toBeTruthy();
  return dataOf<T>(response);
}

/** Fetches the first seeded preset model id. */
export async function firstPresetId(request: APIRequestContext): Promise<string> {
  const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
  expect(presets.length, 'no preset models — run `npm run db:seed`').toBeGreaterThan(0);
  return presets[0]!.id;
}

/**
 * Polls a try-on job until it leaves pending/processing.
 *
 * Deliberately not a fixed sleep: with TRYON_PROVIDER=mock this settles in
 * about a second, and a hard-coded wait would either be flaky or slow.
 */
export async function waitForJob(
  request: APIRequestContext,
  id: string,
  timeoutMs = 30_000,
): Promise<{ id: string; status: string; resultUrl: string | null; errorMessage: string | null }> {
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const job = await dataOf<{
      id: string;
      status: string;
      resultUrl: string | null;
      errorMessage: string | null;
    }>(await request.get(`/api/v1/try-on/${id}`));

    if (job.status === 'completed' || job.status === 'failed') return job;
    if (Date.now() > deadline) throw new Error(`job ${id} stuck in "${job.status}"`);

    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
