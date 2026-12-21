-- Run with psql -v ON_ERROR_STOP=1 on an isolated, newly migrated test database.
-- Explicit IDs keep the serial sequences unchanged.
BEGIN;

INSERT INTO "Organization" (id, name, "updatedAt") VALUES (-1, 'Test', now());
INSERT INTO "User" (id, "fullName", email, roles, "organizationId", "updatedAt")
SELECT -n, 'Same name', n || '@example.org', roles::"Role"[],
       CASE WHEN n = 1 THEN -1 END, now()
FROM (VALUES
    (1, '{CLIENT}'), (2, '{DISPATCHER}'), (3, '{ENGINEER}'),
    (4, '{MANAGER}'), (5, '{ADMIN}'), (6, '{SUPER_ADMIN}'),
    (7, '{DISPATCHER,ENGINEER}'), (8, '{DISPATCHER,MANAGER}'),
    (9, '{ENGINEER,MANAGER}'), (10, '{DISPATCHER,ENGINEER,MANAGER}')
) AS cases(n, roles);

DO $$
DECLARE
    invalid_roles text;
BEGIN
    FOREACH invalid_roles IN ARRAY ARRAY[
        '{}', '{ENGINEER,ENGINEER}', '{ADMIN,ENGINEER}', '{CLIENT,DISPATCHER}',
        '{SUPER_ADMIN,ADMIN}', '{MANAGER,ENGINEER}', '{NULL}', NULL
    ] LOOP
        BEGIN
            UPDATE "User" SET roles = invalid_roles::"Role"[] WHERE id = -2;
            RAISE EXCEPTION 'Accepted invalid roles %', invalid_roles;
        EXCEPTION WHEN check_violation OR not_null_violation THEN NULL;
        END;
    END LOOP;

    BEGIN
        UPDATE "User" SET "organizationId" = NULL WHERE id = -1;
        RAISE EXCEPTION 'Accepted client without organization';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE "User" SET "organizationId" = -1 WHERE id = -3;
        RAISE EXCEPTION 'Accepted engineer with organization';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE "User" SET email = '1@example.org' WHERE id = -2;
        RAISE EXCEPTION 'Accepted duplicate email';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        UPDATE "User" SET email = 'TEST@example.org' WHERE id = -2;
        RAISE EXCEPTION 'Accepted uppercase email';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE "User" SET status = 'ACTIVE' WHERE id = -2;
        RAISE EXCEPTION 'Accepted active user without password';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE "User" SET "sessionVersion" = -1 WHERE id = -2;
        RAISE EXCEPTION 'Accepted negative session version';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        DELETE FROM "Organization" WHERE id = -1;
        RAISE EXCEPTION 'Deleted referenced organization';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
END $$;

INSERT INTO "UserToken" (id, "userId", purpose, "tokenHash", "expiresAt")
VALUES (-1, -1, 'ACTIVATION', 'test-a', now() + interval '24 hours');

DO $$
BEGIN
    BEGIN
        INSERT INTO "UserToken" (id, "userId", purpose, "tokenHash", "expiresAt")
        VALUES (-2, -2, 'ACTIVATION', 'test-a', now() + interval '24 hours');
        RAISE EXCEPTION 'Accepted duplicate token hash';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO "UserToken" (id, "userId", purpose, "tokenHash", "expiresAt")
        VALUES (-2, -1, 'ACTIVATION', 'test-b', now() + interval '24 hours');
        RAISE EXCEPTION 'Accepted two outstanding invitations';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
END $$;

UPDATE "UserToken" SET "revokedAt" = now() WHERE id = -1;
INSERT INTO "UserToken" (id, "userId", purpose, "tokenHash", "expiresAt")
VALUES (-2, -1, 'ACTIVATION', 'test-b', now() + interval '24 hours');

ROLLBACK;
