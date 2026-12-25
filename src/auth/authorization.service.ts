import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthenticatedUser } from './session';

type Actor = Pick<AuthenticatedUser, 'id' | 'organizationId' | 'roles'>;
type Scope = 'ALL' | 'ORGANIZATION' | 'ASSIGNED' | 'OWN' | 'ORDINARY';
type Rules = Partial<Record<Role, Scope>>;
const read = {
  CLIENT: 'ORGANIZATION',
  DISPATCHER: 'ALL',
  ENGINEER: 'ASSIGNED',
  MANAGER: 'ALL',
} as const;
const create = { CLIENT: 'ORGANIZATION', DISPATCHER: 'ALL' } as const;
const dispatch = { DISPATCHER: 'ALL' } as const;
const work = { ENGINEER: 'ASSIGNED' } as const;
const diagnostics = { ...dispatch, ...work } as const;
const report = { DISPATCHER: 'ALL', MANAGER: 'ALL' } as const;
const internal = { ...report, ...work };
const manage = { ADMIN: 'ORDINARY' } as const;

// Only registered operations exist. SUPER_ADMIN still obeys business invariants.
export const permissions = {
  APPLICATION_READ: read,
  APPLICATION_CREATE: create,
  APPLICATION_EDIT: { ...dispatch, CLIENT: 'OWN' },
  APPLICATION_CLASSIFY: dispatch,
  APPLICATION_ASSIGN: dispatch,
  DISPATCH_DESK: dispatch,
  ENGINEER_DESK: work,
  APPLICATION_ACCEPT: work,
  APPLICATION_WORK: diagnostics,
  APPLICATION_RESULT: diagnostics,
  APPLICATION_DISPATCH_STATUS: dispatch,
  APPLICATION_CLOSE: dispatch,
  APPLICATION_REOPEN: dispatch,
  APPLICATION_ARCHIVE: dispatch,
  APPLICATION_UNARCHIVE: dispatch,
  APPLICATION_PRIORITY_EDIT: dispatch,
  APPLICATION_DUE_DATE_EDIT: dispatch,
  APPLICATION_ASSIGNEE_EDIT: dispatch,
  HISTORY_INTERNAL_READ: internal,
  NOTE_PUBLIC_READ: read,
  NOTE_PUBLIC_ADD: { ...create, ...work },
  NOTE_INTERNAL_READ: internal,
  NOTE_INTERNAL_ADD: internal,
  EXPORT_APPLICATION: read,
  EXPORT_LIST: report,
  REPORT_READ: report,
  ADMIN_PANEL: { ADMIN: 'ALL' },
  USER_MANAGE: manage,
  USER_ASSIGN_ROLES: manage,
  ORGANIZATION_MANAGE: { ADMIN: 'ALL' },
  USER_INVITE: manage,
  USER_RESET: manage,
  PRIVILEGED_USER_MANAGE: {},
  AUDIT_READ: manage,
} satisfies Record<string, Rules>;
export type Permission = keyof typeof permissions;
export type AccessScope =
  | { kind: 'NONE' | 'ALL' | 'ORDINARY' }
  | { kind: 'ORGANIZATION'; organizationId: number }
  | { kind: 'OWN'; organizationId: number; authorId: number }
  | { kind: 'ASSIGNED'; engineerId: number };

@Injectable()
export class AuthorizationService {
  getAccessScope(user: Actor, action: Permission): AccessScope {
    if (!Object.prototype.hasOwnProperty.call(permissions, action))
      return { kind: 'NONE' };
    if (user.roles.includes('SUPER_ADMIN')) return { kind: 'ALL' };
    const rules: Rules = permissions[action];
    const scopes = user.roles.map((role) => rules[role]);
    if (scopes.includes('ALL')) return { kind: 'ALL' };
    if (scopes.includes('ORDINARY')) return { kind: 'ORDINARY' };
    if (scopes.includes('ASSIGNED'))
      return { kind: 'ASSIGNED', engineerId: user.id };
    const organizationId = user.organizationId;
    if (organizationId != null) {
      if (scopes.includes('OWN'))
        return { kind: 'OWN', organizationId, authorId: user.id };
      if (scopes.includes('ORGANIZATION'))
        return { kind: 'ORGANIZATION', organizationId };
    }
    return { kind: 'NONE' };
  }
  hasPermission(user: Actor, action: Permission) {
    return this.getAccessScope(user, action).kind !== 'NONE';
  }
}
