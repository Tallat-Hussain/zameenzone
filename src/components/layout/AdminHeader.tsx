import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function AdminHeader({
  locale,
  user,
}: {
  locale: string;
  user?: { fullName: string; roles: string[] } | null;
}) {
  const prefix = `/${locale}`;
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-slate-900 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href={`${prefix}/admin`} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B4F3E] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display block text-base font-bold tracking-tight">
              ZAMEENZONE ADMIN
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-amber-300">
              Isolated Operations Surface
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <Link href={`${prefix}/admin`} className="rounded px-2.5 py-1.5 hover:bg-slate-800">
            Operations Console
          </Link>
          <Link href={`${prefix}/admin/status`} className="rounded px-2.5 py-1.5 hover:bg-slate-800">
            System Status
          </Link>
          <Link href={`${prefix}/admin/login`} className="rounded px-2.5 py-1.5 hover:bg-slate-800">
            {user ? user.fullName : "Staff Sign In"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
