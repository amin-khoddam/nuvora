
import { Controller, Delete, Get, HttpCode, Patch, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthContext, ClientInfo } from '../auth/auth.types.js';
import { Client, CurrentAuth, Public } from '../auth/decorators.js';
import { SessionCookieService } from '../auth/services/session-cookie.service.js';
import { tokenSchema, type TokenDto } from '../auth/dto/auth.dto.js';
import { ZodBody, ZodParam } from '../common/pipes/validation.pipe.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { Lang } from '../shop/locale.js';
import type { Locale } from '../shop/shop.constants.js';
import { ACCOUNT_THROTTLE, SENSITIVE_THROTTLE } from './account.constants.js';
import { listCountries } from './countries.js';
import {
  addressBodySchema,
  addressParamSchema,
  updateIdentitySchema,
  updatePhoneSchema,
  deleteAccountSchema,
  emailChangeSchema,
  type AddressBodyDto,
  type AddressParamDto,
  type UpdateIdentityDto,
  type UpdatePhoneDto,
  type DeleteAccountDto,
  type EmailChangeDto,
} from './dto/account.dto.js';
import {
  AddressListResponseDto,
  AddressResponseDto,
  CountryListResponseDto,
  ProfileResponseDto,
} from './dto/account-response.dto.js';
import { AddressesService } from './addresses.service.js';
import { ProfileService } from './profile.service.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { EmailChangeService } from './email-change.service.js';

/**
 * Every route needs a session (global guard). The user id always comes from the session.
 */
@ApiTags('Account')
@Throttle({ default: ACCOUNT_THROTTLE.write })
@Controller('account')
export class AccountController {
  constructor(
    private readonly profile: ProfileService,
    private readonly addresses: AddressesService,
    private readonly emailChange: EmailChangeService,
    private readonly deletion: AccountDeletionService,
    private readonly cookies: SessionCookieService,
  ) {}

  @Get('profile')
  @Throttle({ default: ACCOUNT_THROTTLE.read })
  @ApiOperation({ summary: 'Your profile' })
  @ApiOkResponse({ type: ProfileResponseDto })
  getProfile(@CurrentAuth() auth: AuthContext) {
    return this.profile.get(auth.user.id);
  }

  @Patch('profile/identity')
  @ZodApiBody(updateIdentitySchema)
  @ApiOperation({
    summary: 'Update first name, last name, nationality or birth date',
    description: 'Only the fields sent change; `null` clears one.',
  })
  @ApiOkResponse({ type: ProfileResponseDto })
  updateIdentity(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(updateIdentitySchema) dto: UpdateIdentityDto,
    @Client() client: ClientInfo,
  ) {
    return this.profile.updateIdentity(auth.user.id, dto, client);
  }

  @Patch('profile/phone')
  @ZodApiBody(updatePhoneSchema)
  @ApiOperation({
    summary: 'Update the phone number',
    description:
      'Stored in E.164 format. It is contact information only: it is not verified and not unique. `null` clears it.',
  })
  @ApiOkResponse({ type: ProfileResponseDto })
  updatePhone(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(updatePhoneSchema) dto: UpdatePhoneDto,
    @Client() client: ClientInfo,
  ) {
    return this.profile.updatePhone(auth.user.id, dto, client);
  }

  @Get('countries')
  @Throttle({ default: ACCOUNT_THROTTLE.read })
  @ApiOperation({ summary: 'Countries in the request language' })
  @ApiOkResponse({ type: CountryListResponseDto })
  countries(@Lang() locale: Locale) {
    return { data: listCountries(locale) };
  }

  @Get('addresses')
  @Throttle({ default: ACCOUNT_THROTTLE.read })
  @ApiOperation({
    summary: 'Your addresses',
    description: 'The default address comes first.',
  })
  @ApiOkResponse({ type: AddressListResponseDto })
  listAddresses(@CurrentAuth() auth: AuthContext) {
    return this.addresses.list(auth.user.id);
  }

  @Post('addresses')
  @HttpCode(201)
  @ZodApiBody(addressBodySchema)
  @ApiOperation({
    summary: 'Add an address',
    description: '409 `ADDRESS_LIMIT` after 10 addresses. The first address becomes the default.',
  })
  @ApiOkResponse({ type: AddressResponseDto })
  createAddress(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(addressBodySchema) dto: AddressBodyDto,
    @Client() client: ClientInfo,
  ) {
    return this.addresses.create(auth.user.id, dto, client);
  }

  @Put('addresses/:id')
  @ZodApiBody(addressBodySchema)
  @ApiParam({ name: 'id' })
  @ApiOperation({
    summary: 'Replace an address',
    description: '404 for an address that is not yours.',
  })
  @ApiOkResponse({ type: AddressResponseDto })
  updateAddress(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(addressParamSchema) params: AddressParamDto,
    @ZodBody(addressBodySchema) dto: AddressBodyDto,
    @Client() client: ClientInfo,
  ) {
    return this.addresses.update(auth.user.id, params.id, dto, client);
  }

  @Put('addresses/:id/default')
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Make an address the default' })
  @ApiOkResponse({ type: AddressListResponseDto })
  setDefaultAddress(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(addressParamSchema) params: AddressParamDto,
    @Client() client: ClientInfo,
  ) {
    return this.addresses.setDefault(auth.user.id, params.id, client);
  }

  @Delete('addresses/:id')
  @HttpCode(204)
  @ApiParam({ name: 'id' })
  @ApiOperation({
    summary: 'Delete an address',
    description: 'Deleting the default promotes the newest remaining one.',
  })
  @ApiNoContentResponse()
  removeAddress(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(addressParamSchema) params: AddressParamDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.addresses.remove(auth.user.id, params.id, client);
  }

  @Post('email/change')
  @HttpCode(202)
  @Throttle({ default: SENSITIVE_THROTTLE })
  @ZodApiBody(emailChangeSchema)
  @ApiOperation({
    summary: 'Ask to change the account email',
    description:
      'Needs the current password. A confirmation link is sent to the NEW address and nothing changes until it is opened. Answers 202 whether or not the address is already in use.',
  })
  async requestEmailChange(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(emailChangeSchema) dto: EmailChangeDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ) {
    await this.emailChange.request(auth.user.id, dto, locale, client);
    return { data: { status: 'accepted' } };
  }

  @Public()
  @Post('email/confirm')
  @HttpCode(204)
  @Throttle({ default: SENSITIVE_THROTTLE })
  @ZodApiBody(tokenSchema)
  @ApiNoContentResponse()
  @ApiOperation({
    summary: 'Confirm an email change with the token from the emailed link',
    description: 'Switches the email, signs out every device and notifies the old address.',
  })
  async confirmEmailChange(
    @ZodBody(tokenSchema) dto: TokenDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.emailChange.confirm(dto.token, locale, client);
  }

  @Post('delete')
  @HttpCode(204)
  @Throttle({ default: SENSITIVE_THROTTLE })
  @ZodApiBody(deleteAccountSchema)
  @ApiNoContentResponse()
  @ApiOperation({
    summary: 'Delete the account',
    description:
      'Needs the current password. Personal data is erased and every session revoked. 409 for an administrator account.',
  })
  async deleteAccount(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(deleteAccountSchema) dto: DeleteAccountDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.deletion.delete(auth.user.id, dto.password, locale, client);
    this.cookies.clear(response);
  }
}
