import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { writeAuditLog } from "@/lib/audit";

export const UpsertCmsSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["PAGE", "NEWS", "BLOG", "AREA_GUIDE", "INVEST_GUIDE", "FAQ", "BANNER", "LEGAL"]),
  slug: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(200),
  titleUr: z.string().trim().optional(),
  summary: z.string().trim().optional(),
  body: z.string().trim().min(10),
  bodyUr: z.string().trim().optional(),
  seoTitle: z.string().trim().optional(),
  seoDesc: z.string().trim().optional(),
  status: z.enum(["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  publishAt: z.string().datetime().optional(),
});

export async function listPublishedCms(type?: string) {
  return db.cmsContent.findMany({
    where: {
      status: "PUBLISHED",
      ...(type ? { type } : {}),
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getCmsBySlug(slug: string) {
  return db.cmsContent.findUnique({
    where: { slug },
    include: { revisions: { orderBy: { versionNum: "desc" }, take: 10 } },
  });
}

export async function saveCmsContent(user: AuthContextUser, input: z.infer<typeof UpsertCmsSchema>) {
  if (!can(user, "cms:manage")) {
    throw new AppError("FORBIDDEN", "Not authorized to manage CMS content", 403);
  }

  if (input.id) {
    const existing = await db.cmsContent.findUnique({ where: { id: input.id } });
    if (!existing) throw new AppError("NOT_FOUND", "Content not found", 404);
    const lastRev = await db.cmsRevision.findFirst({
      where: { contentId: existing.id },
      orderBy: { versionNum: "desc" },
    });

    return db.$transaction(async (tx) => {
      await tx.cmsRevision.create({
        data: {
          contentId: existing.id,
          versionNum: (lastRev?.versionNum ?? 0) + 1,
          title: input.title,
          body: input.body,
          editorId: user.id,
        },
      });
      return tx.cmsContent.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          titleUr: input.titleUr ?? null,
          summary: input.summary ?? null,
          body: input.body,
          bodyUr: input.bodyUr ?? null,
          seoTitle: input.seoTitle ?? null,
          seoDesc: input.seoDesc ?? null,
          status: input.status,
          publishAt: input.publishAt ? new Date(input.publishAt) : null,
          approvedById: input.status === "PUBLISHED" ? user.id : existing.approvedById,
        },
      });
    });
  }

  const created = await db.cmsContent.create({
    data: {
      type: input.type,
      slug: input.slug,
      title: input.title,
      titleUr: input.titleUr ?? null,
      summary: input.summary ?? null,
      body: input.body,
      bodyUr: input.bodyUr ?? null,
      seoTitle: input.seoTitle ?? null,
      seoDesc: input.seoDesc ?? null,
      status: input.status,
      publishAt: input.publishAt ? new Date(input.publishAt) : null,
      authorId: user.id,
      approvedById: input.status === "PUBLISHED" ? user.id : null,
      revisions: {
        create: {
          versionNum: 1,
          title: input.title,
          body: input.body,
          editorId: user.id,
        },
      },
    },
  });

  await writeAuditLog({
    actorId: user.id,
    action: "CMS_CONTENT_CREATED",
    resourceType: "CmsContent",
    resourceId: created.id,
    payload: { slug: created.slug, status: created.status },
  });

  return created;
}

export async function rollbackCmsRevision(user: AuthContextUser, contentId: string, revisionId: string) {
  if (!can(user, "cms:manage")) {
    throw new AppError("FORBIDDEN", "Not authorized to rollback CMS content", 403);
  }
  const rev = await db.cmsRevision.findUnique({ where: { id: revisionId } });
  if (!rev || rev.contentId !== contentId) throw new AppError("NOT_FOUND", "Revision not found", 404);

  return db.cmsContent.update({
    where: { id: contentId },
    data: { title: rev.title, body: rev.body },
  });
}
