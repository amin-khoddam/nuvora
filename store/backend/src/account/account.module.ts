import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AccountController } from './account.controller.js';
import { AddressesService } from './addresses.service.js';
import { ProfileService } from './profile.service.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { EmailChangeService } from './email-change.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AccountController],
  providers: [
    ProfileService,
    AddressesService,
    EmailChangeService,
    AccountDeletionService,
  ],
})
export class AccountModule {}