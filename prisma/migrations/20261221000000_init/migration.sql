-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING', 'ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "UserTokenPurpose" AS ENUM ('ACTIVATION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENT', 'DISPATCHER', 'ENGINEER', 'MANAGER', 'ADMIN', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "StatusApplication" AS ENUM ('WORK', 'CLOSED', 'OPEN', 'FORMALIZED_PGR_WAIT', 'FORMALIZED_POESO_GARANTIA', 'FORMALIZED_POESO_PGR', 'FORMALIZED_POESO_REPLACEMENT', 'FORMALIZED_POESO_CONSULTATION', 'FORMALIZED_POESO_VR_GARANTIA', 'FORMALIZED_POESO_VR_PGR', 'FORMALIZED_POESO_REPAIR_KSA_WITHOUT_ZIP', 'FORMALIZED_POESO_REPAIR_KSA_WITH_ZIP', 'FORMALIZED_DEV_REQUEST');

-- CreateEnum
CREATE TYPE "Section" AS ENUM ('DEFAULT', 'PGR', 'ARCHIVE', 'GARANTIA', 'GARANTIA_IBP');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING',
    "roles" "Role"[],
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "organizationId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserToken" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "purpose" "UserTokenPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" SERIAL NOT NULL,
    "question" TEXT NOT NULL,
    "options" TEXT[],
    "correctAnswer" INTEGER NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" "StatusApplication" NOT NULL DEFAULT 'OPEN',
    "assignedTo" TEXT,
    "section" "Section" NOT NULL DEFAULT 'DEFAULT',

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" SERIAL NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "applicationId" INTEGER NOT NULL,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE INDEX "User_status_idx" ON "User"("status");

-- CreateIndex
CREATE UNIQUE INDEX "UserToken_tokenHash_key" ON "UserToken"("tokenHash");

-- CreateIndex
CREATE INDEX "UserToken_userId_purpose_idx" ON "UserToken"("userId", "purpose");

-- CreateIndex
CREATE INDEX "UserToken_expiresAt_idx" ON "UserToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserToken" ADD CONSTRAINT "UserToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma does not express these constraints in schema.prisma.
ALTER TABLE "User"
    ALTER COLUMN "roles" SET NOT NULL,
    ADD CONSTRAINT "User_roles_check" CHECK ("roles" IN (
        '{CLIENT}'::"Role"[], '{DISPATCHER}', '{ENGINEER}', '{MANAGER}',
        '{ADMIN}', '{SUPER_ADMIN}', '{DISPATCHER,ENGINEER}',
        '{DISPATCHER,MANAGER}', '{ENGINEER,MANAGER}',
        '{DISPATCHER,ENGINEER,MANAGER}'
    )),
    ADD CONSTRAINT "User_membership_check" CHECK (
        ("roles" = '{CLIENT}'::"Role"[]) = ("organizationId" IS NOT NULL)
    ),
    ADD CONSTRAINT "User_email_check" CHECK (
        "email" <> '' AND "email" = lower("email") AND "email" !~ '[[:space:]]'
    ),
    ADD CONSTRAINT "User_version_check" CHECK ("sessionVersion" >= 0),
    ADD CONSTRAINT "User_password_check" CHECK (
        ("status" <> 'PENDING' OR "passwordHash" IS NULL)
        AND ("status" <> 'ACTIVE' OR "passwordHash" IS NOT NULL)
        AND ("passwordHash" IS NULL OR length("passwordHash") > 0)
    );

ALTER TABLE "UserToken" ADD CONSTRAINT "UserToken_dates_check" CHECK (
    "expiresAt" > "createdAt"
    AND ("usedAt" IS NULL OR (
        "usedAt" >= "createdAt" AND "usedAt" < "expiresAt" AND "revokedAt" IS NULL
    ))
    AND ("revokedAt" IS NULL OR "revokedAt" >= "createdAt")
);

-- Revoke the previous token before issuing another, even after expiry.
CREATE UNIQUE INDEX "UserToken_outstanding_key" ON "UserToken" ("userId", "purpose")
    WHERE "usedAt" IS NULL AND "revokedAt" IS NULL;
