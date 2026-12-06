export type AppSurface = "public" | "admin";

export function getAppSurface(): AppSurface {
  return process.env.APP_SURFACE === "admin" ? "admin" : "public";
}

export function stripLocalePrefix(pathname: string): string {
  const match = pathname.match(/^\/(en|ur)(\/.*)?$/);
  if (match) {
    return match[2] || "/";
  }
  return pathname;
}

export function isAdminApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/admin/");
}

export function isLegacyPublicAdminApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/v1/admin/");
}

export function isPublicApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/v1/") || pathname === "/api/docs";
}

export function isCronApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/cron/");
}

export function isAdminUiPath(pathname: string): boolean {
  const stripped = stripLocalePrefix(pathname);
  return (
    stripped === "/admin" ||
    stripped.startsWith("/admin/") ||
    stripped === "/portal/admin" ||
    stripped.startsWith("/portal/admin/") ||
    stripped === "/portal/verifier" ||
    stripped.startsWith("/portal/verifier/") ||
    stripped === "/portal/finance" ||
    stripped.startsWith("/portal/finance/") ||
    stripped === "/portal/support" ||
    stripped.startsWith("/portal/support/") ||
    stripped === "/portal/cms" ||
    stripped.startsWith("/portal/cms/")
  );
}

export function isSharedAuthPath(pathname: string): boolean {
  const stripped = stripLocalePrefix(pathname);
  return stripped === "/set-password" || stripped.startsWith("/set-password/");
}
