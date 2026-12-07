"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { ensureSession, refreshSession, SUPABASE_CONFIGURED } from "@/lib/supabase";
import { AdminButton } from "./AdminButton";
import { Field, TextInput } from "./AdminField";

/*
 * The admin PIN session. The check itself is on the server: admin/layout.tsx
 * calls isAdmin() (app/api/admin/auth.ts) and renders the PIN screen instead
 * of the pages without a valid cookie. This file has the client side: the PIN
 * screen (POST /api/admin/session, then router.refresh()) and sign out (DELETE).
 *
 * Realtime and drone_logs check the browser's own (anonymous) Supabase user, not the cookie: once signed in,
 * PUT /api/admin/session marks that user as admin and the admin renders after its token is refreshed, so
 * every channel joins as admin (supabase/migrations/0004_lockdown.sql).
 */

/** Headers with this browser's Supabase token, so the server knows which Supabase user to change. */
async function supabaseAuthHeaders(): Promise<Record<string, string>> {
  if (!SUPABASE_CONFIGURED) return {};
  const session = await ensureSession();
  return { Authorization: `Bearer ${session.access_token}` };
}

/** Makes this browser's Supabase user an admin for Realtime (PUT), then takes a token that says so. */
async function elevateSupabaseUser(): Promise<void> {
  const response = await fetch("/api/admin/session", { method: "PUT", headers: await supabaseAuthHeaders() });
  if (!response.ok) throw new Error(`PUT /api/admin/session answered HTTP ${response.status}`);
  await refreshSession();
}

type AdminSessionValue = {
  /** DELETE the session cookie; the server then shows the PIN screen again. */
  signOut: () => Promise<void>;
  /** The server answered 401: the session ran out. Reloads, so the PIN screen comes back. */
  expire: () => void;
};

const SessionContext = createContext<AdminSessionValue | null>(null);

const OUTSIDE: AdminSessionValue = { signOut: async () => {}, expire: () => {} };

export function useAdminSession(): AdminSessionValue {
  return use(SessionContext) ?? OUTSIDE;
}

/** Wraps the signed-in admin (rendered by the layout only after isAdmin()). */
export function AdminSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [realtimeReady, setRealtimeReady] = useState(!SUPABASE_CONFIGURED);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) return;
    let cancelled = false;
    elevateSupabaseUser()
      .catch((error) => {
        // Still show the admin: reading works, only sending on channels and writing logs will be refused.
        console.warn("Admin rights for Realtime failed (anonymous sign-ins on? SUPABASE_SERVICE_ROLE_KEY set?)", error);
      })
      .finally(() => !cancelled && setRealtimeReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    const headers = await supabaseAuthHeaders().catch((): Record<string, string> => ({}));
    await fetch("/api/admin/session", { method: "DELETE", headers }).catch(() => null);
    if (SUPABASE_CONFIGURED) await refreshSession().catch(() => null);
    router.refresh();
  }, [router]);

  const expire = useCallback(() => router.refresh(), [router]);

  const value = useMemo(() => ({ signOut, expire }), [signOut, expire]);
  if (!realtimeReady) return <AdminSessionCheck />;
  return <SessionContext value={value}>{children}</SessionContext>;
}

const answerSchema = z.object({ ok: z.boolean(), message: z.string().optional() });

/** The PIN screen: shown by the layout instead of the admin when there is no valid session. */
export function AdminLogin() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (pin.trim() === "") {
      setError("Enter the admin PIN.");
      input.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const parsed = answerSchema.safeParse(await response.json().catch(() => null));
      const body = parsed.success ? parsed.data : null;
      if (response.ok && body?.ok) {
        // The cookie is set: the server renders the admin now.
        router.refresh();
        return;
      }
      // 401 (wrong PIN), 503 (no ADMIN_PIN) and 400 come with a message that can be shown as is.
      setError(body?.message ?? `Sign in failed (HTTP ${response.status}).`);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setPending(false);
    setPin("");
    input.current?.focus();
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="text-ui-sm text-ink-muted">Drone Draw Admin</p>
          <h1 className="text-[20px] leading-7 font-semibold tracking-tight">Sign in</h1>
          <p className="text-ui text-ink-muted">Enter the admin PIN to manage swarms, drones and logs.</p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-md border border-line bg-surface-raised p-5">
          <Field label="Admin PIN" error={error} hint="Set as ADMIN_PIN on the server.">
            {(field) => (
              <TextInput
                {...field}
                ref={input}
                type="password"
                name="pin"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={64}
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                className="font-mono tracking-widest"
              />
            )}
          </Field>
          <AdminButton type="submit" variant="primary" block disabled={pending}>
            {pending ? "Checking PIN…" : "Sign in"}
          </AdminButton>
        </form>
      </div>
    </main>
  );
}

/** While the server checks the cookie (the Suspense fallback of the layout). */
export function AdminSessionCheck() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center p-6 text-ui text-ink-muted">
      Checking your admin session…
    </div>
  );
}

