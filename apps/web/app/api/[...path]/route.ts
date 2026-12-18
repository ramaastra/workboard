import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
const base = process.env.API_URL ?? "http://127.0.0.1:3001/api/v1";
const opts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 7200,
};
const allowed =
  /^(auth\/(me|logout)|tasks(\/[0-9a-f-]+(\/(start|submit|approve|reject|reopen|cancel|comments|timeline))?)?|categories(\/[0-9a-f-]+)?|users|comments\/[0-9a-f-]+|events)$/i;
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const route = path.join("/");
  const supported =
    (route === "auth/login" && req.method === "POST") ||
    (route === "auth/me" && req.method === "GET") ||
    (route === "auth/logout" && req.method === "POST") ||
    (/^employees(?:\/(?:management|[0-9a-f-]+))?$/i.test(route) &&
      req.method === "GET") ||
    (route === "employees" && req.method === "POST") ||
    (route === "invitations" && ["GET", "POST"].includes(req.method)) ||
    (/^invitations\/[0-9a-f-]+$/i.test(route) && req.method === "GET") ||
    (/^invitations\/[0-9a-f-]+\/(resend|revoke)$/i.test(route) &&
      req.method === "POST") ||
    (["invitations/validate", "invitations/accept"].includes(route) &&
      req.method === "POST") ||
    (allowed.test(route) &&
      ["GET", "POST", "PATCH", "DELETE"].includes(req.method));
  if (!supported)
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || origin !== req.nextUrl.origin)
      return NextResponse.json({ message: "Invalid origin" }, { status: 403 });
  }
  if (route === "auth/login" && req.method === "POST") {
    const response = await fetch(`${base}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: await req.text(),
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok)
      return NextResponse.json(body, { status: response.status });
    const res = NextResponse.json(body.user);
    res.cookies.set("workboard_session", body.accessToken, opts);
    return res;
  }
  const jar = await cookies();
  const token = jar.get("workboard_session")?.value;
  if (route === "auth/logout" && req.method === "POST") {
    if (token)
      await fetch(`${base}/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      }).catch(() => undefined);
    const res = NextResponse.json({ ok: true });
    res.cookies.set("workboard_session", "", { ...opts, maxAge: 0 });
    return res;
  }
  if (["invitations/validate", "invitations/accept"].includes(route)) {
    const upstream = await fetch(`${base}/${route}`, {
      method: req.method,
      headers: { "content-type": "application/json" },
      body: await req.text(),
      cache: "no-store",
    });
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: {
        "content-type":
          upstream.headers.get("content-type") ?? "application/json",
      },
    });
  }
  if (!token)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const upstream = await fetch(`${base}/${route}${req.nextUrl.search}`, {
    method: req.method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(req.headers.get("content-type")
        ? { "content-type": req.headers.get("content-type")! }
        : {}),
    },
    ...(req.method === "GET" || req.method === "HEAD"
      ? {}
      : { body: await req.text() }),
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: {
      "content-type":
        upstream.headers.get("content-type") ?? "application/json",
    },
  });
}
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
