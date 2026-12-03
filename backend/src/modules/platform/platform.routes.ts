import { Router } from "express";
import { authenticate } from "../auth/auth.middleware.js";
import { getPlatformOverviewController } from "./platform.controller.js";

const platformRouter = Router();

platformRouter.use(authenticate);
platformRouter.get("/overview", getPlatformOverviewController);

export default platformRouter;
