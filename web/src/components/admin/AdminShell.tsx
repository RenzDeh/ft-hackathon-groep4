"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { StatusText } from "./AdminPage";
import { useAdminSession } from "./AdminSession";
import { BRIDGE_LABEL, useBridgeMonitor } from "./BridgeMonitor";
import { useSwarms } from "./useSwarms";

/*
 * The frame of every admin page: a sidebar on desktop, a top bar with a menu
 * on mobile. Main scrolls on its own, so the sim can fill it.
 */

type NavItem = { href: string; label: string; icon: ReactNode; exact?: boolean };

const icon = "size-4 shrink-0";
const NAV: NavItem[] = [
  {
    href: "/admin",
    label: "Overview",
    exact: true,
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={icon} aria-hidden>
        <rect x="2" y="2" width="5" height="5" rx="1" />
        <rect x="9" y="2" width="5" height="5" rx="1" />
        <rect x="2" y="9" width="5" height="5" rx="1" />
        <rect x="9" y="9" width="5" height="5" rx="1" />
      </svg>
    ),
  },
  {
    href: "/admin/swarms",
    label: "Swarms",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={icon} aria-hidden>
        <circle cx="4" cy="4" r="1.5" />
        <circle cx="12" cy="4" r="1.5" />
        <circle cx="8" cy="8" r="1.5" />
        <circle cx="4" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
      </svg>
    ),
  },
  {
    href: "/admin/logs",
    label: "Logs",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={icon} aria-hidden>
        <path d="M2.5 4h11M2.5 8h11M2.5 12h7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: "/admin/sim",
    label: "Simulator",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className={icon} aria-hidden>
        <path d="M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9L8 1.75Z" strokeLinejoin="round" />
        <path d="M2.5 4.9 8 8l5.5-3.1M8 8v6.25" strokeLinejoin="round" />
      </svg>
    ),
  },
];

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);

  // A new page closes the mobile menu.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden lg:flex-row">
      <a
        href="#admin-main"
        className="sr-only z-50 rounded-sm bg-primary-ui px-3 py-2 text-ui text-on-primary-ui focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface-sunken lg:flex">
        <Brand />
        <Nav pathname={pathname} />
        <SystemStatus />
      </aside>

      {/* Mobile top bar */}
      <div className="relative z-30 shrink-0 border-b border-line bg-surface-sunken lg:hidden">
        <div className="flex h-12 items-center justify-between gap-3 pr-2">
          <Brand />
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen(!menuOpen)}
            className="inline-flex h-10 items-center gap-2 rounded-sm px-3 text-ui text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4" aria-hidden>
              {menuOpen ? (
                <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
              ) : (
                <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" strokeLinecap="round" />
              )}
            </svg>
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        <div
          id={menuId}
          hidden={!menuOpen}
          className="absolute inset-x-0 top-full border-b border-line bg-surface-sunken shadow-raised"
        >
          <Nav pathname={pathname} />
          <SystemStatus />
        </div>
      </div>

      <main id="admin-main" className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-surface">
        {children}
      </main>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex h-12 shrink-0 items-center gap-2.5 px-4 text-ui font-semibold text-ink">
      <span aria-hidden className="grid size-6 place-items-center rounded-sm border border-line-strong bg-surface-raised">
        <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
          <circle cx="4" cy="4" r="1.6" />
          <circle cx="12" cy="4" r="1.6" />
          <circle cx="8" cy="8.5" r="1.6" />
          <circle cx="4" cy="12.5" r="1.6" />
          <circle cx="12" cy="12.5" r="1.6" />
        </svg>
      </span>
      Drone Draw
      <span className="rounded-xs border border-line px-1.5 text-mono-sm font-normal text-ink-muted">Admin</span>
    </Link>
  );
}

function Nav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Admin" className="flex-1 px-2 py-3">
      <ul className="flex flex-col gap-0.5">
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-sm px-2.5 text-ui transition-colors duration-150 ease-standard motion-reduce:transition-none lg:h-8",
                  active ? "bg-surface-hover font-medium text-ink" : "text-ink-muted hover:bg-surface-hover hover:text-ink",
                )}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Environment and bridge in words, and sign out. */
function SystemStatus() {
  const { signOut } = useAdminSession();
  const monitor = useBridgeMonitor();
  const swarms = useSwarms();

  const withBridge = swarms.status === "ready" ? swarms.swarms.filter((s) => s.bridge_id !== null) : [];
  let bridge: { tone: "live" | "neutral" | "warning"; label: string };
  if (!monitor.realtime) bridge = BRIDGE_LABEL.offline;
  else if (monitor.anyConnected) bridge = BRIDGE_LABEL.connected;
  else if (swarms.status === "ready" && withBridge.length === 0) bridge = { tone: "neutral", label: "No swarm uses a bridge" };
  else bridge = BRIDGE_LABEL.waiting;

  return (
    <div className="flex flex-col gap-3 border-t border-line px-4 py-3">
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-ui-sm">
        <dt className="text-ink-muted">Environment</dt>
        <dd className="justify-self-end">
          {monitor.anyConnected ? <StatusText tone="live">Live</StatusText> : <StatusText tone="accent">Sim</StatusText>}
        </dd>
        <dt className="text-ink-muted">Bridge</dt>
        <dd className="min-w-0 justify-self-end text-right">
          <StatusText tone={bridge.tone}>{bridge.label}</StatusText>
        </dd>
        {swarms.status === "ready" && swarms.source === "mock" && (
          <>
            <dt className="text-ink-muted">Data</dt>
            <dd className="justify-self-end">
              <StatusText tone="warning">Mock data</StatusText>
            </dd>
          </>
        )}
      </dl>
      <button
        type="button"
        onClick={() => void signOut()}
        className="flex h-10 items-center justify-between rounded-sm px-2 -mx-2 text-ui text-ink-muted hover:bg-surface-hover hover:text-ink lg:h-8"
      >
        Sign out
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4" aria-hidden>
          <path d="M6 3H3.5v10H6M10 5l3 3-3 3M13 8H6.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
