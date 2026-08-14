import type { StorePlatform } from '@/features/account';

/**
 * One entry per path offered on /integrations. `id` doubles as the
 * StorePlatform value for the three connectable paths; 'rest-api' is not a
 * StorePlatform — there is nothing to "connect", it documents an endpoint
 * that already exists.
 */
export interface IntegrationPath {
  id: StorePlatform | 'rest-api';
  name: string;
  tagline: string;
  steps: string[];
  snippet?: string;
}

// Verbatim per the task brief — {API_KEY} is substituted at render time.
export const WIDGET_SNIPPET = `<script
  src="https://cdn.tryfit.ai/widget.js"
  data-api-key="{API_KEY}">
</script>`;

// Mirrors the real multipart contract: try-on.upload.ts fields personImage /
// garmentImage, and try-on.validation.ts's personSource / garmentSource /
// garmentCategory / garmentPhotoType. Keep this in sync if that shape moves.
export const REST_API_SNIPPET = `curl -X POST https://api.tryfit.ai/api/v1/try-on \\
  -H "x-api-key: {API_KEY}" \\
  -F personSource=upload \\
  -F garmentSource=upload \\
  -F garmentCategory=tops \\
  -F garmentPhotoType=flat_lay \\
  -F personImage=@person.jpg \\
  -F garmentImage=@garment.jpg`;

export const INTEGRATIONS: IntegrationPath[] = [
  {
    id: 'shopify',
    name: 'Shopify',
    tagline: 'A Try It On button on every product page, styled to match your theme.',
    steps: [
      'Install the TryFit app from the Shopify App Store',
      'Pick which collections show the Try It On button',
      'Publish — no theme code to edit',
    ],
  },
  {
    id: 'woocommerce',
    name: 'WooCommerce',
    tagline: 'A WordPress plugin that adds try-on to your existing product pages.',
    steps: [
      'Install the TryFit plugin from the WordPress plugin directory',
      'Paste your store API key into the plugin settings',
      'Try-on appears automatically on every product with a photo',
    ],
  },
  {
    id: 'custom',
    name: 'Custom website',
    tagline: 'One script tag adds try-on to any site — no framework required.',
    steps: [
      'Paste the snippet before </body>',
      'Tag product images with data-tryfit-product-id',
      'The widget reads the image already on the page',
    ],
    snippet: WIDGET_SNIPPET,
  },
  {
    id: 'rest-api',
    name: 'REST API',
    tagline: 'Call the same endpoint the storefront uses, from your own backend.',
    steps: [
      'Connect a store above to generate an API key',
      'POST the person and garment photos as multipart form data',
      'Poll the job until its status is completed',
    ],
    snippet: REST_API_SNIPPET,
  },
];
