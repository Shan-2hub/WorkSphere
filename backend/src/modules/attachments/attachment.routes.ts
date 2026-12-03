import { Router, raw } from "express";
import { authenticate } from "../auth/auth.middleware.js";
import {
  deleteAttachmentController,
  downloadAttachmentController,
  listAttachmentsController,
  uploadAttachmentController,
} from "./attachment.controller.js";
import { MAX_ATTACHMENT_SIZE } from "./attachment.validation.js";

const router = Router({ mergeParams: true });

router.get("/:taskId/attachments", authenticate, listAttachmentsController);
router.post(
  "/:taskId/attachments",
  authenticate,
  raw({ type: "*/*", limit: MAX_ATTACHMENT_SIZE }),
  uploadAttachmentController,
);
router.get(
  "/:taskId/attachments/:attachmentId",
  authenticate,
  downloadAttachmentController,
);
router.delete(
  "/:taskId/attachments/:attachmentId",
  authenticate,
  deleteAttachmentController,
);

export default router;
