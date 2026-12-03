import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { getActivityController } from "./activity.controller";
import { streamOrganizationActivity } from "../realtime/realtime.controller.js";

const router = Router({ mergeParams: true });

router.use(authenticate);

router.get("/events", streamOrganizationActivity);
router.get("/", getActivityController);

export default router;