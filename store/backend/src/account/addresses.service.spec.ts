import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SecurityEventsService } from '../auth/services/security-events.service.js';
import { AddressesService } from './addresses.service.js';
import type { AddressBodyDto } from './dto/account.dto.js';

const USER = 'cuseraaaaaaaaaaaaaaaaaaa';
const A1 = 'caddressaaaaaaaaaaaaaaaa';
const A2 = 'caddressbbbbbbbbbbbbbbbb';
const CLIENT = { ip: undefined, userAgent: undefined };

const dto: AddressBodyDto = {
  label: 'Home', firstName: 'A', lastName: 'B', phone: '+989121234567', country: 'IR', region: 'T', city: 'T',
  street: 'Valiasr 12', postalCode: null, plate: null, unit: null, isDefault: false,
};

function createDb() {
  const row = { id: A1, ...dto, isDefault: true };
  const db = {
    address: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findFirstOrThrow: vi.fn().mockResolvedValue(row),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue(row),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((work: (tx: unknown) => unknown) => work(db));
  return db;
}

describe('AddressesService', () => {
  let db: ReturnType<typeof createDb>;
  let events: { record: ReturnType<typeof vi.fn> };
  let service: AddressesService;

  beforeEach(() => {
    db = createDb();
    events = { record: vi.fn() };
    service = new AddressesService(db as unknown as PrismaService, events as unknown as SecurityEventsService);
  });

  it('lists only the signed-in user\'s addresses, default first', async () => {
    await service.list(USER);
    const args = db.address.findMany.mock.calls[0]?.[0];

    expect(args.where).toEqual({ userId: USER });
    expect(args.orderBy[0]).toEqual({ isDefault: 'desc' });
  });

  describe('create', () => {
    it('makes the first address the default and stores it under the session user', async () => {
      await service.create(USER, dto, CLIENT);

      expect(db.address.create.mock.calls[0]?.[0].data).toMatchObject({ userId: USER, isDefault: true });
      expect(events.record).toHaveBeenCalledWith('ADDRESS_CREATED', { userId: USER, client: CLIENT });
    });

    it('clears the old default when a new default is requested', async () => {
      db.address.count.mockResolvedValue(2);
      await service.create(USER, { ...dto, isDefault: true }, CLIENT);

      expect(db.address.updateMany).toHaveBeenCalledWith({ where: { userId: USER, isDefault: true }, data: { isDefault: false } });
    });

    it('keeps the old default for an ordinary new address', async () => {
      db.address.count.mockResolvedValue(2);
      await service.create(USER, dto, CLIENT);

      expect(db.address.updateMany).not.toHaveBeenCalled();
      expect(db.address.create.mock.calls[0]?.[0].data.isDefault).toBe(false);
    });

    it('refuses an 11th address', async () => {
      db.address.count.mockResolvedValue(10);
      const error = await service.create(USER, dto, CLIENT).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ConflictException);
      expect(error instanceof ConflictException && error.getResponse()).toMatchObject({ code: 'ADDRESS_LIMIT' });
      expect(db.address.create).not.toHaveBeenCalled();
    });
  });

  describe('ownership (IDOR)', () => {
    it('treats another user\'s address as missing for update, default and delete', async () => {
      db.address.findFirst.mockResolvedValue(null);

      for (const call of [
        () => service.update(USER, A1, dto, CLIENT),
        () => service.setDefault(USER, A1, CLIENT),
        () => service.remove(USER, A1, CLIENT),
      ]) {
        expect(await call().catch((caught: unknown) => caught)).toBeInstanceOf(NotFoundException);
      }
      expect(db.address.deleteMany).not.toHaveBeenCalled();
      expect(db.address.updateMany).not.toHaveBeenCalled();
    });

    it('scopes every write by userId', async () => {
      db.address.findFirst.mockResolvedValue({ isDefault: false });
      await service.update(USER, A1, dto, CLIENT);
      await service.remove(USER, A1, CLIENT);

      expect(db.address.findFirst.mock.calls.every((call) => call[0].where.userId === USER)).toBe(true);
      expect(db.address.deleteMany).toHaveBeenCalledWith({ where: { id: A1, userId: USER } });
    });
  });

  it('does not let an edit remove the only default', async () => {
    db.address.findFirst.mockResolvedValue({ isDefault: true });
    await service.update(USER, A1, { ...dto, isDefault: false }, CLIENT);

    expect(db.address.updateMany.mock.calls.at(-1)?.[0].data.isDefault).toBe(true);
  });

  it('promotes the newest remaining address when the default is deleted', async () => {
    db.address.findFirst.mockResolvedValueOnce({ isDefault: true }).mockResolvedValueOnce({ id: A2 });
    await service.remove(USER, A1, CLIENT);

    expect(db.address.updateMany).toHaveBeenCalledWith({ where: { id: A2, userId: USER }, data: { isDefault: true } });
  });

  it('switches the default atomically', async () => {
    db.address.findFirst.mockResolvedValue({ id: A2 });
    await service.setDefault(USER, A2, CLIENT);

    expect(db.address.updateMany).toHaveBeenCalledWith({ where: { userId: USER, isDefault: true, id: { not: A2 } }, data: { isDefault: false } });
    expect(db.address.updateMany).toHaveBeenCalledWith({ where: { id: A2, userId: USER }, data: { isDefault: true } });
  });
});