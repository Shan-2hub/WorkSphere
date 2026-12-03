import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.middleware.js";

import {
  createMilestone,
  getProjectMilestones,
  getMilestoneById,
  updateMilestone,
  deleteMilestone,
} from "./milestone.service.js";

import {
  createMilestoneSchema,
  updateMilestoneSchema,
} from "./milestone.validation.js";

export async function createMilestoneController(req: Request, res: Response) {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const organizationId = req.params.organizationId as string;
    const projectId = req.params.projectId as string;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const parsed = createMilestoneSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    const milestone = await createMilestone(
      userId,
      organizationId,
      projectId,
      parsed.data,
    );

    return res.status(201).json({
      success: true,
      message: "Milestone created successfully",
      data: milestone,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    if (message === "FORBIDDEN") {
        return res.status(403).json({
            success: false,
            message: "Forbidden",
        });
    }
    if (message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Organization not found" });
    }

    if (message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create milestone",
    });
  }
}

export async function getProjectMilestonesController(req: Request, res: Response) {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const organizationId = req.params.organizationId as string;
    const projectId = req.params.projectId as string;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const milestones = await getProjectMilestones(userId, organizationId, projectId);

    return res.status(200).json({ success: true, data: milestones });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";

    if (message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Organization not found" });
    }

    if (message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to fetch milestones",
    });
  }
}

export async function getMilestoneByIdController(req: Request, res: Response) {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const organizationId = req.params.organizationId as string;
    const projectId = req.params.projectId as string;
    const milestoneId = req.params.milestoneId as string;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const milestone = await getMilestoneById(userId, organizationId, projectId, milestoneId);

    return res.status(200).json({ success: true, data: milestone });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";

    if (message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Organization not found" });
    }

    if (message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    if (message === "MILESTONE_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Milestone not found" });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to fetch milestone",
    });
  }
}

export async function updateMilestoneController(req: Request, res: Response) {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const organizationId = req.params.organizationId as string;
    const projectId = req.params.projectId as string;
    const milestoneId = req.params.milestoneId as string;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const parsed = updateMilestoneSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    const milestone = await updateMilestone(
      userId,
      organizationId,
      projectId,
      milestoneId,
      parsed.data,
    );

    return res.status(200).json({
      success: true,
      message: "Milestone updated successfully",
      data: milestone,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    if (message === "FORBIDDEN") {
        return res.status(403).json({
            success: false,
            message: "Forbidden",
        });
    }
    if (message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Organization not found" });
    }

    if (message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    if (message === "MILESTONE_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Milestone not found" });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update milestone",
    });
  }
}

export async function deleteMilestoneController(req: Request, res: Response) {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.user?.id;
    const organizationId = req.params.organizationId as string;
    const projectId = req.params.projectId as string;
    const milestoneId = req.params.milestoneId as string;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    await deleteMilestone(userId, organizationId, projectId, milestoneId);

    return res.status(200).json({
      success: true,
      message: "Milestone deleted successfully",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";

    if (message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Organization not found" });
    }

    if (message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    if (message === "FORBIDDEN") {
      return res.status(403).json({
        success: false,
        message: "Forbidden",
      });
    }

    if (message === "MILESTONE_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Milestone not found" });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to delete milestone",
    });
  }
}