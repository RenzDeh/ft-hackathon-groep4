import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_COOKIE, ADMIN_SESSION_SECONDS, checkPin, createSessionToken, isAdmin, isPinConfigured } from "../auth";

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

export async function DELETE() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
  return Response.json({ ok: true, admin: false });
}
