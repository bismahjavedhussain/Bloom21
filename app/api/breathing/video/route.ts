import { NextRequest, NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST multipart/form-data { video: File, ageMonths: number, sex?: "male"|"female" }
 * Runs the experimental breathing-rate model (ml/rr_predict.py, SAANS M1) on one clip.
 * The video is written to a temp file, analysed, and deleted immediately — it is never stored.
 */
const MAX_BYTES = 60 * 1024 * 1024;

function runPython(args: string[], timeoutMs = 120000): Promise<string> {
  return new Promise((resolve, reject) => {
    const py = spawn(process.env.PYTHON_BIN || "python", ["-I", ...args], { windowsHide: true });
    let out = "", err = "";
    const timer = setTimeout(() => { py.kill(); reject(new Error("analysis timed out")); }, timeoutMs);
    py.stdout.on("data", (d) => (out += d));
    py.stderr.on("data", (d) => (err += d));
    py.on("error", (e) => { clearTimeout(timer); reject(e); });
    py.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out.trim().split(/\r?\n/).pop() || "");
      else reject(new Error(`analysis failed (${code}): ${err.slice(-300)}`));
    });
  });
}

export async function POST(req: NextRequest) {
  // BREATHING_VIDEO=off: an emergency switch only (the numpy-only model peaks near 77 MB, so it fits Render's free
  // 512 MB next to the app). Answered before the upload is read. The video can only escalate, so the check stays
  // safe without it: the screen shows its "automatic check didn't run" path and the parent's tap count decides.
  if (process.env.BREATHING_VIDEO === "off") return NextResponse.json({ ok: false, reason: "off" }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("video");
  if (!form || !(file instanceof File)) return NextResponse.json({ ok: false, reason: "no_video" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, reason: "too_large" }, { status: 413 });
  if (file.type && !file.type.startsWith("video/")) return NextResponse.json({ ok: false, reason: "not_video" }, { status: 400 });
  const age = Number(form.get("ageMonths"));
  if (!Number.isFinite(age) || age < 0 || age > 216) return NextResponse.json({ ok: false, reason: "bad_age" }, { status: 400 });
  const sex = String(form.get("sex") || "");

  const ext = /mp4/.test(file.type) ? ".mp4" : /quicktime/.test(file.type) ? ".mov" : ".webm";
  const tmp = path.join(os.tmpdir(), `umeed-rr-${randomUUID()}${ext}`);
  try {
    // Streamed to disk: no second in-memory copy of a video of up to 60 MB (small servers).
    await pipeline(Readable.fromWeb(file.stream() as import("node:stream/web").ReadableStream), createWriteStream(tmp));
    const out = await runPython([path.join(process.cwd(), "ml", "rr_predict.py"), tmp, String(age), sex]);
    return NextResponse.json(JSON.parse(out));
  } catch (e) {
    console.error("[breathing/video]", (e as Error).message);
    return NextResponse.json({ ok: false, reason: "analysis_failed" }, { status: 500 });
  } finally {
    fs.unlink(tmp).catch(() => {});
  }
}
