
import { Controller, Get, HttpCode, Patch } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { ZodBody, ZodParam, ZodQuery } from '../common/pipes/validation.pipe.js';
import type { AuthContext, ClientInfo } from './auth.types.js';
import { Client, CurrentAuth, Roles } from './decorators.js';
import {
  adminUsersQuerySchema,
  idParamSchema,
  setUserStatusSchema,
  type AdminUsersQueryDto,
  type IdParamDto,
  type SetUserStatusDto,
} from './dto/auth.dto.js';
import { AdminUsersService } from './services/admin-users.service.js';

/** Every route here requires the ADMIN role, enforced by RolesGuard from the database-backed session. */
@ApiTags('Admin')
@Roles('ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (admin only)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 20 })
  list(@ZodQuery(adminUsersQuerySchema) query: AdminUsersQueryDto) {
    return this.users.list(query.page, query.pageSize);
  }

  @Patch(':id/status')
  @HttpCode(204)
  @ZodApiBody(setUserStatusSchema)
  @ApiOperation({
    summary: 'Suspend or reactivate a user (admin only)',
    description: "Suspending revokes all of the user's sessions.",
  })
  async setStatus(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(idParamSchema) params: IdParamDto,
    @ZodBody(setUserStatusSchema) dto: SetUserStatusDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.users.setStatus(auth.user.id, params.id, dto.status, client);
  }
}
