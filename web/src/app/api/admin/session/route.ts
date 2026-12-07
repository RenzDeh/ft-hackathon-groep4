import { cookies } from "next/headers";
import { z } from "zod";
import { setAdminUntil, supabaseService, userFromRequest } from "@/lib/supabaseServer";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_SECONDS,
  adminSessionExpires,
  checkPin,
  createSessionToken,
  isAdmin,
  isPinConfigured,
  unauthorized,
} from "../auth";

const WRONG_PIN_DELAY_MS = 1000;

const loginSchema = z.object({ pin: z.string().min(1).max(64) });

export async function GET() {
  return Response.json({ ok: true, admin: await isAdmin() });
}

export async function POST(request: Request) {
  if (!isPinConfigured()) {
    return Response.json({ ok: false, message: "The admin PIN is not set up on the server" }, { status: 503 });
  }
  const input = loginSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ ok: false, message: "Enter a PIN" }, { status: 400 });

  if (!checkPin(input.data.pin)) {
    await new Promise((resolve) => setTimeout(resolve, WRONG_PIN_DELAY_MS));
    return Response.json({ ok: false, message: "Wrong PIN, try again" }, { status: 401 });
  }

  const token = createSessionToken();
  if (!token) return Response.json({ ok: false, message: "The admin PIN is not set up on the server" }, { status: 503 });

  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_SECONDS,
  });
  return Response.json({ ok: true, admin: true });
}

/**
 * Makes the browser's (anonymous) Supabase user an admin for Realtime and drone_logs, until the PIN
 * session ends: app_metadata.admin_until, read by is_admin() in supabase/migrations/0004_lockdown.sql.
 * Needs the admin cookie and `Authorization: Bearer <access token>`; the browser then refreshes its token.
 */
export async function PUT(request: Request) {
  const expires = await adminSessionExpires();
  if (expires === null) return unauthorized();
  if (!supabaseService()) {
    return Response.json({ ok: false, message: "The server is missing SUPABASE_SERVICE_ROLE_KEY" }, { status: 503 });
  }
  const user = await userFromRequest(request);
  if (!user) return Response.json({ ok: false, message: "Sign in to Supabase first" }, { status: 401 });
  if (!(await setAdminUntil(user.id, expires))) {
    return Response.json({ ok: false, message: "Could not mark this browser as admin" }, { status: 502 });
  }
  return Response.json({ ok: true, admin: true, until: expires });
}

export async function DELETE(request: Request) {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
  // Also take the admin rights off this browser's Supabase user (Realtime), when it sent its token.
  const user = await userFromRequest(request);
  if (user) await setAdminUntil(user.id, null);
  return Response.json({ ok: true, admin: false });
}
