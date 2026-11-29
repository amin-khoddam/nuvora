import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AccountController } from './account.controller.js';
import { AddressesService } from './addresses.service.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AccountController],
  providers: [ProfileService, AddressesService],
})
export class AccountModule {}