import { Role } from '@prisma/client';
import {
  AuthorizationService,
  Permission,
  permissions,
} from './authorization.service';

const service = new AuthorizationService();
const actor = (...roles: Role[]) => ({
  id: 15,
  roles,
  organizationId: roles.includes('CLIENT') ? 7 : null,
});
const shared = 'APPLICATION_READ NOTE_PUBLIC_READ EXPORT_APPLICATION';
const internal = 'HISTORY_INTERNAL_READ NOTE_INTERNAL_READ NOTE_INTERNAL_ADD';
const reporting = 'EXPORT_LIST REPORT_READ';
const expected: Record<Role, string> = {
  CLIENT: shared + ' APPLICATION_CREATE APPLICATION_EDIT NOTE_PUBLIC_ADD',
  DISPATCHER: [
    shared,
    internal,
    reporting,
    'APPLICATION_CREATE APPLICATION_EDIT APPLICATION_CLASSIFY APPLICATION_ASSIGN DISPATCH_DESK APPLICATION_DISPATCH_STATUS APPLICATION_CLOSE APPLICATION_REOPEN APPLICATION_ARCHIVE APPLICATION_UNARCHIVE APPLICATION_PRIORITY_EDIT APPLICATION_DUE_DATE_EDIT APPLICATION_ASSIGNEE_EDIT APPLICATION_WORK APPLICATION_RESULT NOTE_PUBLIC_ADD',
  ].join(' '),
  ENGINEER: [
    shared,
    internal,
    'ENGINEER_DESK APPLICATION_ACCEPT APPLICATION_WORK APPLICATION_RESULT NOTE_PUBLIC_ADD',
  ].join(' '),
  MANAGER: [shared, internal, reporting].join(' '),
  ADMIN:
    'ADMIN_PANEL USER_MANAGE USER_ASSIGN_ROLES ORGANIZATION_MANAGE USER_INVITE USER_RESET AUDIT_READ',
  SUPER_ADMIN: Object.keys(permissions).join(' '),
};
it.each(Object.values(Role))(
  'checks every registered operation for %s',
  (role) => {
    const allowed = (Object.keys(permissions) as Permission[]).filter(
      (action) => service.hasPermission(actor(role), action),
    );
    expect(allowed.sort()).toEqual(expected[role].split(' ').sort());
  },
);
it('binds client scope to the authenticated organization and author', () => {
  const client = actor('CLIENT');
  for (const id of [15, 16]) {
    expect(
      service.getAccessScope({ ...client, id }, 'APPLICATION_READ'),
    ).toEqual({ kind: 'ORGANIZATION', organizationId: 7 });
  }
  expect(
    service.getAccessScope(
      { ...client, organizationId: 8 },
      'APPLICATION_READ',
    ),
  ).toEqual({ kind: 'ORGANIZATION', organizationId: 8 });
  expect(service.getAccessScope(client, 'APPLICATION_EDIT')).toEqual({
    kind: 'OWN',
    organizationId: 7,
    authorId: 15,
  });
  expect(
    service.hasPermission(
      { ...client, organizationId: null },
      'APPLICATION_CREATE',
    ),
  ).toBe(false);
});
it('combines only roles granting the requested action', () => {
  for (const role of ['DISPATCHER', 'MANAGER'] as const) {
    const user = actor('ENGINEER', role);
    expect(service.getAccessScope(user, 'APPLICATION_READ')).toEqual({
      kind: 'ALL',
    });
    expect(service.getAccessScope(user, 'APPLICATION_WORK')).toEqual(
      role === 'DISPATCHER' ? { kind: 'ALL' } : { kind: 'ASSIGNED', engineerId: 15 },
    );
    expect(service.hasPermission(user, 'APPLICATION_CLOSE')).toBe(
      role === 'DISPATCHER',
    );
  }
  expect(service.hasPermission(actor(), 'APPLICATION_READ')).toBe(false);
  expect(
    service.hasPermission(actor('SUPER_ADMIN'), 'DELETE' as Permission),
  ).toBe(false);
  expect(service.getAccessScope(actor('ADMIN'), 'USER_MANAGE')).toEqual({
    kind: 'ORDINARY',
  });
});
