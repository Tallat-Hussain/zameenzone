import { db } from "../lib/db";
import { getAdapters } from "../adapters/registry";
import { writeAuditLog } from "../lib/audit";

export interface JobTickReport {
  expiredListings: number;
  preExpiryNotified: number;
  reconfirmationsFlagged: number;
  expiredReservations: number;
  visitRemindersSent: number;
  rentRemindersSent: number;
  savedSearchMatches: number;
  publishedCmsItems: number;
  durationMs: number;
}

/**
 * Executes one deterministic background tick covering all SRS scheduled tasks:
 * - Listing expiry & pre-expiry notices (FR-LST-023, FR-LST-024)
 * - Periodic availability reconfirmation reminders (FR-LST-028)
 * - Unit reservation timeout release (FR-DEV-014)
 * - Visit appointment reminders (FR-APT-006)
 * - Rent due reminders (FR-PM-005)
 * - Saved search match notifications (FR-SRC-020)
 * - Scheduled CMS publication (FR-CMS-011)
 */
export async function runJobsTick(): Promise<JobTickReport> {
  const start = Date.now();
  const now = new Date();
  const adapters = getAdapters();

  // 1. Expire outdated published listings (BR-007)
  const overdueListings = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      expiresAt: { lte: now },
    },
    select: { id: true, authorId: true, listingCode: true, title: true },
  });

  for (const item of overdueListings) {
    await db.$transaction([
      db.listing.update({
        where: { id: item.id },
        data: { status: "EXPIRED" },
      }),
      db.listingStatusHistory.create({
        data: {
          listingId: item.id,
          fromStatus: "PUBLISHED",
          toStatus: "EXPIRED",
          actorId: "SYSTEM_JOB",
          reason: "Listing validity period elapsed",
        },
      }),
      db.notification.create({
        data: {
          userId: item.authorId,
          type: "EXPIRY",
          title: `Listing ${item.listingCode} expired`,
          body: `Your listing "${item.title}" has expired and was removed from active search. You can renew it for moderation review.`,
          linkUrl: `/portal/agent`,
        },
      }),
    ]);
    await writeAuditLog({
      actorId: "SYSTEM_JOB",
      actorRole: "SYSTEM",
      action: "LISTING_AUTO_EXPIRED",
      resourceType: "Listing",
      resourceId: item.id,
      payload: { listingCode: item.listingCode },
    });
  }

  // 2. Pre-expiry notice (within 5 days)
  const fiveDaysFromNow = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  const preExpiry = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      expiresAt: { gt: now, lte: fiveDaysFromNow },
      preExpiryNotifiedAt: null,
    },
    include: { author: { select: { email: true } } },
  });

  for (const item of preExpiry) {
    await db.listing.update({
      where: { id: item.id },
      data: { preExpiryNotifiedAt: now },
    });
    await db.notification.create({
      data: {
        userId: item.authorId,
        type: "EXPIRY",
        title: `Listing ${item.listingCode} expires soon`,
        body: `Your listing "${item.title}" expires on ${item.expiresAt?.toDateString()}.`,
      },
    });
    await adapters.emailSender.send({
      to: item.author.email,
      subject: `ZAMEENZONE: Listing ${item.listingCode} expiring soon`,
      text: `Your listing "${item.title}" will expire soon. Renew it from your dashboard to keep it active.`,
    });
  }

  // 3. Reconfirmation reminders
  const reconfirmDue = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      reconfirmationDueAt: { lte: now },
    },
    take: 50,
  });
  for (const item of reconfirmDue) {
    await db.listing.update({
      where: { id: item.id },
      data: { reconfirmationDueAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) },
    });
    await db.notification.create({
      data: {
        userId: item.authorId,
        type: "EXPIRY",
        title: `Please reconfirm availability: ${item.listingCode}`,
        body: `Confirm "${item.title}" is still available to keep buyer trust high.`,
      },
    });
  }

  // 4. Release timed-out unit reservations atomically
  const expiredRes = await db.unitReservation.findMany({
    where: { status: "ACTIVE", expiresAt: { lte: now } },
    select: { id: true, unitId: true },
  });
  for (const r of expiredRes) {
    await db.$transaction([
      db.unitReservation.update({ where: { id: r.id }, data: { status: "EXPIRED" } }),
      db.projectUnit.updateMany({
        where: { id: r.unitId, status: "RESERVED" },
        data: { status: "AVAILABLE", reservedById: null, reservedUntil: null },
      }),
    ]);
  }

  // 5. Visit reminders (within next 24h)
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const visits = await db.appointment.findMany({
    where: {
      status: "CONFIRMED",
      reminderSent: false,
      scheduledFor: { gte: now, lte: tomorrow },
    },
  });
  for (const v of visits) {
    await db.appointment.update({ where: { id: v.id }, data: { reminderSent: true } });
    await db.notification.create({
      data: {
        userId: v.buyerId,
        type: "VISIT",
        title: "Upcoming Property Visit Reminder",
        body: `Your ${v.mode.toLowerCase()} visit is scheduled for ${v.scheduledFor.toLocaleString()}.`,
      },
    });
  }

  // 6. Rent reminders
  const rents = await db.rentSchedule.findMany({
    where: { status: "DUE", reminderSent: false, dueDate: { lte: tomorrow } },
    include: { tenancy: true },
  });
  for (const rent of rents) {
    await db.rentSchedule.update({ where: { id: rent.id }, data: { reminderSent: true } });
    if (rent.tenancy.tenantId) {
      await db.notification.create({
        data: {
          userId: rent.tenancy.tenantId,
          type: "BILLING",
          title: "Rent Payment Due Reminder",
          body: `Rent payment due on ${rent.dueDate.toDateString()}.`,
        },
      });
    }
  }

  // 7. Saved search matching
  const savedSearches = await db.savedSearch.findMany({ take: 50 });
  let savedSearchMatches = 0;
  for (const s of savedSearches) {
    try {
      const criteria = JSON.parse(s.criteriaJson) as { city?: string; purpose?: string };
      const since = s.lastMatchedAt ?? s.createdAt;
      const newMatches = await db.listing.count({
        where: {
          status: "PUBLISHED",
          publishedAt: { gt: since },
          ...(criteria.purpose ? { purpose: criteria.purpose } : {}),
          ...(criteria.city ? { property: { city: { contains: criteria.city } } } : {}),
        },
      });
      if (newMatches > 0) {
        savedSearchMatches += newMatches;
        await db.savedSearch.update({ where: { id: s.id }, data: { lastMatchedAt: now } });
        if (s.notifyInApp) {
          await db.notification.create({
            data: {
              userId: s.userId,
              type: "SAVED_SEARCH",
              title: `${newMatches} new listing(s) match "${s.name}"`,
              body: `New properties matching your saved criteria are now live.`,
              linkUrl: `/buy`,
            },
          });
        }
      }
    } catch {
      // Ignore malformed JSON in saved search
    }
  }

  // 8. Scheduled CMS publish
  const scheduledCms = await db.cmsContent.updateMany({
    where: { status: "SCHEDULED", publishAt: { lte: now } },
    data: { status: "PUBLISHED" },
  });

  const durationMs = Date.now() - start;
  const report: JobTickReport = {
    expiredListings: overdueListings.length,
    preExpiryNotified: preExpiry.length,
    reconfirmationsFlagged: reconfirmDue.length,
    expiredReservations: expiredRes.length,
    visitRemindersSent: visits.length,
    rentRemindersSent: rents.length,
    savedSearchMatches,
    publishedCmsItems: scheduledCms.count,
    durationMs,
  };

  await db.jobRun.create({
    data: {
      jobName: "TICK",
      status: "SUCCESS",
      summary: JSON.stringify(report),
      durationMs,
    },
  });

  return report;
}

// Allow CLI execution via `npm run jobs`
if (require.main === module) {
  runJobsTick()
    .then((report) => {
      console.log("[JOBS_TICK_COMPLETE]", JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[JOBS_TICK_FAILED]", err);
      process.exit(1);
    });
}
