import { Body, Controller, Get, HttpCode, Param, Patch, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext, ClientInfo } from './auth.types.js';
import { Client, CurrentAuth, Roles } from './decorators.js';
import { AdminUsersQueryDto, IdParamDto, SetUserStatusDto } from './dto/auth.dto.js';
import { AdminUsersService } from './services/admin-users.service.js';

/** Every route here requires the ADMIN role, enforced by `RolesGuard` from the database-backed session. */
@ApiTags('Admin')
@Roles('ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (admin only)' })
  list(@Query() query: AdminUsersQueryDto) {
    return this.users.list(query.page, query.pageSize);
  }

  @Patch(':id/status')
  @HttpCode(204)
  @ApiOperation({ summary: 'Suspend or reactivate a user (admin only)', description: 'Suspending revokes all of the user\'s sessions.' })
  async setStatus(
    @CurrentAuth() auth: AuthContext,
    @Param() params: IdParamDto,
    @Body() dto: SetUserStatusDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.users.setStatus(auth.user.id, params.id, dto.status, client);
  }
}