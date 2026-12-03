import type { Request, Response } from "express";
import { prisma } from "../../prisma/client.js";

export async function getPlatformOverviewController(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = req.user?.id;

  if (!userId) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { platformRole: true },
    });

    if (!user || user.platformRole !== "ADMIN") {
      res
        .status(403)
        .json({ success: false, message: "Platform admin required" });
      return;
    }

    const [users, organizations, projects, tasks] = await prisma.$transaction([
      prisma.user.count(),
      prisma.organization.count(),
      prisma.project.count(),
      prisma.task.count(),
    ]);

    res.status(200).json({
      success: true,
      data: { users, organizations, projects, tasks },
    });
  } catch (error) {
    console.error("Platform overview failed:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch platform overview",
    });
  }
}
