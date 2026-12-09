import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { AdminHeader } from "@/components/layout/AdminHeader";
import { getCurrentSessionUser } from "@/lib/api-auth";
import { getAppSurface } from "@/lib/surface";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as "en" | "ur")) {
    notFound();
  }

  const surface = getAppSurface();
  const messages = await getMessages();
  const sessionCtx = await getCurrentSessionUser().catch(() => null);
  let headerUser: { fullName: string; roles: string[] } | null = null;
  if (sessionCtx) {
    const dbUser = await db.user.findUnique({
      where: { id: sessionCtx.user.id },
      select: { fullName: true },
    });
    if (dbUser) {
      headerUser = {
        fullName: dbUser.fullName,
        roles: sessionCtx.user.roles.map((r) => r.role),
      };
    }
  }

  return (
    <html lang={locale} dir={locale === "ur" ? "rtl" : "ltr"}>
      <body className="min-h-screen flex flex-col bg-[#F8FAF9] text-slate-900 antialiased">
        <NextIntlClientProvider messages={messages}>
          {surface === "admin" ? (
            <AdminHeader locale={locale} user={headerUser} />
          ) : (
            <SiteHeader user={headerUser} />
          )}
          <main id="main-content" className="flex-1">
            {children}
          </main>
          {surface === "public" && <SiteFooter />}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
