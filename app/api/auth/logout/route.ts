import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

/**
 * Signs out and opens "Create your account" (/join). The address is a plain path on purpose: behind the host's proxy
 * req.url is the server's own address (https://localhost:10000), and the page's form-action rule (next.config.ts)
 * blocks a form that leads to another site, so the button seemed to do nothing on bloom21.org (2026-12-25).
 */
export async function POST() {
  await destroySession();
  return new NextResponse(null, { status: 303, headers: { Location: "/join" } });
}
