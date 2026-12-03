import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";

import {
  createMilestoneController,
  getProjectMilestonesController,
  getMilestoneByIdController,
  updateMilestoneController,
  deleteMilestoneController,
} from "./milestone.controller.js";

const router = Router({ mergeParams: true });

router.use(authenticate);

router.post("/", createMilestoneController);
router.get("/", getProjectMilestonesController);
router.get("/:milestoneId", getMilestoneByIdController);
router.patch("/:milestoneId", updateMilestoneController);
router.delete("/:milestoneId", deleteMilestoneController);

export default router;