import { PrismaClient } from "@prisma/client";
import { getEnv } from "./env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Lazily instantiates PrismaClient on first runtime access so Next.js build-time
 * module evaluation never requires DATABASE_URL or opens a database connection.
 */
export function getDb(): PrismaClient {
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }

  const env = getEnv();
  const datasourceUrl =
    env.NODE_ENV === "test" && env.DATABASE_URL_TEST ? env.DATABASE_URL_TEST : env.DATABASE_URL;

  const client = new PrismaClient({
    datasources: {
      db: { url: datasourceUrl },
    },
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  if (process.env.NEXT_PHASE !== "phase-production-build") {
    globalForPrisma.prisma = client;
  }
  return client;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDb();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
