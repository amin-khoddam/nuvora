import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SecurityEventsService } from '../auth/services/security-events.service.js';
import type { ClientInfo } from '../auth/auth.types.js';
import { ADDRESS_SELECT, toAddress } from './account.mapper.js';
import { MAX_ADDRESSES, TX_OPTIONS } from './account.constants.js';
import type { AddressBodyDto } from './dto/account.dto.js';
import type { AddressListResponseDto, AddressResponseDto } from './dto/account-response.dto.js';

const notFound = () => new NotFoundException({ code: 'ADDRESS_NOT_FOUND', message: 'Address not found' });

@Injectable()
export class AddressesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SecurityEventsService,
  ) {}

  /** Default first, then newest. Only the signed-in user's addresses are ever read. */
  async list(userId: string): Promise<AddressListResponseDto> {
    const rows = await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      select: ADDRESS_SELECT,
    });
    return { data: rows.map(toAddress) };
  }

  /** The first address is always the default. A new default replaces the old one in the same transaction. */
  async create(userId: string, dto: AddressBodyDto, client: ClientInfo): Promise<AddressResponseDto> {
    const row = await this.prisma.$transaction(async (tx) => {
      const count = await tx.address.count({ where: { userId } });
      if (count >= MAX_ADDRESSES) {
        throw new ConflictException({ code: 'ADDRESS_LIMIT', message: 'The address limit has been reached' });
      }

      const makeDefault = dto.isDefault || count === 0;
      if (makeDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });

      return tx.address.create({ data: { ...dto, userId, isDefault: makeDefault }, select: ADDRESS_SELECT });
    }, TX_OPTIONS);

    await this.events.record('ADDRESS_CREATED', { userId, client });
    return { data: toAddress(row) };
  }

  /** Ownership is part of the query, so another user's id is indistinguishable from a missing one. */
  async update(userId: string, id: string, dto: AddressBodyDto, client: ClientInfo): Promise<AddressResponseDto> {
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
      if (!existing) throw notFound();

      // The only default cannot be un-defaulted by an edit; make another address the default instead.
      const makeDefault = dto.isDefault || existing.isDefault;
      if (makeDefault && !existing.isDefault) {
        await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
      }
      const result = await tx.address.updateMany({ where: { id, userId }, data: { ...dto, isDefault: makeDefault } });
      if (result.count !== 1) throw notFound();

      return tx.address.findFirstOrThrow({ where: { id, userId }, select: ADDRESS_SELECT });
    }, TX_OPTIONS);

    await this.events.record('ADDRESS_UPDATED', { userId, client });
    return { data: toAddress(row) };
  }

  async setDefault(userId: string, id: string, client: ClientInfo): Promise<AddressListResponseDto> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { id: true } });
      if (!existing) throw notFound();

      await tx.address.updateMany({ where: { userId, isDefault: true, id: { not: id } }, data: { isDefault: false } });
      await tx.address.updateMany({ where: { id, userId }, data: { isDefault: true } });
    }, TX_OPTIONS);

    await this.events.record('ADDRESS_UPDATED', { userId, client });
    return this.list(userId);
  }

  /** Deleting the default promotes the newest remaining address. */
  async remove(userId: string, id: string, client: ClientInfo): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
      if (!existing) throw notFound();

      await tx.address.deleteMany({ where: { id, userId } });
      if (existing.isDefault) {
        const next = await tx.address.findFirst({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], select: { id: true } });
        if (next) await tx.address.updateMany({ where: { id: next.id, userId }, data: { isDefault: true } });
      }
    }, TX_OPTIONS);

    await this.events.record('ADDRESS_DELETED', { userId, client });
  }
}