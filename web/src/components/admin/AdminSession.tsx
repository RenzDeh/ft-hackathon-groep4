"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { AdminButton } from "./AdminButton";
import { Field, TextInput } from "./AdminField";

/*
 * The admin PIN session. The check itself is on the server: admin/layout.tsx
 * calls isAdmin() (app/api/admin/auth.ts) and renders the PIN screen instead
 * of the pages without a valid cookie. This file has the client side: the PIN
 * screen (POST /api/admin/session, then router.refresh()) and sign out (DELETE).
 */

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

  const signOut = useCallback(async () => {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => null);
    router.refresh();
  }, [router]);

  const expire = useCallback(() => router.refresh(), [router]);

  const value = useMemo(() => ({ signOut, expire }), [signOut, expire]);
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

