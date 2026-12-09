import { db } from "./db";
import { redactForLog, sha256Hex } from "./crypto";

export interface AuditInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  payload?: unknown;
  ipAddress?: string | null;
}

function computeEntryHash(params: {
  prevHash: string;
  seq: number;
  action: string;
  actorId: string | null;
  resourceType: string;
  resourceId: string;
  payloadJson: string;
  createdAtIso: string;
}): string {
  const canonical = [
    params.prevHash,
    String(params.seq),
    params.action,
    params.actorId ?? "ANON",
    params.resourceType,
    params.resourceId,
    params.payloadJson,
    params.createdAtIso,
  ].join("|");
  return sha256Hex(canonical);
}

/**
 * Append-only hash-chained audit writer (SEC-026, SEC-038, BR-020).
 */
export async function writeAuditLog(input: AuditInput) {
  const redactedPayload = redactForLog(input.payload ?? {});
  const payloadJson = JSON.stringify(redactedPayload);

  return db.$transaction(async (tx) => {
    // Serialize append-only hash-chain sequence allocation across concurrent Postgres writers
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(99887766)`;

    const last = await tx.auditLog.findFirst({
      orderBy: { seq: "desc" },
      select: { seq: true, entryHash: true },
    });

    const seq = (last?.seq ?? 0) + 1;
    const prevHash = last?.entryHash ?? "GENESIS";
    const createdAt = new Date();
    const createdAtIso = createdAt.toISOString();

    const entryHash = computeEntryHash({
      prevHash,
      seq,
      action: input.action,
      actorId: input.actorId ?? null,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      payloadJson,
      createdAtIso,
    });

    return tx.auditLog.create({
      data: {
        seq,
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        payloadJson,
        ipAddress: input.ipAddress ?? null,
        prevHash,
        entryHash,
        createdAt,
      },
    });
  });
}

export interface AuditChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq?: number;
  reason?: string;
}

/**
 * Verifies integrity of the entire append-only audit log hash chain.
 */
export async function verifyAuditChain(): Promise<AuditChainVerificationResult> {
  const rows = await db.auditLog.findMany({
    orderBy: { seq: "asc" },
  });

  let expectedPrevHash = "GENESIS";
  let expectedSeq = 1;

  for (const row of rows) {
    if (row.seq !== expectedSeq) {
      return {
        valid: false,
        checkedCount: expectedSeq - 1,
        brokenAtSeq: row.seq,
        reason: `Sequence gap: expected ${expectedSeq}, found ${row.seq}`,
      };
    }
    if (row.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: row.seq - 1,
        brokenAtSeq: row.seq,
        reason: `Broken prevHash link at seq ${row.seq}`,
      };
    }

    const recomputed = computeEntryHash({
      prevHash: row.prevHash,
      seq: row.seq,
      action: row.action,
      actorId: row.actorId,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      payloadJson: row.payloadJson,
      createdAtIso: row.createdAt.toISOString(),
    });

    if (recomputed !== row.entryHash) {
      return {
        valid: false,
        checkedCount: row.seq - 1,
        brokenAtSeq: row.seq,
        reason: `Hash mismatch at seq ${row.seq} (record modified)`,
      };
    }

    expectedPrevHash = row.entryHash;
    expectedSeq += 1;
  }

  return {
    valid: true,
    checkedCount: rows.length,
  };
}
