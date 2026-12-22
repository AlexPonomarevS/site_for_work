import { Prisma, Role } from '@prisma/client';
import { normalizeAccess, UserPolicyService } from './user-policy.service';
import { input } from '../common/pipes/input.pipe';
import { CreateUserDto } from './dto/create-user.dto';

describe('Administration policy', () => {
  for (const names of [
    'CLIENT',
    'ADMIN',
    'SUPER_ADMIN',
    'ENGINEER',
    'DISPATCHER',
    'MANAGER',
    'DISPATCHER ENGINEER',
    'ENGINEER MANAGER',
    'DISPATCHER MANAGER',
    'DISPATCHER ENGINEER MANAGER',
  ]) {
    it(names, () => {
      const roles = names.split(' ') as Role[];
      expect(
        normalizeAccess({
          roles: [...roles].reverse(),
          organizationId: names === 'CLIENT' ? 1 : null,
        }).roles,
      ).toEqual(roles);
    });
  }
  it('rejects invalid membership and duplicate roles', () => {
    for (const roles of [
      [],
      ['CLIENT'],
      ['ADMIN', 'MANAGER'],
      ['ENGINEER', 'ENGINEER'],
      ['CLIENT', 'ENGINEER'],
    ] as Role[][])
      expect(() => normalizeAccess({ roles })).toThrow();
    expect(() =>
      normalizeAccess({ roles: ['ADMIN'], organizationId: 1 }),
    ).toThrow();
  });
  it('normalizes email and rejects injected fields', () => {
    const parse = (extra: object) =>
      input(CreateUserDto).transform(
        {
          email: ' User@Example.test ',
          fullName: ' Test ',
          roles: ['MANAGER'],
          ...extra,
        },
        { type: 'body' },
      );
    expect(parse({})).toMatchObject({
      email: 'user@example.test',
      fullName: 'Test',
    });
    for (const key of [
      'status',
      'password',
      'passwordHash',
      'sessionVersion',
      'constructor',
    ])
      expect(() => parse({ [key]: 1 })).toThrow();
  });
});
it.each(['ADMIN', 'SUPER_ADMIN'] as const)(
  'protects the last active %s independently of self protection',
  async (role) => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const tx = { user: { findFirst } } as unknown as Prisma.TransactionClient;
    await expect(
      new UserPolicyService().protect(
        tx,
        1,
        { id: 2, roles: [role], status: 'ACTIVE' },
        ['ENGINEER'],
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { not: 2 }, status: 'ACTIVE', roles: { has: role } },
      }),
    );
  },
);
