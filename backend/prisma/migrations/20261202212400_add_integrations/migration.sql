CREATE TABLE "IntegrationWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IntegrationWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntegrationWebhookEvent_provider_eventId_key"
  ON "IntegrationWebhookEvent"("provider", "eventId");
CREATE INDEX "IntegrationWebhookEvent_organizationId_receivedAt_idx"
  ON "IntegrationWebhookEvent"("organizationId", "receivedAt");

ALTER TABLE "IntegrationWebhookEvent"
  ADD CONSTRAINT "IntegrationWebhookEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
