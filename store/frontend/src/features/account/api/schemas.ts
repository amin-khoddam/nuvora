import { z } from "zod";

export const GENDERS = ["MALE", "FEMALE", "PREFER_NOT_TO_SAY"] as const;
export type Gender = (typeof GENDERS)[number];

export const profileSchema = z.object({
  id: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  gender: z.enum(GENDERS).nullable(),
  birthDate: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string(),
  emailVerified: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;
export const profileResponseSchema = z.object({ data: profileSchema });

export const addressSchema = z.object({
  id: z.string(),
  label: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string(),
  country: z.string(),
  region: z.string(),
  city: z.string(),
  street: z.string(),
  postalCode: z.string().nullable(),
  plate: z.string().nullable(),
  unit: z.string().nullable(),
  isDefault: z.boolean(),
});
export type Address = z.infer<typeof addressSchema>;
export const addressResponseSchema = z.object({ data: addressSchema });
export const addressListSchema = z.object({ data: z.array(addressSchema) });

export const countryListSchema = z.object({ data: z.array(z.object({ code: z.string(), name: z.string() })) });
export type Country = z.infer<typeof countryListSchema>["data"][number];