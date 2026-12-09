import { NextRequest, NextResponse } from "next/server";
import { getAdapters } from "@/adapters/registry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { key } = await context.params;
    const buffer = await getAdapters().fileStorage.read(`public/${key}`);
    const contentType = key.endsWith(".webp")
      ? "image/webp"
      : key.endsWith(".png")
        ? "image/png"
        : "image/jpeg";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "Media not found" } }, { status: 404 });
  }
}
