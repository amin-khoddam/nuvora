import type { Prisma } from '../generated/prisma/client.js';
import type { AddressDto, ProfileDto } from './dto/account-response.dto.js';

export const PROFILE_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  nationality: true,
  birthDate: true,
  phone: true,
  email: true,
  emailVerifiedAt: true,
} satisfies Prisma.UserSelect;

export type ProfileRow = Prisma.UserGetPayload<{ select: typeof PROFILE_SELECT }>;

export const ADDRESS_SELECT = {
  id: true,
  label: true,
  firstName: true,
  lastName: true,
  phone: true,
  country: true,
  region: true,
  city: true,
  street: true,
  postalCode: true,
  plate: true,
  unit: true,
  isDefault: true,
} satisfies Prisma.AddressSelect;

export type AddressRow = Prisma.AddressGetPayload<{ select: typeof ADDRESS_SELECT }>;

export function toProfile(row: ProfileRow): ProfileDto {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    nationality: row.nationality,
    birthDate: row.birthDate === null ? null : row.birthDate.toISOString().slice(0, 10),
    phone: row.phone,
    email: row.email,
    emailVerified: row.emailVerifiedAt !== null,
  };
}

export const toAddress = (row: AddressRow): AddressDto => ({ ...row });