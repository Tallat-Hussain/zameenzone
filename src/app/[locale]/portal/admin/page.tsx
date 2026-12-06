import { redirect } from "next/navigation";

export default async function LegacyAdminPortalRedirect({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/admin`);
}
