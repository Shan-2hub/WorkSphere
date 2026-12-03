import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { webhookEventSchema } from "./webhook.validation.js";
import { processWebhookEvent } from "./webhook.service.js";

export async function receiveWebhookController(req: Request, res: Response) {
  const secret = process.env.WEBHOOK_SIGNING_SECRET;
  if (!secret) {
    return res.status(503).json({
      success: false,
      message: "Webhook integration is not configured",
    });
  }

  if (!Buffer.isBuffer(req.body)) {
    return res.status(400).json({ success: false, message: "Invalid webhook body" });
  }

  const suppliedSignature = req.header("x-worksphere-signature") ?? "";
  const expectedSignature = createHmac("sha256", secret)
    .update(req.body)
    .digest("hex");
  const supplied = Buffer.from(suppliedSignature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");
  if (
    !/^[a-f\d]{64}$/.test(suppliedSignature) ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    return res.status(401).json({ success: false, message: "Invalid signature" });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "Invalid JSON" });
  }

  const parsed = webhookEventSchema.safeParse(payload);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook event",
      errors: parsed.error.flatten(),
    });
  }

  try {
    const result = await processWebhookEvent(parsed.data);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Organization not found",
      });
    }
    if (error instanceof Error && error.message === "WEBHOOK_EVENT_ID_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Event ID was already used for a different event",
      });
    }
    console.error("Webhook event processing failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return res.status(503).json({
      success: false,
      message: "Webhook event could not be processed; retry later",
    });
  }
}
