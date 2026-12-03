import type { Request, Response } from "express";
import {
  attachmentFileNameSchema,
  attachmentMimeTypeSchema,
  attachmentParamsSchema,
  MAX_ATTACHMENT_SIZE,
} from "./attachment.validation.js";
import {
  downloadTaskAttachment,
  listTaskAttachments,
  removeTaskAttachment,
  uploadTaskAttachment,
} from "./attachment.service.js";

type Params = {
  organizationId: string;
  projectId: string;
  taskId: string;
  attachmentId?: string;
};

function handleError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const mapped: Record<string, [number, string]> = {
    FORBIDDEN: [403, "Access denied"],
    TASK_NOT_FOUND: [404, "Task not found"],
    ATTACHMENT_NOT_FOUND: [404, "Attachment not found"],
    INVALID_ATTACHMENT_SIZE: [400, "Attachment must be between 1 byte and 10 MB"],
    OBJECT_NOT_FOUND: [404, "Attachment object not found"],
  };
  const known = mapped[message];
  if (known) {
    return res.status(known[0]).json({ success: false, message: known[1] });
  }
  console.error("Attachment integration error", {
    name: error instanceof Error ? error.name : "UnknownError",
  });
  return res.status(502).json({
    success: false,
    message: "Attachment storage is unavailable",
  });
}

function parseParams(req: Request<Params>, res: Response) {
  const result = attachmentParamsSchema.safeParse(req.params);
  if (!result.success) {
    res.status(400).json({ success: false, message: "Invalid attachment route" });
    return undefined;
  }
  return result.data;
}

export async function listAttachmentsController(
  req: Request<Params>,
  res: Response,
) {
  const params = parseParams(req, res);
  if (!params) return;
  try {
    const data = await listTaskAttachments(
      params.organizationId,
      params.projectId,
      params.taskId,
      req.user!.id,
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function uploadAttachmentController(
  req: Request<Params>,
  res: Response,
) {
  const params = parseParams(req, res);
  if (!params) return;
  const fileName = attachmentFileNameSchema.safeParse(req.headers["x-file-name"]);
  const rawMimeType = req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
  const mimeType = attachmentMimeTypeSchema.safeParse(rawMimeType);
  if (!fileName.success || !mimeType.success || !Buffer.isBuffer(req.body)) {
    return res.status(400).json({
      success: false,
      message: "A valid x-file-name, content-type, and binary body are required",
    });
  }
  if (!req.body.length || req.body.length > MAX_ATTACHMENT_SIZE) {
    return res.status(400).json({
      success: false,
      message: "Attachment must be between 1 byte and 10 MB",
    });
  }

  try {
    const data = await uploadTaskAttachment({
      ...params,
      userId: req.user!.id,
      fileName: fileName.data,
      mimeType: mimeType.data,
      body: req.body,
    });
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function downloadAttachmentController(
  req: Request<Params>,
  res: Response,
) {
  const params = parseParams(req, res);
  if (!params || !params.attachmentId) return;
  try {
    const { attachment, body } = await downloadTaskAttachment(
      params.organizationId,
      params.projectId,
      params.taskId,
      params.attachmentId,
      req.user!.id,
    );
    const filename = encodeURIComponent(attachment.fileName);
    return res
      .status(200)
      .set("Content-Type", attachment.mimeType)
      .set("Content-Length", String(body.length))
      .set("Content-Disposition", `attachment; filename*=UTF-8''${filename}`)
      .set("X-Content-Type-Options", "nosniff")
      .send(body);
  } catch (error) {
    return handleError(res, error);
  }
}

export async function deleteAttachmentController(
  req: Request<Params>,
  res: Response,
) {
  const params = parseParams(req, res);
  if (!params || !params.attachmentId) return;
  try {
    await removeTaskAttachment(
      params.organizationId,
      params.projectId,
      params.taskId,
      params.attachmentId,
      req.user!.id,
    );
    return res.status(204).send();
  } catch (error) {
    return handleError(res, error);
  }
}
