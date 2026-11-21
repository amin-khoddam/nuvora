-- CreateEnum
CREATE TYPE "FilterType" AS ENUM ('SELECT', 'MULTISELECT', 'RANGE');

-- CreateEnum
CREATE TYPE "RangeValueType" AS ENUM ('CURRENCY', 'NUMBER');

-- CreateTable
CREATE TABLE "Currency" (
    "code" VARCHAR(3) NOT NULL,
    "rate" DECIMAL(20,6) NOT NULL,
    "fractionDigits" INTEGER NOT NULL DEFAULT 2,
    "isManual" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Currency_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "HeroSlide" (
    "id" TEXT NOT NULL,
    "badgeEn" TEXT NOT NULL,
    "badgeFa" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "subtitleEn" TEXT NOT NULL,
    "subtitleFa" TEXT NOT NULL,
    "ctaLabelEn" TEXT NOT NULL,
    "ctaLabelFa" TEXT NOT NULL,
    "ctaHref" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "imageAltEn" TEXT NOT NULL,
    "imageAltFa" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HeroSlide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "parentId" TEXT,
    "nameEn" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilterDefinition" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" "FilterType" NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelFa" TEXT NOT NULL,
    "valueType" "RangeValueType",
    "minValue" DECIMAL(14,2),
    "maxValue" DECIMAL(14,2),
    "stepValue" DECIMAL(14,2),
    "unitEn" TEXT,
    "unitFa" TEXT,

    CONSTRAINT "FilterDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilterOption" (
    "id" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelFa" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FilterOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RangePreset" (
    "id" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "fromValue" DECIMAL(14,2) NOT NULL,
    "toValue" DECIMAL(14,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RangePreset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryFilter" (
    "categoryId" TEXT NOT NULL,
    "filterId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CategoryFilter_pkey" PRIMARY KEY ("categoryId","filterId")
);

-- CreateTable
CREATE TABLE "Seller" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "rating" DECIMAL(2,1),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Seller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "descriptionFa" TEXT NOT NULL,
    "highlightsEn" TEXT[],
    "highlightsFa" TEXT[],
    "imageUrl" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "priceUsd" DECIMAL(12,2) NOT NULL,
    "compareAtPriceUsd" DECIMAL(12,2),
    "discountPercent" INTEGER,
    "rating" DECIMAL(2,1) NOT NULL,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "featuredRank" INTEGER,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSpec" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelFa" TEXT NOT NULL,
    "valueEn" TEXT NOT NULL,
    "valueFa" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductSpec_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttribute" (
    "productId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "ProductAttribute_pkey" PRIMARY KEY ("productId","key")
);

-- CreateTable
CREATE TABLE "ProductSeller" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductSeller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productSellerId" TEXT NOT NULL,
    "colorKey" TEXT NOT NULL,
    "colorNameEn" TEXT NOT NULL,
    "colorNameFa" TEXT NOT NULL,
    "hex" VARCHAR(7) NOT NULL,
    "priceUsd" DECIMAL(12,2) NOT NULL,
    "compareAtPriceUsd" DECIMAL(12,2),
    "stock" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HeroSlide_isActive_sortOrder_idx" ON "HeroSlide"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "Category_parentId_sortOrder_idx" ON "Category"("parentId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Category_parentId_slug_key" ON "Category"("parentId", "slug");

-- CreateIndex
CREATE INDEX "FilterDefinition_key_idx" ON "FilterDefinition"("key");

-- CreateIndex
CREATE INDEX "FilterOption_definitionId_sortOrder_idx" ON "FilterOption"("definitionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "FilterOption_definitionId_value_key" ON "FilterOption"("definitionId", "value");

-- CreateIndex
CREATE INDEX "RangePreset_definitionId_sortOrder_idx" ON "RangePreset"("definitionId", "sortOrder");

-- CreateIndex
CREATE INDEX "CategoryFilter_categoryId_sortOrder_idx" ON "CategoryFilter"("categoryId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Seller_slug_key" ON "Seller"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "Product_isPublished_createdAt_idx" ON "Product"("isPublished", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Product_isPublished_isFeatured_featuredRank_idx" ON "Product"("isPublished", "isFeatured", "featuredRank");

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- CreateIndex
CREATE INDEX "Product_priceUsd_idx" ON "Product"("priceUsd");

-- CreateIndex
CREATE INDEX "Product_rating_idx" ON "Product"("rating");

-- CreateIndex
CREATE INDEX "ProductImage_productId_sortOrder_idx" ON "ProductImage"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "ProductSpec_productId_sortOrder_idx" ON "ProductSpec"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "ProductAttribute_key_value_idx" ON "ProductAttribute"("key", "value");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSeller_productId_sellerId_key" ON "ProductSeller"("productId", "sellerId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productSellerId_colorKey_key" ON "ProductVariant"("productSellerId", "colorKey");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilterOption" ADD CONSTRAINT "FilterOption_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "FilterDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RangePreset" ADD CONSTRAINT "RangePreset_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "FilterDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryFilter" ADD CONSTRAINT "CategoryFilter_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryFilter" ADD CONSTRAINT "CategoryFilter_filterId_fkey" FOREIGN KEY ("filterId") REFERENCES "FilterDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSpec" ADD CONSTRAINT "ProductSpec_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSeller" ADD CONSTRAINT "ProductSeller_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSeller" ADD CONSTRAINT "ProductSeller_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productSellerId_fkey" FOREIGN KEY ("productSellerId") REFERENCES "ProductSeller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Root categories (parentId IS NULL) must also have unique slugs; the composite unique index treats NULLs as distinct.
CREATE UNIQUE INDEX "Category_root_slug_key" ON "Category" ("slug") WHERE "parentId" IS NULL;

ALTER TABLE "Currency"
    ADD CONSTRAINT "Currency_rate_positive_chk" CHECK ("rate" > 0),
  ADD CONSTRAINT "Currency_fraction_digits_chk" CHECK ("fractionDigits" BETWEEN 0 AND 4);

ALTER TABLE "FilterDefinition"
    ADD CONSTRAINT "FilterDefinition_range_chk" CHECK (
        ("type" = 'RANGE'
            AND "valueType" IS NOT NULL
            AND "minValue" IS NOT NULL
            AND "maxValue" IS NOT NULL
            AND "stepValue" IS NOT NULL
            AND "minValue" <= "maxValue"
            AND "stepValue" > 0)
            OR "type" <> 'RANGE'
        );

ALTER TABLE "RangePreset"
    ADD CONSTRAINT "RangePreset_order_chk" CHECK ("fromValue" <= "toValue");

ALTER TABLE "Product"
    ADD CONSTRAINT "Product_price_chk" CHECK ("priceUsd" >= 0),
  ADD CONSTRAINT "Product_compare_chk" CHECK ("compareAtPriceUsd" IS NULL OR "compareAtPriceUsd" >= "priceUsd"),
  ADD CONSTRAINT "Product_discount_chk" CHECK ("discountPercent" IS NULL OR "discountPercent" BETWEEN 1 AND 99),
  ADD CONSTRAINT "Product_rating_chk" CHECK ("rating" BETWEEN 0 AND 5),
  ADD CONSTRAINT "Product_review_count_chk" CHECK ("reviewCount" >= 0);

ALTER TABLE "ProductVariant"
    ADD CONSTRAINT "ProductVariant_price_chk" CHECK ("priceUsd" >= 0),
  ADD CONSTRAINT "ProductVariant_compare_chk" CHECK ("compareAtPriceUsd" IS NULL OR "compareAtPriceUsd" >= "priceUsd"),
  ADD CONSTRAINT "ProductVariant_stock_chk" CHECK ("stock" >= 0),
  ADD CONSTRAINT "ProductVariant_hex_chk" CHECK ("hex" ~ '^#[0-9a-fA-F]{6}$');