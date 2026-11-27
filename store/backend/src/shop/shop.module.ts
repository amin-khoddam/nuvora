import { Module } from '@nestjs/common';
import { ShopController } from './shop.controller.js';
import { CatalogService } from './services/catalog.service.js';
import { CategoriesService } from './services/categories.service.js';
import { CurrencyService } from './services/currency.service.js';
import { HeroSlidesService } from './services/hero-slides.service.js';
import { ProductsService } from './services/products.service.js';

@Module({
  controllers: [ShopController],
  providers: [CurrencyService, CategoriesService, HeroSlidesService, ProductsService, CatalogService],
  exports: [CurrencyService],
})
export class ShopModule {}