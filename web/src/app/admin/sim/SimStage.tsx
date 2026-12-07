"use client";

import { useEffect, useRef, useState } from "react";
import { AdminButton } from "@/components/admin/AdminButton";
import { IconCollapse, IconExpand } from "@/components/admin/AdminIcons";
import { AdminPage } from "@/components/admin/AdminPage";
import { cn } from "@/components/ui/cn";
import { SimDemo } from "./SimDemo";

/**
 * The simulator as a card on the admin page, or over the whole browser window
 * (Full view) with its toolbar, demo menu, operator tab and emergency stop.
 * Only the box changes, the sim itself stays mounted: drones keep flying.
 * Not the Fullscreen API: the browser's own bars stay.
 */
export function SimStage() {
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // An open panel (settings, demo round, operator) closes first; the next Escape leaves full view.
      if (stage.current?.querySelector('[aria-expanded="true"]')) return;
      setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const toggle = (
    <AdminButton
      variant={full ? "secondary" : "ghost"}
      size="sm"
      aria-pressed={full}
      aria-keyshortcuts={full ? "Escape" : undefined}
      onClick={() => setFull(!full)}
    >
      {full ? <IconCollapse className="size-4" /> : <IconExpand className="size-4" />}
      {full ? "Exit full view" : "Full view"}
    </AdminButton>
  );

  return (
    <AdminPage title="Simulator" wide fill>
      <div
        ref={stage}
        role={full ? "dialog" : undefined}
        aria-modal={full || undefined}
        aria-label={full ? "Simulator, full view" : undefined}
        className={cn(
          "flex min-h-0 flex-col overflow-hidden bg-surface-raised",
          full
            ? "fixed inset-0 z-50"
            : "flex-1 rounded-lg border border-line shadow-raised",
        )}
      >
        <SimDemo toolbarExtra={toggle} />
      </div>
    </AdminPage>
  );
}
