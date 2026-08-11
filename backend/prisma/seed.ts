// Must be first: `tsx prisma/seed.ts` runs outside the Express app, so nothing
// else on this path calls dotenv.config() and DATABASE_URL would be undefined.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, GarmentCategory, GarmentPhotoType } from '../src/generated/client';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) throw new Error('DATABASE_URL is not set');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/*
 * Real product and person photography, taken from the try-on model's own
 * example set (huggingface.co/spaces/fashn-ai/fashn-vton-1.5, Apache-2.0).
 * They are curated for this model, which is why results look like a real
 * try-on rather than a smear.
 *
 * `garmentCategory` and `garmentPhotoType` are copied from that Space's
 * app.py — they are not guesses. Sending `flat_lay` for a garment shot on a
 * model measurably degrades the output, so these must stay accurate.
 *
 * The file extensions are deliberately mixed (.png/.jpeg/.webp/.jpg) — they
 * are the originals, and imageUrl must carry the real one.
 */
const PRODUCTS = [
  {
    file: 'garment0.png',
    slug: 'logo-crew-tee',
    name: 'Logo Crew Tee',
    description: 'Mid-weight cotton crew neck with a chest logo. Regular fit.',
    price: 29,
    category: 'Tops',
    garmentCategory: GarmentCategory.tops,
    garmentPhotoType: GarmentPhotoType.model,
  },
  {
    file: 'garment1.jpeg',
    slug: 'ruched-puff-sleeve-dress',
    name: 'Ruched Puff-Sleeve Mini Dress',
    description: 'Off-shoulder mini with ruched bodice and a bubble hem.',
    price: 149,
    category: 'Dresses',
    garmentCategory: GarmentCategory.one_pieces,
    garmentPhotoType: GarmentPhotoType.model,
  },
  {
    file: 'garment2.webp',
    slug: 'oversized-graphic-tee',
    name: 'Oversized Graphic Tee',
    description: 'Boxy heavyweight tee with a full front print and drop shoulders.',
    price: 45,
    category: 'Tops',
    garmentCategory: GarmentCategory.tops,
    garmentPhotoType: GarmentPhotoType.model,
  },
  {
    file: 'garment3.jpeg',
    slug: 'denim-puff-sleeve-top',
    name: 'Denim Puff-Sleeve Crop Top',
    description: 'Cropped denim top with broderie puff sleeves and a square neck.',
    price: 69,
    category: 'Tops',
    garmentCategory: GarmentCategory.tops,
    garmentPhotoType: GarmentPhotoType.flat_lay,
  },
  {
    file: 'garment4.webp',
    slug: 'floral-halter-top',
    name: 'Floral Halter Top',
    description: 'Printed halter-neck top with a tie back. Part of the resort set.',
    price: 79,
    category: 'Tops',
    garmentCategory: GarmentCategory.tops,
    garmentPhotoType: GarmentPhotoType.model,
  },
  {
    file: 'garment5.jpeg',
    slug: 'tiered-eyelet-skirt',
    name: 'Tiered Eyelet Mini Skirt',
    description: 'Shirred-waist mini with tiered eyelet ruffles.',
    price: 89,
    category: 'Skirts',
    garmentCategory: GarmentCategory.bottoms,
    garmentPhotoType: GarmentPhotoType.flat_lay,
  },
  {
    file: 'garment6.webp',
    slug: 'sequin-off-shoulder-gown',
    name: 'Sequin Off-Shoulder Gown',
    description: 'Floor-length sequin gown with an off-shoulder neckline and thigh slit.',
    price: 320,
    category: 'Occasion',
    garmentCategory: GarmentCategory.one_pieces,
    garmentPhotoType: GarmentPhotoType.model,
  },
  {
    file: 'garment7.jpg',
    slug: 'classic-logo-tee',
    name: 'Classic Logo Tee',
    description: 'The everyday tee, photographed flat. Unisex sizing.',
    price: 25,
    category: 'Tops',
    garmentCategory: GarmentCategory.tops,
    garmentPhotoType: GarmentPhotoType.flat_lay,
  },
];

const PRESET_COUNT = 7; // person0.png … person6.png

async function main(): Promise<void> {
  // Replace rather than upsert: the catalog is a fixed demo set, and leaving
  // rows from a previous seed behind means products pointing at deleted files.
  // TryOnJob's foreign keys are ON DELETE SET NULL, so past jobs survive.
  await prisma.product.deleteMany();
  await prisma.presetModel.deleteMany();

  for (const p of PRODUCTS) {
    await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        price: p.price,
        category: p.category,
        imageUrl: `/uploads/products/${p.file}`,
        garmentCategory: p.garmentCategory,
        garmentPhotoType: p.garmentPhotoType,
      },
    });
  }

  for (let i = 0; i < PRESET_COUNT; i++) {
    await prisma.presetModel.create({
      data: {
        label: `Model ${String(i + 1).padStart(2, '0')}`,
        imageUrl: `/uploads/presets/person${i}.png`,
        sortOrder: i,
      },
    });
  }

  console.log('products:', await prisma.product.count(), 'presets:', await prisma.presetModel.count());
}

main().finally(() => void prisma.$disconnect());
