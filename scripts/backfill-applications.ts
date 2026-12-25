import { PrismaClient } from '@prisma/client';

type Row = Record<string, unknown>;
const apply = process.argv.includes('--apply');
const confirmed = process.argv.includes('--confirm-site-for-work-test');
const url = process.env.TEST_DATABASE_URL;

function print(label: string, value: unknown) {
  console.log(`${label}: ${JSON.stringify(value, null, 2)}`);
}

async function main() {
  if (!url) throw new Error('TEST_DATABASE_URL is required');
  const parsed = new URL(url);
  if (parsed.pathname !== '/site_for_work_test')
    throw new Error('Refusing to run outside database site_for_work_test');
  if (apply && !confirmed)
    throw new Error('Apply mode requires --confirm-site-for-work-test');

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const query = <T extends Row>(sql: string) => prisma.$queryRawUnsafe<T[]>(sql);
  try {
    const columns = await query<{ table_name: string; column_name: string }>(`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name in ('Application', 'Note', 'User', 'Organization')
      order by table_name, ordinal_position
    `);
    const columnSet = new Set(columns.map((x) => `${x.table_name}.${x.column_name}`));
    const requiredLegacy = ['Application.username', 'Application.name', 'Application.assignedTo', 'Application.section', 'Note.createdBy'];
    const requiredExpanded = ['Application.organizationId', 'Application.authorId', 'Application.title', 'Application.requesterName', 'Application.requesterPhone', 'Note.authorId'];
    print('mode', apply ? 'apply' : 'dry-run');
    print('legacyColumnsPresent', requiredLegacy.filter((x) => columnSet.has(x)));
    print('expandedColumnsPresent', requiredExpanded.filter((x) => columnSet.has(x)));

    const users = await query<Row>(`select id, email, "organizationId", roles, status from "User" order by id`);
    const organizations = await query<Row>(`select id, name, "isActive" from "Organization" order by id`);
    const applications = columnSet.has('Application.username')
      ? await query<Row>(`select id, username, name, "assignedTo", section, status from "Application" order by id`)
      : [];
    const notes = columnSet.has('Note.createdBy')
      ? await query<Row>(`select id, "applicationId", "createdBy", content from "Note" order by id`)
      : [];

    const byEmail = new Map(users.map((u) => [String(u.email).trim().toLowerCase(), u]));
    const byName = new Map(users.map((u) => [String(u.fullName ?? '').trim().toLowerCase(), u]));
    const organizationIds = new Set(organizations.map((o) => Number(o.id)));
    const unmatchedApplications: Row[] = [];
    const unmatchedAssignees: Row[] = [];
    const unmatchedNotes: Row[] = [];
    const proposed = applications.map((app) => {
      const username = String(app.username ?? '').trim().toLowerCase();
      const author = byEmail.get(username) ?? byName.get(username);
      const assigneeName = String(app.assignedTo ?? '').trim().toLowerCase();
      const assignee = byEmail.get(assigneeName) ?? byName.get(assigneeName);
      const organizationId = author?.organizationId ?? null;
      if (!author || !organizationId || !organizationIds.has(Number(organizationId))) unmatchedApplications.push({ id: app.id, username: app.username, reason: !author ? 'author-not-found' : 'organization-not-found' });
      if (app.assignedTo && (!assignee || !Array.isArray(assignee.roles) || !assignee.roles.includes('ENGINEER'))) unmatchedAssignees.push({ id: app.id, assignedTo: app.assignedTo, reason: 'engineer-not-found-or-role-mismatch' });
      return { id: app.id, authorId: author?.id ?? null, organizationId, assigneeId: assignee?.id ?? null, title: app.name };
    });
    for (const note of notes) {
      const key = String(note.createdBy ?? '').trim().toLowerCase();
      if (!byEmail.has(key) && !byName.has(key)) unmatchedNotes.push({ id: note.id, applicationId: note.applicationId, createdBy: note.createdBy, reason: 'author-not-found' });
    }
    print('counts', { users: users.length, organizations: organizations.length, applications: applications.length, notes: notes.length });
    print('unmatchedApplications', unmatchedApplications);
    print('unmatchedAssignees', unmatchedAssignees);
    print('unmatchedNotes', unmatchedNotes);
    print('proposedApplicationUpdates', proposed);

    if (!apply) return;
    if (unmatchedApplications.length || unmatchedAssignees.length || unmatchedNotes.length)
      throw new Error('Refusing apply because unmatched records remain');
    if (!requiredLegacy.every((x) => columnSet.has(x)) || !requiredExpanded.every((x) => columnSet.has(x)))
      throw new Error('Apply requires an expand migration retaining legacy columns and adding new nullable columns');

    await prisma.$transaction(async (tx) => {
      for (const row of proposed) {
        await tx.$executeRawUnsafe(`update "Application" set "authorId" = $1, "organizationId" = $2, "assigneeId" = $3, "title" = $4 where id = $5`, row.authorId, row.organizationId, row.assigneeId, row.title, row.id);
      }
      for (const note of notes) {
        const key = String(note.createdBy ?? '').trim().toLowerCase();
        const author = byEmail.get(key) ?? byName.get(key);
        await tx.$executeRawUnsafe(`update "Note" set "authorId" = $1 where id = $2`, author!.id, note.id);
      }
    });
    console.log('Backfill applied successfully. Run constraint validation before the destructive migration.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
