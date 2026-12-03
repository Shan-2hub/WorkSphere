import dotenv from "dotenv";

dotenv.config({ path: ".env.test", override: true });

if (!process.env.DATABASE_URL?.includes("worksphere_test")) {
  throw new Error("Tests must run against worksphere_test. Check .env.test");
}
