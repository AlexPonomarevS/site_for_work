DO $$
BEGIN
  IF (SELECT count(*) FROM "Application") > 0
     OR (SELECT count(*) FROM "Note") > 0 THEN
    RAISE EXCEPTION 'Applications migration requires empty Application and Note tables. Run the backfill first.';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('OPEN', 'WORK', 'PGR', 'POESO_WARRANTY', 'POESO_PGR', 'POESO_CONSULTATION', 'POESO_REPLACEMENT_FROM_OF', 'POESO_KSA_REPAIR_WITH_PARTS', 'POESO_KSA_REPAIR_WITHOUT_PARTS', 'DEVELOPER_REQUEST', 'CLOSED');

-- CreateEnum
CREATE TYPE "ResolutionType" AS ENUM ('PGR', 'POESO_WARRANTY', 'POESO_PGR', 'POESO_CONSULTATION', 'POESO_REPLACEMENT_FROM_OF', 'POESO_KSA_REPAIR_WITH_PARTS', 'POESO_KSA_REPAIR_WITHOUT_PARTS', 'DEVELOPER_REQUEST');

-- CreateEnum
CREATE TYPE "ApplicationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "NoteVisibility" AS ENUM ('PUBLIC', 'INTERNAL');

-- CreateEnum
CREATE TYPE "ApplicationEventType" AS ENUM ('CREATED', 'DIAGNOSTICS_STARTED', 'DIAGNOSTICS_FINISHED', 'STATUS_CHANGED', 'RESOLUTION_CHANGED', 'ASSIGNED', 'REASSIGNED', 'UNASSIGNED', 'PRIORITY_CHANGED', 'DUE_DATE_CHANGED', 'CLOSED', 'REOPENED', 'ARCHIVED', 'UNARCHIVED', 'PUBLIC_NOTE_ADDED', 'INTERNAL_NOTE_ADDED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('STATUS_CHANGED', 'CLOSED', 'REOPENED', 'PUBLIC_NOTE_ADDED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Application" DROP COLUMN "assignedTo",
DROP COLUMN "name",
DROP COLUMN "section",
DROP COLUMN "username",
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "assigneeId" INTEGER,
ADD COLUMN     "authorId" INTEGER NOT NULL,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "equipmentName" TEXT,
ADD COLUMN     "firstAssignedAt" TIMESTAMP(3),
ADD COLUMN     "inventoryNumber" TEXT,
ADD COLUMN     "lastArchivedAt" TIMESTAMP(3),
ADD COLUMN     "lastArchivedById" INTEGER,
ADD COLUMN     "organizationId" INTEGER NOT NULL,
ADD COLUMN     "priority" "ApplicationPriority" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "requesterEmail" TEXT,
ADD COLUMN     "requesterName" TEXT NOT NULL,
ADD COLUMN     "requesterPhone" TEXT NOT NULL,
ADD COLUMN     "resolutionType" "ResolutionType",
ADD COLUMN     "room" TEXT NOT NULL,
ADD COLUMN     "serialNumber" TEXT,
ADD COLUMN     "title" TEXT NOT NULL,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
DROP COLUMN "status",
ADD COLUMN     "status" "ApplicationStatus" NOT NULL DEFAULT 'OPEN';

-- AlterTable
ALTER TABLE "Note" DROP COLUMN "createdBy",
ADD COLUMN     "authorId" INTEGER NOT NULL,
ADD COLUMN     "visibility" "NoteVisibility" NOT NULL;

-- DropEnum
DROP TYPE "StatusApplication";

-- CreateTable
CREATE TABLE "ApplicationEvent" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "actorId" INTEGER NOT NULL,
    "type" "ApplicationEventType" NOT NULL,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus",
    "fromResolutionType" "ResolutionType",
    "toResolutionType" "ResolutionType",
    "previousAssigneeId" INTEGER,
    "newAssigneeId" INTEGER,
    "previousPriority" "ApplicationPriority",
    "newPriority" "ApplicationPriority",
    "previousDueDate" TIMESTAMP(3),
    "newDueDate" TIMESTAMP(3),
    "reason" TEXT,
    "visibility" "NoteVisibility" NOT NULL DEFAULT 'INTERNAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "recipientId" INTEGER NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDeliveryError" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "notificationId" INTEGER,
    "recipientId" INTEGER,
    "email" TEXT NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailDeliveryError_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ApplicationEvent_applicationId_createdAt_id_idx" ON "ApplicationEvent"("applicationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "Notification"("recipientId", "createdAt");

-- CreateIndex
CREATE INDEX "EmailDeliveryError_applicationId_createdAt_idx" ON "EmailDeliveryError"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "Application_organizationId_createdAt_id_idx" ON "Application"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Application_assigneeId_status_createdAt_idx" ON "Application"("assigneeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Application_status_createdAt_id_idx" ON "Application"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Application_dueDate_idx" ON "Application"("dueDate");

-- CreateIndex
CREATE INDEX "Application_archivedAt_createdAt_idx" ON "Application"("archivedAt", "createdAt");

-- CreateIndex
CREATE INDEX "Note_applicationId_createdAt_id_idx" ON "Note"("applicationId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_lastArchivedById_fkey" FOREIGN KEY ("lastArchivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDeliveryError" ADD CONSTRAINT "EmailDeliveryError_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDeliveryError" ADD CONSTRAINT "EmailDeliveryError_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDeliveryError" ADD CONSTRAINT "EmailDeliveryError_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

