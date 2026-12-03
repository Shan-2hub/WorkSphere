-- RenameForeignKey
ALTER TABLE "Task" RENAME CONSTRAINT "Task_parentTaskId_fkey" TO "Task_parentTaskId_organizationId_projectId_fkey";
