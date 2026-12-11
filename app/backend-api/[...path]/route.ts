import type { NextRequest } from "next/server";

// Forwards GET /backend-api/... to the backend, so visitors never need to
// reach onrender.com directly (some mobile networks and blockers refuse it).
export const dynamic = "force-dynamic";

const BACKEND_API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "https://wagagai-backend.onrender.com/api/v1"
).replace(/\/+$/, "");

// Response headers passed back to the browser.
const PASS_HEADERS = [
  "content-type",
  "content-disposition",
  "content-length",
  "retry-after",
  "ratelimit-limit",
  "ratelimit-remaining",
  "ratelimit-reset",
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const target = `${BACKEND_API_URL}/${path
    .map(encodeURIComponent)
    .join("/")}${req.nextUrl.search}`;

  const headers: Record<string, string> = {
    accept: req.headers.get("accept") || "*/*",
  };

  // Let the backend rate-limit each visitor, not this site's servers.
  // Vercel sets x-forwarded-for to the visitor's IP. The backend trusts
  // x-wgg-client-ip only when the shared secret matches.
  const secret = process.env.WGG_PROXY_SECRET;
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "";
  if (secret && clientIp) {
    headers["x-wgg-proxy-secret"] = secret;
    headers["x-wgg-client-ip"] = clientIp;
  }

  try {
    const res = await fetch(target, { headers, cache: "no-store" });
    const out = new Headers();
    for (const name of PASS_HEADERS) {
      const value = res.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(res.body, { status: res.status, headers: out });
  } catch {
    return Response.json(
      {
        success: false,
        message: "Verification service is unavailable. Please try again.",
        data: null,
      },
      { status: 502 }
    );
  }
}
