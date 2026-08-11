import { prisma } from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import type { ProductDetail, ProductSummary } from './product.types';

const listProducts = async (): Promise<ProductSummary[]> => {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: 'asc' },
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    // Decimal -> string: serializing as a JS number loses precision.
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
  }));
};

const getProductBySlug = async (slug: string): Promise<ProductDetail> => {
  const p = await prisma.product.findUnique({ where: { slug } });
  if (!p || !p.active) throw new ApiError(404, 'Product not found');

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
    description: p.description,
  };
};

export const productService = { listProducts, getProductBySlug };
