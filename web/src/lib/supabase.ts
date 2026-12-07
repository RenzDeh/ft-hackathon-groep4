import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let session: Promise<Session> | null = null;

/** Without these the app runs without Realtime or the database (see web/.env.example). The one place that checks. */
export const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** Browser client (anon key). Reads the database; Realtime and writes need ensureSession() first. */
export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ontbreken (zie web/.env.example)");
  }
  client = createClient(url, key, { realtime: { params: { eventsPerSecond: 30 } } });
  return client;
}

async function signIn(): Promise<Session> {
  const auth = supabase().auth;
  const current = await auth.getSession();
  let found = current.data.session;
  if (!found) {
    const { data, error } = await auth.signInAnonymously();
    if (error || !data.session) {
      console.error(
        "Supabase anonymous sign-in failed: turn on Authentication > Sign In / Providers > Allow anonymous sign-ins",
        error?.message,
      );
      throw error ?? new Error("No session after anonymous sign-in");
    }
    found = data.session;
  }
  // Private Realtime channels check the user's token, not the anon key.
  await supabase().realtime.setAuth(found.access_token);
  return found;
}

/**
 * A signed-in (anonymous) Supabase user for this browser, shared by all its tabs (localStorage).
 * Private Realtime channels, claim_game/join_game and drone_logs inserts need it. One sign-in per browser.
 */
export function ensureSession(): Promise<Session> {
  if (!session) {
    session = signIn().catch((error) => {
      session = null; // try again next time
      throw error;
    });
  }
  return session;
}

/** After the server changed this user's app_metadata (admin PIN): a fresh token that carries it. */
export async function refreshSession(): Promise<Session> {
  const { data, error } = await supabase().auth.refreshSession();
  if (error || !data.session) throw error ?? new Error("No session after refresh");
  await supabase().realtime.setAuth(data.session.access_token);
  session = Promise.resolve(data.session);
  return data.session;
}
