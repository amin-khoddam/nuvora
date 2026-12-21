import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Prisma generate does not require a database connection.
    // Migration commands still require DIRECT_URL to be configured.
    url: process.env.DIRECT_URL ?? "",
  },
});
