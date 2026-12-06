import type { MetadataRoute } from "next";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getEnv().NEXT_PUBLIC_APP_URL;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/v1/media/private/", "/api/v1/admin/", "/api/admin/", "/en/dev/", "/ur/dev/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
