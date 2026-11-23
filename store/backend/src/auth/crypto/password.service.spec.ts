import { argon2id, hash } from 'argon2';
import { describe, expect, it } from 'vitest';
import { PasswordService } from './password.service.js';

const service = new PasswordService();

describe('PasswordService', () => {
  it('hashes with Argon2id and a random salt', async () => {
    const [first, second] = await Promise.all([service.hash('correct horse battery'), service.hash('correct horse battery')]);

    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toContain('correct horse battery');
    expect(first).not.toBe(second);
  });

  it('verifies the right password and rejects the wrong one', async () => {
    const passwordHash = await service.hash('correct horse battery');

    expect(await service.verify(passwordHash, 'correct horse battery')).toBe(true);
    expect(await service.verify(passwordHash, 'correct horse batterY')).toBe(false);
    expect(await service.verify(passwordHash, '')).toBe(false);
  });

  it('supports unicode passwords', async () => {
    const passwordHash = await service.hash('گذرواژه‌ی-خیلی-امن-۱۲۳');
    expect(await service.verify(passwordHash, 'گذرواژه‌ی-خیلی-امن-۱۲۳')).toBe(true);
  });

  it('treats a malformed stored hash as a failed verification instead of throwing', async () => {
    expect(await service.verify('not-a-hash', 'anything')).toBe(false);
    expect(await service.verify('', 'anything')).toBe(false);
  });

  it('verifyDummy always fails', async () => {
    expect(await service.verifyDummy('anything')).toBe(false);
  });

  it('flags hashes with weaker parameters for rehashing', async () => {
    const weak = await hash('password-123456', { type: argon2id, memoryCost: 1024, timeCost: 1, parallelism: 1 });
    const current = await service.hash('password-123456');

    expect(service.needsRehash(weak)).toBe(true);
    expect(service.needsRehash(current)).toBe(false);
  });
});