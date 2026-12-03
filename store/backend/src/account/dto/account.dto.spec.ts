import { describe, expect, it } from 'vitest';
import { addressBodySchema, updateIdentitySchema, updatePhoneSchema } from './account.dto.js';

const address = {
  label: 'Home',
  firstName: 'Amin',
  lastName: 'Khoddam',
  phone: '09121234567',
  country: 'ir',
  region: 'Tehran',
  city: 'Tehran',
  street: 'Valiasr St., No. 12',
};

describe('updateIdentitySchema', () => {
  it('accepts a partial update and null to clear', () => {
    expect(
      updateIdentitySchema.parse({
        firstName: ' Amin ',
        gender: 'MALE',
        birthDate: '1990-04-21',
      }),
    ).toEqual({
      firstName: 'Amin',
      gender: 'MALE',
      birthDate: '1990-04-21',
    });

    expect(updateIdentitySchema.parse({ lastName: null })).toEqual({ lastName: null });
  });

  it('null gender clears the value', () => {
    expect(updateIdentitySchema.parse({ gender: null })).toEqual({ gender: null });
  });

  it.each([
    [{ firstName: 'Amin123' }],
    [{ firstName: '' }],
    [{ firstName: 'x'.repeat(101) }],
    [{ gender: 'OTHER' }],
    [{ gender: 'male' }],
    [{ nationality: 'IR' }],
    [{ birthDate: '1990-02-30' }],
    [{ birthDate: '2999-01-01' }],
    [{ birthDate: '1800-01-01' }],
    [{ birthDate: '21/04/1990' }],
    [{ role: 'ADMIN' }],
    [{ email: 'a@b.co' }],
  ])('rejects %j', (value) => {
    expect(updateIdentitySchema.safeParse(value).success).toBe(false);
  });

  it('supports names in other scripts', () => {
    expect(updateIdentitySchema.parse({ firstName: 'امین', lastName: "O'Brien-Smith" })).toMatchObject({
      firstName: 'امین',
    });
  });
});

describe('updatePhoneSchema', () => {
  it('stores E.164 or null', () => {
    expect(updatePhoneSchema.parse({ phone: '+98 912 123 4567' })).toEqual({ phone: '+989121234567' });
    expect(updatePhoneSchema.parse({ phone: null })).toEqual({ phone: null });
  });

  it('rejects a number it cannot read', () => {
    expect(updatePhoneSchema.safeParse({ phone: '09121234567' }).success).toBe(false);
    expect(updatePhoneSchema.safeParse({}).success).toBe(false);
  });
});

describe('addressBodySchema', () => {
  it('normalises the country and the phone (read against the country)', () => {
    expect(addressBodySchema.parse(address)).toMatchObject({
      country: 'IR',
      phone: '+989121234567',
      isDefault: false,
      postalCode: null,
    });
  });

  it('keeps optional fields and trims', () => {
    expect(
      addressBodySchema.parse({
        ...address,
        postalCode: ' 1234567890 ',
        plate: '12',
        unit: '4',
        isDefault: true,
      }),
    ).toMatchObject({
      postalCode: '1234567890',
      plate: '12',
      unit: '4',
      isDefault: true,
    });
  });

  it.each([
    [{ label: '' }],
    [{ firstName: 'A1' }],
    [{ country: 'ZZ' }],
    [{ phone: '123' }],
    [{ street: 'x' }],
    [{ city: '' }],
    [{ region: 'a\u0000b' }],
    [{ isDefault: 'yes' }],
    [{ userId: 'cvictimaaaaaaaaaaaaaaaaa' }],
    [{ id: 'custom' }],
  ])('rejects %j', (overrides) => {
    expect(addressBodySchema.safeParse({ ...address, ...overrides }).success).toBe(false);
  });
});