import { NextResponse, type NextRequest } from "next/server";

const LOCALE_COOKIE = "vm_locale";
const LOCALES = ["en", "vi"] as const;

function resolveLocale(request: NextRequest): string {
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (cookie && (LOCALES as readonly string[]).includes(cookie)) return cookie;
  const header = request.headers.get("accept-language")?.toLowerCase() ?? "";
  return header.startsWith("vi") ? "vi" : "en";
}

/**
 * Keeps the `<html lang>` attribute in sync with the active locale and
 * forwards the locale to server components through a request header.
 */
export function middleware(request: NextRequest) {
  const locale = resolveLocale(request);
  const headers = new Headers(request.headers);
  headers.set("x-vm-locale", locale);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-vm-locale", locale);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/webhooks).*)"],
};
