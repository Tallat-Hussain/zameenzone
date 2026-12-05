import { PrismaClient } from "@prisma/client";
import { getEnv } from "./env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: getEnv().NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (getEnv().NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
