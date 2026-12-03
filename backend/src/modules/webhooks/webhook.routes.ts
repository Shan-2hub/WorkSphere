import { Router, raw } from "express";
import { receiveWebhookController } from "./webhook.controller.js";

const router = Router();

router.post(
  "/events",
  raw({ type: "application/json", limit: "64kb" }),
  receiveWebhookController,
);

export default router;
