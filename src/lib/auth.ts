import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "rdv_session";
const MAX_AGE = 60 * 60 * 12; // 12 h

export interface Session {
  userId: string;
  name: string;
  role: "ADMIN" | "STAFF";
}

const key = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET doit faire au moins 32 caractères");
  return new TextEncoder().encode(s);
};

export async function signSession(s: Session) {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return { userId: String(payload.userId), name: String(payload.name), role: payload.role as Session["role"] };
  } catch {
    return null;
  }
}

export async function createSession(s: Session) {
  (await cookies()).set(SESSION_COOKIE, await signSession(s), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession() {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** À appeler en tête de chaque page / action admin. */
export async function requireStaff(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return s;
}

export async function requireAdmin(): Promise<Session> {
  const s = await requireStaff();
  if (s.role !== "ADMIN") redirect("/admin");
  return s;
}
