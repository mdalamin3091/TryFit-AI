import type { Product, TryOnMode } from '../../generated/client';
import { prisma } from '../../lib/prisma';
import { engineFor } from '../try-on/try-on.registry';
import ApiError from '../../utils/ApiError';
import type {
  ModeCapability,
  ProductCapabilities,
  ProductDetail,
  ProductSummary,
} from './product.types';

/**
 * Capability (what the platform supports) intersected with configuration
 * (what the merchant switched on). A merchant cannot enable what the registry
 * has no engine for — which is exactly what the dashboard's disabled toggles
 * are showing.
 */
function capabilitiesFor(p: Product): ProductCapabilities {
  const build = (mode: TryOnMode, merchantEnabled: boolean): ModeCapability => {
    const engine = engineFor(mode, p.tryOnCategory);
    const supported = engine !== null;
    return { supported, enabled: supported && merchantEnabled, engine };
  };

  return {
    photo: build('photo', p.photoTryOnEnabled),
    live: build('live', p.liveTryOnEnabled),
  };
}

function toSummary(p: Product): ProductSummary {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    // Decimal -> string: serializing as a JS number loses precision.
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
    tryOnCategory: p.tryOnCategory,
    capabilities: capabilitiesFor(p),
  };
}

function toDetail(p: Product): ProductDetail {
  return {
    ...toSummary(p),
    description: p.description,
    overlayAssetUrl: p.overlayAssetUrl,
    overlayAnchor: p.overlayAnchor,
  };
}

const listProducts = async (): Promise<ProductSummary[]> => {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: 'asc' },
  });

  return products.map(toSummary);
};

const getProductBySlug = async (slug: string): Promise<ProductDetail> => {
  const p = await prisma.product.findUnique({ where: { slug } });
  if (!p || !p.active) throw new ApiError(404, 'Product not found');

  return toDetail(p);
};

const updateCapabilities = async (
  id: string,
  input: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean },
): Promise<ProductDetail> => {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Product not found');

  // Only the merchant switches move. Whether a mode is *supported* comes from
  // the registry and is not writable through this endpoint.
  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...(input.photoTryOnEnabled !== undefined && { photoTryOnEnabled: input.photoTryOnEnabled }),
      ...(input.liveTryOnEnabled !== undefined && { liveTryOnEnabled: input.liveTryOnEnabled }),
    },
  });

  return toDetail(updated);
};

export const productService = { listProducts, getProductBySlug, updateCapabilities };
