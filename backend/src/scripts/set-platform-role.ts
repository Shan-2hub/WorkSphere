import "dotenv/config";
import { prisma } from "../prisma/client.js";

async function main() {
  const [, , emailArgument, roleArgument] = process.argv;
  const email = emailArgument?.trim().toLowerCase();

  if (!email || (roleArgument !== "ADMIN" && roleArgument !== "USER")) {
    throw new Error(
      "Usage: npm run admin:set-platform-role -- <email> <ADMIN|USER>",
    );
  }

  const user = await prisma.user.update({
    where: { email },
    data: { platformRole: roleArgument },
    select: { id: true, email: true, platformRole: true },
  });

  console.log(
    `Updated platform role for ${user.email} (${user.id}) to ${user.platformRole}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Could not update platform role:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
