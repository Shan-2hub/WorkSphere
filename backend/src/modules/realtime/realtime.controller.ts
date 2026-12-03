import type { Notification } from "pg";
import type { Request, Response } from "express";
import { pool, prisma } from "../../prisma/client.js";

const CHANNEL = "worksphere_activity";
const HEARTBEAT_INTERVAL_MS = 25_000;

export async function streamOrganizationActivity(
  req: Request,
  res: Response,
) {
  const organizationId = req.params.organizationId as string;
  const userId = req.user!.id;

  try {
    const membership = await prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
      select: { id: true },
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const client = await pool.connect();
    try {
      await client.query(`LISTEN ${CHANNEL}`);
    } catch (error) {
      client.release(
        error instanceof Error ? error : new Error("Unable to listen for events"),
      );
      throw error;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    res.write("retry: 3000\n\n");
    res.write(
      `event: ready\ndata: ${JSON.stringify({ organizationId })}\n\n`,
    );

    let closed = false;
    const releaseClient = async () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      client.removeListener("notification", onNotification);
      client.removeListener("error", onClientError);
      try {
        await client.query(`UNLISTEN ${CHANNEL}`);
        client.release();
      } catch (error) {
        client.release(
          error instanceof Error
            ? error
            : new Error("Unable to release event listener"),
        );
      }
    };

    const onNotification = (message: Notification) => {
      if (!message.payload || closed) return;

      try {
        const event = JSON.parse(message.payload) as {
          organizationId?: string;
          id?: string;
        };
        if (event.organizationId !== organizationId) return;

        res.write(
          `id: ${event.id ?? ""}\nevent: workspace.activity\ndata: ${message.payload}\n\n`,
        );
      } catch {
        console.error("Discarding malformed realtime activity notification");
      }
    };

    const onClientError = (error: Error) => {
      console.error("Realtime activity stream disconnected:", error.name);
      res.end();
      void releaseClient();
    };

    const heartbeat = setInterval(() => {
      if (!closed) res.write(": keep-alive\n\n");
    }, HEARTBEAT_INTERVAL_MS);

    client.on("notification", onNotification);
    client.on("error", onClientError);
    res.on("close", () => {
      void releaseClient();
    });
  } catch (error) {
    console.error(
      "Unable to open realtime activity stream:",
      error instanceof Error ? error.name : "UnknownError",
    );
    if (!res.headersSent) {
      return res.status(503).json({
        success: false,
        message: "Activity stream is temporarily unavailable",
      });
    }
    return res.end();
  }
}
