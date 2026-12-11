import { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { findReport } from "@/lib/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/**
 * GET: the report's photo or PDF, for its parents only. Never cached anywhere (private medical data), and served
 * with its sniffed type only (no HTML or SVG can be uploaded, so nothing here can run as a page on our site).
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Please sign in", { status: 401 });
  const r = await findReport(user, (await params).id);
  if (!r || !r.bytes || !r.mime) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": r.mime,
    "Content-Length": String(r.bytes.length),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename="report-${r.id.slice(-6)}.${EXT[r.mime] || "bin"}"`,
  };
  // Images can be sandboxed outright; the browser's PDF viewer needs to run, so PDFs are not.
  if (r.mime !== "application/pdf") headers["Content-Security-Policy"] = "sandbox";
  return new Response(new Uint8Array(r.bytes), { status: 200, headers });
}
