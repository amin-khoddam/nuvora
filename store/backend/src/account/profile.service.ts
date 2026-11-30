import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SecurityEventsService } from '../auth/services/security-events.service.js';
import type { ClientInfo } from '../auth/auth.types.js';
import { PROFILE_SELECT, toProfile } from './account.mapper.js';
import type { UpdateIdentityDto, UpdatePhoneDto } from './dto/account.dto.js';
import type { ProfileResponseDto } from './dto/account-response.dto.js';
import { TX_OPTIONS } from './account.constants.js'

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SecurityEventsService,
  ) {}

  /** Always the signed-in user's own row: the id comes from the session, never from the request. */
  async get(userId: string): Promise<ProfileResponseDto> {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: PROFILE_SELECT });
    return { data: toProfile(row) };
  }

  async updateIdentity(userId: string, dto: UpdateIdentityDto, client: ClientInfo): Promise<ProfileResponseDto> {
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.firstName !== undefined && { firstName: dto.firstName }),
          ...(dto.lastName !== undefined && { lastName: dto.lastName }),
          ...(dto.nationality !== undefined && { nationality: dto.nationality }),
          ...(dto.birthDate !== undefined && {
            birthDate: dto.birthDate === null ? null : new Date(`${dto.birthDate}T00:00:00.000Z`),
          }),
        },
        select: PROFILE_SELECT,
      });

      // `name` is the display name used in the header and in emails; keep it in step with the parts.
      if (dto.firstName !== undefined || dto.lastName !== undefined) {
        const name = [updated.firstName, updated.lastName].filter(Boolean).join(' ').slice(0, 100) || null;
        await tx.user.update({ where: { id: userId }, data: { name } });
      }
      return updated;
    }, TX_OPTIONS);

    await this.events.record('PROFILE_UPDATED', { userId, client });
    return { data: toProfile(row) };
  }

  async updatePhone(userId: string, dto: UpdatePhoneDto, client: ClientInfo): Promise<ProfileResponseDto> {
    const row = await this.prisma.user.update({
      where: { id: userId },
      data: { phone: dto.phone },
      select: PROFILE_SELECT,
    });
    await this.events.record('PROFILE_UPDATED', { userId, client });
    return { data: toProfile(row) };
  }
}