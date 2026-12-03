import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const email = "webhook-integration-owner@worksphere.test";
const password = "SecurePassword123!";
const webhookSecret = "assessment-08-webhook-signing-secret-for-tests";
let accessToken = "";
let organizationId = "";

async function cleanup() {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) return;
  await prisma.organization.deleteMany({ where: { ownerId: user.id } });
  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
}

function signedRequest(event: unknown, signatureSecret = webhookSecret) {
  const body = JSON.stringify(event);
  const signature = createHmac("sha256", signatureSecret)
    .update(body)
    .digest("hex");
  return request(app)
    .post("/api/v1/webhooks/events")
    .set("Content-Type", "application/json")
    .set("x-worksphere-signature", signature)
    .send(body);
}

beforeAll(async () => {
  await cleanup();
  process.env.WEBHOOK_SIGNING_SECRET = webhookSecret;
  const registration = await request(app).post("/api/v1/auth/register").send({
    name: "Webhook Integration Tester",
    email,
    password,
  });
  expect(registration.status).toBe(201);
  accessToken = registration.body.data.accessToken;

  const organization = await request(app)
    .post("/api/v1/organizations")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ name: "Webhook Integration Organization" });
  expect(organization.status).toBe(201);
  organizationId = organization.body.data.id;
});

afterAll(async () => {
  await cleanup();
  delete process.env.WEBHOOK_SIGNING_SECRET;
});

describe("Signed integration webhook", () => {
  it("reports SMTP delivery failure while preserving a created invitation", async () => {
    process.env.EMAIL_PROVIDER = "smtp";
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1";
    process.env.EMAIL_FROM = "WorkSphere <no-reply@example.test>";
    process.env.INVITATION_ACCEPT_URL = "http://localhost:3000/invitations/accept";

    const response = await request(app)
      .post(`/api/v1/organizations/${organizationId}/invitations`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ email: "delivery-failure@worksphere.test", role: "MEMBER" });

    delete process.env.EMAIL_PROVIDER;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.EMAIL_FROM;
    delete process.env.INVITATION_ACCEPT_URL;
    expect(response.status).toBe(201);
    expect(response.body.data.emailDelivery).toBe("failed");
    expect(await prisma.invitation.count({
      where: {
        organizationId,
        invitedEmail: "delivery-failure@worksphere.test",
      },
    })).toBe(1);
  });

  it("accepts a signed organization event and records it", async () => {
    const event = {
      eventId: "assessment-08-success",
      type: "organization.integration.ping",
      organizationId,
      data: { source: "integration-test" },
    };

    const response = await signedRequest(event);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ duplicate: false });
    expect(await prisma.integrationWebhookEvent.count({
      where: { eventId: event.eventId, organizationId },
    })).toBe(1);
  });

  it("rejects an invalid signature", async () => {
    const response = await signedRequest({
      eventId: "assessment-08-invalid-signature",
      type: "organization.integration.ping",
      organizationId,
    }, "wrong-secret");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid signature");
  });

  it("acknowledges duplicate event IDs without processing them again", async () => {
    const event = {
      eventId: "assessment-08-duplicate",
      type: "organization.integration.ping",
      organizationId,
    };

    const first = await signedRequest(event);
    const second = await signedRequest(event);
    expect(first.status).toBe(200);
    expect(first.body.data.duplicate).toBe(false);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);
    expect(await prisma.integrationWebhookEvent.count({
      where: { eventId: event.eventId },
    })).toBe(1);
  });

  it("rejects events that refer to a different or nonexistent tenant", async () => {
    const response = await signedRequest({
      eventId: "assessment-08-cross-tenant",
      type: "organization.integration.ping",
      organizationId: "another-tenants-organization",
    });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Organization not found");
  });

  it("returns a retryable error when event persistence fails", async () => {
    const transaction = vi.spyOn(prisma, "$transaction")
      .mockRejectedValueOnce(new Error("Database unavailable"));

    const response = await signedRequest({
      eventId: "assessment-08-failure",
      type: "organization.integration.ping",
      organizationId,
    });

    transaction.mockRestore();
    expect(response.status).toBe(503);
    expect(response.body.message).toMatch(/retry later/i);
  });

  it("rejects malformed, correctly signed event payloads", async () => {
    const response = await signedRequest({
      eventId: "",
      type: "unsupported.event",
      organizationId,
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid webhook event");
  });
});
