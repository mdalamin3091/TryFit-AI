import { test, expect } from '@playwright/test';
import {
  dataOf,
  errorOf,
  firstPresetId,
  productBySlug,
  validationErrorOn,
  waitForJob,
} from '../helpers/api';

interface JobResponse {
  id: string;
  status: string;
  resultUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}

/** multipart/form-data — the endpoint is behind multer, not a JSON body parser. */
function form(fields: Record<string, string>): { multipart: Record<string, string> } {
  return { multipart: fields };
}

test.describe('try-on job lifecycle', () => {
  test('creating a job returns 202 immediately with a pending status', async ({ request }) => {
    const product = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const response = await request.post(
      '/api/v1/try-on',
      form({
        personSource: 'preset',
        presetModelId: presetId,
        garmentSource: 'catalog',
        productId: product.id,
      }),
    );

    // The contract the client depends on: respond before the work is done.
    // A synchronous response here would blow past the fetch timeout.
    expect(response.status()).toBe(202);
    const job = await dataOf<JobResponse>(response);
    expect(['pending', 'processing']).toContain(job.status);
    expect(job.resultUrl).toBeNull();
  });

  test('a job completes and its result is served', async ({ request }) => {
    const product = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const created = await dataOf<JobResponse>(
      await request.post(
        '/api/v1/try-on',
        form({
          personSource: 'preset',
          presetModelId: presetId,
          garmentSource: 'catalog',
          productId: product.id,
        }),
      ),
    );

    const finished = await waitForJob(request, created.id);

    expect(finished.status, `job failed: ${finished.errorMessage}`).toBe('completed');
    expect(finished.resultUrl).not.toBeNull();

    const image = await request.get(finished.resultUrl!);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/');
  });

  test('a preset person requires a preset id', async ({ request }) => {
    const product = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');

    const response = await request.post(
      '/api/v1/try-on',
      form({ personSource: 'preset', garmentSource: 'catalog', productId: product.id }),
    );

    await validationErrorOn(response, 'presetModelId');
  });

  test('a catalog garment requires a product id', async ({ request }) => {
    const presetId = await firstPresetId(request);

    const response = await request.post(
      '/api/v1/try-on',
      form({ personSource: 'preset', presetModelId: presetId, garmentSource: 'catalog' }),
    );

    await validationErrorOn(response, 'productId');
  });

  test('an uploaded garment requires a garment category', async ({ request }) => {
    const presetId = await firstPresetId(request);

    // No catalog product, so nothing can supply the category — the request
    // must be rejected rather than reaching the provider without one.
    const response = await request.post(
      '/api/v1/try-on',
      form({ personSource: 'preset', presetModelId: presetId, garmentSource: 'upload' }),
    );

    await validationErrorOn(response, 'garmentCategory');
  });

  test('an unknown preset id returns 404', async ({ request }) => {
    const product = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');

    const response = await request.post(
      '/api/v1/try-on',
      form({
        personSource: 'preset',
        presetModelId: '00000000-0000-4000-8000-000000000000',
        garmentSource: 'catalog',
        productId: product.id,
      }),
    );

    await errorOf(response, 404);
  });

  test('fetching an unknown job returns 404', async ({ request }) => {
    const response = await request.get('/api/v1/try-on/00000000-0000-4000-8000-000000000000');
    await errorOf(response, 404);
  });
});
