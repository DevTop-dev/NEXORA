import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

const safeEqual = (a: string, b: string) => {
  const A = Buffer.from(a), B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
};

export async function POST(req: Request) {
  const expected = process.env.DEVTOP_POST_CODE;
  if (!expected) return NextResponse.json({ error: "Posting is not configured on this deployment." }, { status: 503 });

  let body: { code?: unknown; site?: { name?: string; url?: string; description?: string } };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  if (typeof body.code !== "string" || !safeEqual(body.code, expected)) {
    return NextResponse.json({ error: "Incorrect admin code." }, { status: 401 });
  }

  const endpoint = process.env.DEVTOP_PUBLISH_URL;
  if (endpoint) {
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body.site ?? {}) });
      if (!r.ok) return NextResponse.json({ error: "DevTop rejected the request." }, { status: 502 });
    } catch { return NextResponse.json({ error: "Could not reach DevTop." }, { status: 502 }); }
  }
  return NextResponse.json({ ok: true });
}
