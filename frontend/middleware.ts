import { NextRequest, NextResponse } from "next/server";

const JWT_SIGNING_KEY =
  process.env.JWT_SIGNING_KEY ||
  "dev-only-shopsphere-insecure-secret-key-change-in-production-9d5db18e";

interface JwtPayload {
  user_id?: number;
  role?: "customer" | "seller";
  email_verified?: boolean;
  exp?: number;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad =
    normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyJwtCookie(
  token: string | undefined
): Promise<JwtPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  try {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(JWT_SIGNING_KEY);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signedContent = encoder.encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToUint8Array(signatureB64);

    const isValid = await crypto.subtle.verify(
      "HMAC",
      cryptoKey,
      signature.buffer as ArrayBuffer,
      signedContent
    );
    if (!isValid) return null;

    const decodedJson = new TextDecoder().decode(
      base64UrlToUint8Array(payloadB64)
    );
    const payload = JSON.parse(decodedJson) as JwtPayload;
    if (!payload.exp || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

const BACKEND_INTERNAL_URL = (
  process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const NO_STORE_PREFIXES = [
  "/customer",
  "/seller",
  "/verify-email",
  "/login",
  "/forbidden",
];

function applyNoStoreHeaders(
  response: NextResponse,
  pathname: string
): NextResponse {
  const needsNoStore = NO_STORE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (needsNoStore) {
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
  }
  return response;
}

async function verifyServerSession(request: NextRequest): Promise<boolean> {
  const cookieHeader = request.headers.get("cookie") || "";
  if (!cookieHeader) return false;
  try {
    const res = await fetch(`${BACKEND_INTERNAL_URL}/api/auth/session/?scope=nav`, {
      method: "GET",
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as {
      session_active?: boolean;
    } | null;
    return Boolean(data?.session_active);
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = await resolveAuthMiddleware(request);
  const isProtected =
    pathname.startsWith("/customer") || pathname.startsWith("/seller");

  if (isProtected && response.status === 200) {
    const sessionOk = await verifyServerSession(request);
    if (!sessionOk) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("expired", "1");
      loginUrl.searchParams.set("next", pathname);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.cookies.delete("access_token");
      redirectResponse.cookies.delete("refresh_token");
      redirectResponse.cookies.delete("sessionid");
      return applyNoStoreHeaders(redirectResponse, pathname);
    }
  }

  return applyNoStoreHeaders(response, pathname);
}

async function resolveAuthMiddleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isCustomerRoute = pathname.startsWith("/customer");
  const isSellerRoute = pathname.startsWith("/seller");

  const accessCookie = request.cookies.get("access_token")?.value;
  const refreshCookie = request.cookies.get("refresh_token")?.value;

  const session =
    (await verifyJwtCookie(accessCookie)) ||
    (await verifyJwtCookie(refreshCookie));

  if (session && session.email_verified === false && pathname !== "/verify-email") {
    return NextResponse.redirect(new URL("/verify-email", request.url));
  }

  if (!isCustomerRoute && !isSellerRoute) {
    return NextResponse.next();
  }

  if (!session || !session.role) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    if (accessCookie || refreshCookie) {
      loginUrl.searchParams.set("expired", "1");
    }
    const response = NextResponse.redirect(loginUrl);
    if (accessCookie || refreshCookie) {
      response.cookies.delete("access_token");
      response.cookies.delete("refresh_token");
    }
    return response;
  }

  if (isCustomerRoute && session.role !== "customer") {
    const forbiddenUrl = new URL("/forbidden", request.url);
    forbiddenUrl.searchParams.set("attempted", "customer");
    forbiddenUrl.searchParams.set("role", session.role);
    return NextResponse.redirect(forbiddenUrl);
  }

  if (isSellerRoute && session.role !== "seller") {
    const forbiddenUrl = new URL("/forbidden", request.url);
    forbiddenUrl.searchParams.set("attempted", "seller");
    forbiddenUrl.searchParams.set("role", session.role);
    return NextResponse.redirect(forbiddenUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/customer/:path*",
    "/seller/:path*",
    "/verify-email",
    "/support",
    "/login",
    "/register",
    "/forbidden",
  ],
};
