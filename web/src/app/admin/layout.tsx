import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { isAdmin } from "@/app/api/admin/auth";
import { AdminLogin, AdminSession, AdminSessionCheck } from "@/components/admin/AdminSession";
import { AdminShell } from "@/components/admin/AdminShell";
import { BridgeMonitor } from "@/components/admin/BridgeMonitor";
import { adminFonts, adminPageFonts } from "@/components/admin/fonts";
import { SwarmsProvider } from "@/components/admin/useSwarms";

/**
 * The admin sits behind the PIN session (a cookie read on every request), so a
 * navigation into it never renders from a static shell: no instant validation.
 */
export const instant = false;

export const metadata: Metadata = {
  title: { template: "%s · Admin · Drone Draw", default: "Admin · Drone Draw" },
};

/**
 * Everything under /admin uses the admin theme, not the Arcade style of the
 * game. The session is checked on the server (isAdmin reads the cookie, so it
 * sits inside Suspense with cacheComponents): without it, the PIN screen
 * shows instead of the pages.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-theme="admin"
      data-skin="light"
      className={`${adminFonts} ${adminPageFonts} fixed inset-0 z-20 flex flex-col bg-surface text-ui text-ink antialiased`}
    >
      <Suspense fallback={<AdminSessionCheck />}>
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </div>
  );
}

async function AdminGate({ children }: { children: ReactNode }) {
  // isAdmin compares the cookie's expiry with the current time: a request-time read, never in the static shell.
  await io();
  if (!(await isAdmin())) return <AdminLogin />;
  return (
    <AdminSession>
      <SwarmsProvider>
        <BridgeMonitor>
          <AdminShell>{children}</AdminShell>
        </BridgeMonitor>
      </SwarmsProvider>
    </AdminSession>
  );
}
