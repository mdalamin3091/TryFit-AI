-- CreateEnum
CREATE TYPE "TryOnMode" AS ENUM ('photo', 'live');

-- CreateEnum
CREATE TYPE "TryOnEngine" AS ENUM ('fashn_vton', 'face_overlay');

-- CreateEnum
CREATE TYPE "TryOnCategory" AS ENUM ('clothing', 'eyewear');

-- CreateEnum
CREATE TYPE "OverlayAnchor" AS ENUM ('eyes');

-- CreateEnum
CREATE TYPE "TryOnEventType" AS ENUM ('started', 'completed', 'failed');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "liveTryOnEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "overlayAnchor" "OverlayAnchor",
ADD COLUMN     "overlayAssetUrl" TEXT,
ADD COLUMN     "photoTryOnEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "tryOnCategory" "TryOnCategory" NOT NULL DEFAULT 'clothing',
ALTER COLUMN "garmentCategory" DROP NOT NULL,
ALTER COLUMN "garmentPhotoType" DROP NOT NULL,
ALTER COLUMN "garmentPhotoType" DROP DEFAULT;

-- CreateTable
CREATE TABLE "TryOnEvent" (
    "id" TEXT NOT NULL,
    "productId" TEXT,
    "mode" "TryOnMode" NOT NULL,
    "engine" "TryOnEngine" NOT NULL,
    "type" "TryOnEventType" NOT NULL,
    "seeded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TryOnEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TryOnEvent_createdAt_idx" ON "TryOnEvent"("createdAt");

-- CreateIndex
CREATE INDEX "TryOnEvent_mode_idx" ON "TryOnEvent"("mode");

-- AddForeignKey
ALTER TABLE "TryOnEvent" ADD CONSTRAINT "TryOnEvent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
