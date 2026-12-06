import { PrismaClient } from "@prisma/client";
import { getEnv } from "./env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const env = getEnv();
  const datasourceUrl =
    env.NODE_ENV === "test" && env.DATABASE_URL_TEST ? env.DATABASE_URL_TEST : env.DATABASE_URL;

  return new PrismaClient({
    datasources: {
      db: { url: datasourceUrl },
    },
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createClient();

if (getEnv().NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
