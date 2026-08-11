-- CreateEnum
CREATE TYPE "GarmentCategory" AS ENUM ('tops', 'bottoms', 'one_pieces');

-- CreateEnum
CREATE TYPE "GarmentPhotoType" AS ENUM ('flat_lay', 'model');

-- CreateEnum
CREATE TYPE "TryOnStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "PersonSource" AS ENUM ('upload', 'preset');

-- CreateEnum
CREATE TYPE "GarmentSource" AS ENUM ('upload', 'catalog');

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "category" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "garmentCategory" "GarmentCategory" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PresetModel" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PresetModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TryOnJob" (
    "id" TEXT NOT NULL,
    "status" "TryOnStatus" NOT NULL DEFAULT 'pending',
    "personSource" "PersonSource" NOT NULL,
    "personImagePath" TEXT,
    "presetModelId" TEXT,
    "garmentSource" "GarmentSource" NOT NULL,
    "productId" TEXT,
    "garmentImagePath" TEXT,
    "garmentCategory" "GarmentCategory" NOT NULL,
    "garmentPhotoType" "GarmentPhotoType" NOT NULL DEFAULT 'flat_lay',
    "resultPath" TEXT,
    "provider" TEXT NOT NULL,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TryOnJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "TryOnJob_expiresAt_idx" ON "TryOnJob"("expiresAt");

-- CreateIndex
CREATE INDEX "TryOnJob_status_idx" ON "TryOnJob"("status");

-- AddForeignKey
ALTER TABLE "TryOnJob" ADD CONSTRAINT "TryOnJob_presetModelId_fkey" FOREIGN KEY ("presetModelId") REFERENCES "PresetModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TryOnJob" ADD CONSTRAINT "TryOnJob_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
