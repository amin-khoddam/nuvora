
import { ApiProperty } from '@nestjs/swagger';

export class ProfileDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  firstName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  lastName!: string | null;

  @ApiProperty({
    enum: ['MALE', 'FEMALE', 'PREFER_NOT_TO_SAY'],
    nullable: true,
    description: 'Optional; no default.',
  })
  gender!: 'MALE' | 'FEMALE' | 'PREFER_NOT_TO_SAY' | null;

  @ApiProperty({ type: String, nullable: true, example: '1990-04-21' })
  birthDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '+989121234567' })
  phone!: string | null;

  @ApiProperty()
  email!: string;

  @ApiProperty({
    description:
      'Always true for a signed-in user; shown as a verified badge in the UI.',
  })
  emailVerified!: boolean;
}

export class ProfileResponseDto {
  @ApiProperty({ type: () => ProfileDto })
  data!: ProfileDto;
}

export class AddressDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiProperty()
  phone!: string;

  @ApiProperty({ example: 'IR' })
  country!: string;

  @ApiProperty()
  region!: string;

  @ApiProperty()
  city!: string;

  @ApiProperty()
  street!: string;

  @ApiProperty({ type: String, nullable: true })
  postalCode!: string | null;

  @ApiProperty({ type: String, nullable: true })
  plate!: string | null;

  @ApiProperty({ type: String, nullable: true })
  unit!: string | null;

  @ApiProperty()
  isDefault!: boolean;
}

export class AddressResponseDto {
  @ApiProperty({ type: () => AddressDto })
  data!: AddressDto;
}

export class AddressListResponseDto {
  @ApiProperty({ type: () => [AddressDto] })
  data!: AddressDto[];
}

export class CountryDto {
  @ApiProperty({ example: 'IR' })
  code!: string;

  @ApiProperty({ example: 'Iran' })
  name!: string;
}

export class CountryListResponseDto {
  @ApiProperty({ type: () => [CountryDto] })
  data!: CountryDto[];
}