import { getAppSurface } from "@/lib/surface";
import { SetPasswordClient } from "@/components/auth/SetPasswordClient";

export const dynamic = "force-dynamic";

export default function SetPasswordPage() {
  const surface = getAppSurface();
  return <SetPasswordClient surface={surface} />;
}
