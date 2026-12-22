import { BadRequestException } from '@nestjs/common';
import { input } from './input.pipe';
import { parseId } from './id.pipe';
import { PageDto } from '../dto/page.dto';
import { UpdateUserDto } from '../../user/dto/create-user.dto';
describe('shared input', () => {
  it.each(['', '0', '01', '1e2', '1.5', '2147483648', '-1'])(
    'rejects id %s',
    (value) => expect(parseId(value)).toBeUndefined(),
  );
  it('accepts positive int32 IDs', () =>
    expect(parseId('2147483647')).toBe(2147483647));
  const update = input(UpdateUserDto, true);
  it.each(
    [null, [], {}, { unknown: true }, { email: 1 }].map((value) => ({ value })),
  )('rejects invalid changes $value', ({ value }) =>
    expect(() => update.transform(value, { type: 'body' })).toThrow(
      BadRequestException,
    ),
  );
  it('normalizes email', () =>
    expect(
      update.transform({ email: ' A@Example.com ' }, { type: 'body' }),
    ).toMatchObject({ email: 'a@example.com' }));
  it('parses pagination', () =>
    expect(
      input(PageDto).transform({ take: '10' }, { type: 'query' }),
    ).toMatchObject({ skip: 0, take: 10 }));
});
