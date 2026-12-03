import { randomUUID } from "node:crypto";
import { prisma } from "../../prisma/client.js";
import {
  deleteAttachmentObject,
  getAttachmentObject,
  putAttachmentObject,
} from "./attachment.storage.js";
import { MAX_ATTACHMENT_SIZE } from "./attachment.validation.js";

async function verifyTaskAccess(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
  write = false,
) {
  const membership = await prisma.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  if (!membership || (write && membership.role === "AUDITOR")) {
    throw new Error("FORBIDDEN");
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId, projectId },
    select: { id: true },
  });
  if (!task) throw new Error("TASK_NOT_FOUND");
}

export async function listTaskAttachments(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
) {
  await verifyTaskAccess(organizationId, projectId, taskId, userId);
  return prisma.attachment.findMany({
    where: { organizationId, taskId },
    select: {
      id: true,
      organizationId: true,
      taskId: true,
      uploadedById: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function uploadTaskAttachment(input: {
  organizationId: string;
  projectId: string;
  taskId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
}) {
  await verifyTaskAccess(
    input.organizationId,
    input.projectId,
    input.taskId,
    input.userId,
    true,
  );
  if (!input.body.length || input.body.length > MAX_ATTACHMENT_SIZE) {
    throw new Error("INVALID_ATTACHMENT_SIZE");
  }

  const storageKey = `${input.organizationId}/${input.taskId}/${randomUUID()}`;
  await putAttachmentObject(storageKey, input.body, input.mimeType);
  try {
    return await prisma.attachment.create({
      data: {
        organizationId: input.organizationId,
        taskId: input.taskId,
        uploadedById: input.userId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.body.length,
        storageKey,
      },
      select: {
        id: true,
        organizationId: true,
        taskId: true,
        uploadedById: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });
  } catch (error) {
    try {
      await deleteAttachmentObject(storageKey);
    } catch (cleanupError) {
      console.error("Could not remove orphaned attachment object", {
        organizationId: input.organizationId,
        taskId: input.taskId,
        errorType:
          cleanupError instanceof Error ? cleanupError.name : "UnknownError",
      });
    }
    throw error;
  }
}

export async function downloadTaskAttachment(
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string,
  userId: string,
) {
  await verifyTaskAccess(organizationId, projectId, taskId, userId);
  const attachment = await prisma.attachment.findFirst({
    where: { id: attachmentId, organizationId, taskId },
  });
  if (!attachment) throw new Error("ATTACHMENT_NOT_FOUND");
  const body = await getAttachmentObject(attachment.storageKey);
  return { attachment, body };
}

export async function removeTaskAttachment(
  organizationId: string,
  projectId: string,
  taskId: string,
  attachmentId: string,
  userId: string,
) {
  await verifyTaskAccess(
    organizationId,
    projectId,
    taskId,
    userId,
    true,
  );
  const attachment = await prisma.attachment.findFirst({
    where: { id: attachmentId, organizationId, taskId },
  });
  if (!attachment) throw new Error("ATTACHMENT_NOT_FOUND");

  await deleteAttachmentObject(attachment.storageKey);
  await prisma.attachment.delete({ where: { id: attachment.id } });
}
