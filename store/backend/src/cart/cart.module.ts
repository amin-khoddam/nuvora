import { Module } from '@nestjs/common';
import { ShopModule } from '../shop/shop.module.js';
import { CartController } from './cart.controller.js';
import { CartService } from './cart.service.js';
import { WishlistController } from './wishlist.controller.js';
import { WishlistService } from './wishlist.service.js';

/** Authentication, CSRF and rate limiting come from the global guards registered by `AuthModule` and `CoreModule`. */
@Module({
  imports: [ShopModule],
  controllers: [CartController, WishlistController],
  providers: [CartService, WishlistService],
})
export class CartModule {}