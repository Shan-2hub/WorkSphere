import nodemailer from "nodemailer";

export type InvitationEmailResult = "disabled" | "sent" | "failed";

export async function sendInvitationEmail(input: {
  email: string;
  organizationId: string;
  role: string;
  token: string;
}): Promise<InvitationEmailResult> {
  const provider = process.env.EMAIL_PROVIDER ?? "disabled";
  if (provider === "disabled") return "disabled";
  if (provider !== "smtp") throw new Error("EMAIL_PROVIDER is invalid");

  const host = process.env.SMTP_HOST;
  const from = process.env.EMAIL_FROM;
  const acceptUrl = process.env.INVITATION_ACCEPT_URL;
  const port = Number(process.env.SMTP_PORT ?? "1025");
  if (!host || !from || !acceptUrl || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP invitation email configuration is incomplete");
  }

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (Boolean(user) !== Boolean(pass)) {
    throw new Error("SMTP_USER and SMTP_PASSWORD must be configured together");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    ...(user && pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });

  const url = new URL(acceptUrl);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("INVITATION_ACCEPT_URL must use HTTP or HTTPS");
  }
  url.searchParams.set("token", input.token);

  await transporter.sendMail({
    from,
    to: input.email,
    subject: "You have been invited to join a WorkSphere organization",
    text: `You have been invited to join organization ${input.organizationId} as ${input.role}. Use this invitation token to accept: ${input.token}\n\nOpen: ${url.toString()}`,
    html: `<p>You have been invited to join a WorkSphere organization as ${escapeHtml(input.role)}.</p><p><a href="${escapeHtml(url.toString())}">Accept invitation</a></p><p>If needed, use this invitation token: <code>${escapeHtml(input.token)}</code></p>`,
  });

  return "sent";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}
