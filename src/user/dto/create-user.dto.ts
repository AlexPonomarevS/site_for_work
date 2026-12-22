import { BadRequestException, PipeTransform } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
  validateSync,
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
export class OrganizationDto {
  @IsString() @Length(1, 200) name: string;
}
export class PageDto {
  @IsInt() @Min(0) @Max(2147483647) skip = 0;
  @IsInt() @Min(1) @Max(100) take = 25;
}
export class EmptyDto {}

export function input<T extends object>(
  Type: new () => T,
): PipeTransform<unknown, T> {
  return {
    transform(raw: unknown) {
      if (raw === undefined && (Type === EmptyDto || Type === PageDto))
        raw = {};
      if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new BadRequestException();
      const dto = new Type();
      for (const [key, value] of Object.entries(raw)) {
        if (!Object.hasOwn(dto, key))
          throw new BadRequestException('Недопустимое поле');
        let normalized: unknown = value;
        if (typeof value === 'string') {
          if (['email', 'name', 'fullName'].includes(key))
            normalized =
              key === 'email' ? value.trim().toLowerCase() : value.trim();
          if (Type === PageDto && /^\d+$/.test(value))
            normalized = Number(value);
        }
        Reflect.set(dto, key, normalized);
      }
      if (Type === UpdateUserDto && !Object.keys(raw).length)
        throw new BadRequestException('Нет изменений');
      const errors = validateSync(dto, { forbidUnknownValues: false });
      if (errors.length)
        throw new BadRequestException(errors.map((e) => e.property));
      return dto;
    },
  };
}
export const idPipe: PipeTransform<string, number> = {
  transform(value) {
    if (!/^[1-9]\d*$/.test(value) || Number(value) > 2147483647)
      throw new BadRequestException('Некорректный ID');
    return Number(value);
  },
};
