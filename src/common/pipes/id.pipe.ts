import { BadRequestException, PipeTransform } from '@nestjs/common';
export function parseId(value: string): number | undefined {
  return /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : undefined;
}
export const idPipe: PipeTransform<string, number> = {
  transform(value) {
    const id = parseId(value);
    if (id === undefined) throw new BadRequestException('Некорректный ID');
    return id;
  },
};
