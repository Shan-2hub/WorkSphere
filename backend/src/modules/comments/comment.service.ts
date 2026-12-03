import { prisma } from "../../prisma/client";
import { CreateCommentInput } from "./comment.validation";
import {
  createCommentActivity,
  createCommentRecord,
  findOrganizationMembership,
  findTaskComments,
  findTaskInProject,
} from "./comment.repository";

export async function createComment(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
  input: CreateCommentInput,
) {
  // Verify organization membership
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("FORBIDDEN");
  }
  if (membership.role === "AUDITOR") {
    throw new Error("FORBIDDEN");
  }

  // Verify task belongs to the specified organization and project
  const task = await findTaskInProject(organizationId, projectId, taskId);

  if (!task) {
    throw new Error("TASK_NOT_FOUND");
  }

  // Create comment and activity log together
  return prisma.$transaction(async (tx) => {
    const comment = await createCommentRecord(tx, {
      organizationId,
      taskId,
      authorId: userId,
      content: input.content,
    });

    await createCommentActivity(tx, {
      organizationId,
      actorId: userId,
      action: "COMMENT_CREATED",
      entityType: "COMMENT",
      entityId: comment.id,
      metadata: {
        taskId,
        projectId,
      },
    });

    return comment;
  });
}

export async function listTaskComments(
  organizationId: string,
  projectId: string,
  taskId: string,
  userId: string,
) {
  // Verify organization membership
  const membership = await findOrganizationMembership(organizationId, userId);

  if (!membership) {
    throw new Error("FORBIDDEN");
  }

  // Verify task access
  const task = await findTaskInProject(organizationId, projectId, taskId);

  if (!task) {
    throw new Error("TASK_NOT_FOUND");
  }

  return findTaskComments(organizationId, taskId);
}