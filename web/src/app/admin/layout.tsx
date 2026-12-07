import type { ReactNode } from "react";
import { adminFonts } from "@/components/admin/fonts";

/**
 * Everything under /admin uses the admin theme (the first Drone Games design
 * system), not the Arcade style of the game: agreed in the team.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-theme="admin" className={`${adminFonts} flex min-h-dvh flex-col bg-surface text-ink`}>
      {children}
    </div>
  );
}
