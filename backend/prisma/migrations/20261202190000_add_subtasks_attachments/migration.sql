-- Add first-level task hierarchy and attachment metadata.
ALTER TABLE "Task" ADD COLUMN "parentTaskId" TEXT;
CREATE INDEX "Task_parentTaskId_idx" ON "Task"("parentTaskId");
CREATE UNIQUE INDEX "Project_id_organizationId_key" ON "Project"("id", "organizationId");
CREATE UNIQUE INDEX "Task_id_organizationId_key" ON "Task"("id", "organizationId");
CREATE UNIQUE INDEX "Task_id_organizationId_projectId_key"
  ON "Task"("id", "organizationId", "projectId");
CREATE UNIQUE INDEX "Milestone_id_projectId_organizationId_key"
  ON "Milestone"("id", "projectId", "organizationId");
ALTER TABLE "Task" DROP CONSTRAINT "Task_projectId_fkey";
ALTER TABLE "Milestone" DROP CONSTRAINT "Milestone_projectId_fkey";
ALTER TABLE "Comment" DROP CONSTRAINT "Comment_taskId_fkey";
ALTER TABLE "Task"
  ADD CONSTRAINT "Task_projectId_organizationId_fkey"
  FOREIGN KEY ("projectId", "organizationId")
  REFERENCES "Project"("id", "organizationId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Task"
  ADD CONSTRAINT "Task_parentTaskId_fkey"
  FOREIGN KEY ("parentTaskId", "organizationId", "projectId")
  REFERENCES "Task"("id", "organizationId", "projectId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Milestone"
  ADD CONSTRAINT "Milestone_projectId_organizationId_fkey"
  FOREIGN KEY ("projectId", "organizationId")
  REFERENCES "Project"("id", "organizationId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Comment"
  ADD CONSTRAINT "Comment_taskId_organizationId_fkey"
  FOREIGN KEY ("taskId", "organizationId")
  REFERENCES "Task"("id", "organizationId")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Attachment" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Attachment_sizeBytes_nonnegative" CHECK ("sizeBytes" >= 0)
);

CREATE UNIQUE INDEX "Attachment_storageKey_key" ON "Attachment"("storageKey");
CREATE INDEX "Attachment_organizationId_taskId_createdAt_idx"
  ON "Attachment"("organizationId", "taskId", "createdAt");
CREATE INDEX "Attachment_uploadedById_idx" ON "Attachment"("uploadedById");

ALTER TABLE "Attachment"
  ADD CONSTRAINT "Attachment_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Attachment"
  ADD CONSTRAINT "Attachment_taskId_organizationId_fkey"
  FOREIGN KEY ("taskId", "organizationId")
  REFERENCES "Task"("id", "organizationId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Attachment"
  ADD CONSTRAINT "Attachment_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
