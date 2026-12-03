import { afterEach, describe, expect, it } from "vitest";
import { sendInvitationEmail } from "./email.service.js";

afterEach(() => {
  delete process.env.EMAIL_PROVIDER;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  delete process.env.SMTP_SECURE;
  delete process.env.EMAIL_FROM;
  delete process.env.INVITATION_ACCEPT_URL;
});

describe("Invitation email integration", () => {
  it("can be disabled without requiring SMTP credentials", async () => {
    delete process.env.EMAIL_PROVIDER;
    await expect(sendInvitationEmail({
      email: "invitee@example.test",
      organizationId: "org_1",
      role: "MEMBER",
      token: "secret-token",
    })).resolves.toBe("disabled");
  });

  it("reports invalid SMTP configuration instead of silently dropping email", async () => {
    process.env.EMAIL_PROVIDER = "smtp";
    await expect(sendInvitationEmail({
      email: "invitee@example.test",
      organizationId: "org_1",
      role: "MEMBER",
      token: "secret-token",
    })).rejects.toThrow(/configuration is incomplete/i);
  });

  it("returns a failure for an unavailable SMTP provider", async () => {
    process.env.EMAIL_PROVIDER = "smtp";
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1";
    process.env.EMAIL_FROM = "WorkSphere <no-reply@example.test>";
    process.env.INVITATION_ACCEPT_URL = "http://localhost:3000/invitations/accept";

    await expect(sendInvitationEmail({
      email: "invitee@example.test",
      organizationId: "org_1",
      role: "MEMBER",
      token: "secret-token",
    })).rejects.toBeDefined();
  });
});
