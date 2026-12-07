"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AdminButton, adminButtonClass } from "@/components/admin/AdminButton";
import { IconCollapse, IconExpand } from "@/components/admin/AdminIcons";
import { AdminPage } from "@/components/admin/AdminPage";
import { GameWatcher, useRunningGames } from "@/components/admin/useLiveGame";
import { useSwarms } from "@/components/admin/useSwarms";
import { DEMO_SWARM_ID } from "@/lib/types";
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
  const swarms = useSwarms();
  const games = useRunningGames(swarms.status === "ready" ? swarms.swarms.map((s) => s.id) : null);
  const [picked, setPicked] = useState<string | null>(null);
  // The running game shows on its own: the one picked (several games at once), else the first one found.
  const live = games.list.find((g) => g.code === picked) ?? games.list[0] ?? null;
  const held = live?.swarmId ?? DEMO_SWARM_ID;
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
    <AdminPage title="Simulator" wide fill actions={<PublicLink />}>
      <div
        ref={stage}
        role={full ? "dialog" : undefined}
        aria-modal={full || undefined}
        aria-label={full ? "Simulator, full view" : undefined}
        className={cn(
          "flex min-h-0 flex-col overflow-hidden bg-surface-raised",
          full ? "fixed inset-0 z-50" : "flex-1 rounded-lg border border-line shadow-raised",
        )}
      >
        {/* The sim holds the channel of the swarm it shows; the others are only watched for a running game. */}
        {games.watch
          .filter((id) => id !== held)
          .map((id) => (
            <GameWatcher key={id} swarmId={id} onGames={games.report} />
          ))}
        <SimDemo toolbarExtra={toggle} live={live} games={games.list} onPick={setPicked} onGames={games.report} />
      </div>
    </AdminPage>
  );
}

/** The public sim (/sim): anyone with the link watches, no PIN. Open it, or copy the link to share it. */
function PublicLink() {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  function copy() {
    navigator.clipboard
      .writeText(new URL("/sim", window.location.origin).toString())
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  }

  return (
    <>
      <AdminButton size="sm" variant="ghost" onClick={copy}>
        <span aria-live="polite">{copied ? "Link copied" : "Copy public link"}</span>
      </AdminButton>
      <Link href="/sim" target="_blank" rel="noopener" className={adminButtonClass({ size: "sm" })}>
        Open public view
      </Link>
    </>
  );
}
