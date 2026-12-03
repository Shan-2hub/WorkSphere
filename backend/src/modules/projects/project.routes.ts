import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";
import milestoneRoutes from "../milestones/milestone.routes.js";

import {
  createProjectController,
  getOrganizationProjectsController,
  getProjectByIdController,
  updateProjectController,
  archiveProjectController,
} from "./project.controller.js";

const router = Router({ mergeParams: true });

router.use(authenticate);

// Milestone routes nested under projects
router.use("/:projectId/milestones", milestoneRoutes);

router.post("/", createProjectController);
router.get("/", getOrganizationProjectsController);
router.get("/:projectId", getProjectByIdController);
router.patch("/:projectId", updateProjectController);
router.delete("/:projectId", archiveProjectController);

export default router;