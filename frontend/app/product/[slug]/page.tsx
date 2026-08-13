import { ProductDetailView } from '@/features/product';

// Route files stay thin — all UI lives in the feature. PageProps is generated
// per route in .next/types; params is a Promise in this Next version.
export default async function ProductPage({ params }: PageProps<'/product/[slug]'>) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}
