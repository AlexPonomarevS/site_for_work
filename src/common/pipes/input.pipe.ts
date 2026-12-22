import { BadRequestException, PipeTransform } from '@nestjs/common';
import { validateSync } from 'class-validator';
import { EmptyDto } from '../dto/empty.dto';
import { PageDto } from '../dto/page.dto';
export function input<T extends object>(
  Type: new () => T,
  requireChanges = false,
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
      if (requireChanges && !Object.keys(raw).length)
        throw new BadRequestException('Нет изменений');
      const errors = validateSync(dto, { forbidUnknownValues: false });
      if (errors.length)
        throw new BadRequestException(errors.map((e) => e.property));
      return dto;
    },
  };
}
