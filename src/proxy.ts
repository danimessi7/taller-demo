import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Comprobación optimista: sin cookie de sesión, a la pantalla de entrada.
 * La comprobación real (sesión válida, usuario activo, rol) se hace en el
 * servidor en cada página y cada acción.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  if (!hasSession && pathname !== "/entrar") {
    const url = new URL("/entrar", request.url);
    if (pathname !== "/") url.searchParams.set("volver", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|logo|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
