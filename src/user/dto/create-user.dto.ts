import { Role } from '@prisma/client';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class AccessDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(Role, { each: true })
  roles: Role[];
  @ValidateIf((_, v) => v != null)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  organizationId?: number | null;
}
export class CreateUserDto extends AccessDto {
  @IsString() @Length(1, 200) fullName: string;
  @IsEmail() email: string;
}
export class UpdateUserDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Length(1, 200)
  fullName?: string;
  @ValidateIf((_, v) => v !== undefined) @IsEmail() email?: string;
}

export class EmailNotificationsDto {
  @IsBoolean()
  enabled: boolean;
}
