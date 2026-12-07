import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

/*
 * Server only: the service_role key bypasses RLS. The anon key in the browser may only read
 * (supabase/migrations/0004_lockdown.sql), so every write of the admin goes through the API routes with this client.
 */

let client: SupabaseClient | null = null;

/** Null when SUPABASE_SERVICE_ROLE_KEY is not set (see web/.env.example). */
export function supabaseService(): SupabaseClient | null {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function missingServiceKey() {
  return Response.json(
    { ok: false, message: "The server is missing SUPABASE_SERVICE_ROLE_KEY", errors: [] },
    { status: 503 },
  );
}

/** The Supabase user of the browser that sent `Authorization: Bearer <access token>`, or null. */
export async function userFromRequest(request: Request): Promise<User | null> {
  const db = supabaseService();
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!db || !token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error ? null : data.user;
}

/** Marks the user as admin until `expiresMs` (Realtime policies read app_metadata.admin_until); null clears it. */
export async function setAdminUntil(userId: string, expiresMs: number | null): Promise<boolean> {
  const db = supabaseService();
  if (!db) return false;
  const adminUntil = expiresMs === null ? null : Math.floor(expiresMs / 1000);
  const { error } = await db.auth.admin.updateUserById(userId, { app_metadata: { admin_until: adminUntil } });
  return !error;
}
