import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Première barrière : toutes les pages /admin (sauf la connexion) exigent une session valide.
// Chaque page/action revérifie aussi la session côté serveur (requireStaff).
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();
  const token = req.cookies.get("rdv_session")?.value;
  try {
    if (!token) throw new Error();
    await jwtVerify(token, new TextEncoder().encode(process.env.AUTH_SECRET ?? ""));
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
}

export const config = { matcher: ["/admin/:path*"] };
