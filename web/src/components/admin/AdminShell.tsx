"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { useAdminSession } from "./AdminSession";
import { BRIDGE_LABEL, useBridgeMonitor } from "./BridgeMonitor";
import { IconClose, IconCube, IconDashboard, IconLogs, IconMenu, IconSignOut, IconSwarm, IconWords } from "./AdminIcons";
import { useSwarms } from "./useSwarms";

/*
 * The frame of every admin page (light skin): a white sidebar with the
 * signed-in admin and the navigation in groups, a white top bar with the
 * system status, and the grey page under it. On a phone the sidebar is a
 * drawer behind the menu button. Main scrolls on its own, so the sim can fill it.
 */

type NavItem = { href: string; label: string; icon: ReactNode; exact?: boolean };
type NavGroup = { title: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    title: "Navigation",
    items: [
      { href: "/admin", label: "Overview", exact: true, icon: <IconDashboard /> },
      { href: "/admin/swarms", label: "Swarms", icon: <IconSwarm /> },
      { href: "/admin/words", label: "Words", icon: <IconWords /> },
      { href: "/admin/logs", label: "Logs", icon: <IconLogs /> },
    ],
  },
  {
    title: "Flight",
    items: [{ href: "/admin/sim", label: "Simulator", icon: <IconCube /> }],
  },
];

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // A new page closes the drawer.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    if (!drawerOpen) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawerOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#admin-main"
        className="sr-only z-50 rounded-md bg-primary-ui px-3 py-2 text-ui text-on-primary-ui focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-[272px] shrink-0 flex-col border-r border-dashed border-line-strong/50 bg-surface-raised lg:flex">
        <Sidebar pathname={pathname} />
      </aside>

      {/* Phone and tablet: the same sidebar as a drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-ink/40"
          />
          <aside
            id={drawerId}
            aria-label="Menu"
            className="relative flex h-full w-[min(18rem,85vw)] flex-col bg-surface-raised shadow-raised"
          >
            <button
              ref={closeButton}
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                menuButton.current?.focus();
              }}
              className="absolute top-4 right-3 grid size-10 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <IconClose />
              <span className="sr-only">Close menu</span>
            </button>
            <Sidebar pathname={pathname} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-raised px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={menuButton}
              type="button"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              onClick={() => setDrawerOpen(true)}
              className="grid size-10 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden"
            >
              <IconMenu />
              <span className="sr-only">Open menu</span>
            </button>
            <span className="lg:hidden">
              <Logo />
            </span>
          </div>
          <SystemChips />
        </header>

        <main id="admin-main" className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-surface">
          {children}
        </main>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <Link href="/admin" className="flex items-center gap-2 rounded-md">
      <span className="text-[22px] leading-7 font-bold tracking-tight whitespace-nowrap text-primary-ui">Drone Draw</span>
      {/* Below sm the top bar is full: the sidebar (in the drawer) still shows it. */}
      <span className="max-sm:hidden rounded-pill bg-success-soft px-2 py-0.5 text-mono-sm font-semibold text-success">admin</span>
    </Link>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  const { signOut } = useAdminSession();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-[68px] shrink-0 items-center px-6">
        <Logo />
      </div>

      <div className="mx-4 mt-2 flex items-center gap-3 rounded-lg border border-line bg-surface-sunken p-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary-ui text-ui font-semibold text-on-primary-ui">
          AD
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-ui font-semibold text-ink">Admin</span>
          <span className="truncate text-ui-sm text-ink-muted">Signed in with PIN</span>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="grid size-9 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-surface-raised hover:text-danger"
        >
          <IconSignOut />
          <span className="sr-only">Sign out</span>
        </button>
      </div>

      <nav aria-label="Admin" className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {NAV.map((group) => (
          <div key={group.title} className="flex flex-col gap-1 pb-4">
            <h2 className="px-3 pt-2 pb-1 text-mono-sm font-semibold tracking-wide text-ink-muted uppercase">{group.title}</h2>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center gap-3 rounded-md px-3 text-ui transition-colors duration-150 ease-standard motion-reduce:transition-none",
                        active
                          ? "bg-primary-ui/10 font-semibold text-primary-ui"
                          : "text-ink-muted hover:bg-surface-hover hover:text-ink",
                      )}
                    >
                      {item.icon}
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line p-4">
        <SystemStatusList />
      </div>
    </div>
  );
}

function useSystemStatus() {
  const monitor = useBridgeMonitor();
  const swarms = useSwarms();
  const withBridge = swarms.status === "ready" ? swarms.swarms.filter((s) => s.bridge_id !== null) : [];
  let bridge: { tone: "live" | "neutral" | "warning"; label: string };
  if (!monitor.realtime) bridge = BRIDGE_LABEL.offline;
  else if (monitor.anyConnected) bridge = BRIDGE_LABEL.connected;
  else if (withBridge.some((s) => monitor.bridge(s.id).status === "no_drone")) bridge = BRIDGE_LABEL.no_drone;
  else if (swarms.status === "ready" && withBridge.length === 0) bridge = { tone: "neutral", label: "No swarm uses a bridge" };
  else bridge = BRIDGE_LABEL.waiting;
  const mock = swarms.status === "ready" && swarms.source === "mock";
  return { live: monitor.anyConnected, bridge, mock };
}

const CHIP_TONE = {
  live: "border-success/30 bg-success-soft text-success",
  neutral: "border-line bg-surface-sunken text-ink-muted",
  warning: "border-warning/30 bg-warning-soft text-warning",
  primary: "border-primary-ui/20 bg-primary-ui/10 text-primary-ui",
};

function Chip({ tone, label, value }: { tone: keyof typeof CHIP_TONE; label: string; value: ReactNode }) {
  return (
    <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-ui-sm whitespace-nowrap", CHIP_TONE[tone])}>
      <span aria-hidden className="size-1.5 rounded-pill bg-current" />
      <span className="sr-only">{label}: </span>
      {value}
    </span>
  );
}

/** The status in the top bar: environment and bridge in words. */
function SystemChips() {
  const status = useSystemStatus();
  return (
    <div className="flex min-w-0 items-center gap-2" role="status" aria-label="System status">
      {status.mock && <Chip tone="warning" label="Data" value={<>Mock<span className="max-sm:sr-only"> data</span></>} />}
      <span className="hidden sm:inline-flex">
        <Chip tone={status.bridge.tone} label="Bridge" value={status.bridge.label} />
      </span>
      <Chip tone={status.live ? "live" : "primary"} label="Environment" value={status.live ? "Live" : "Sim"} />
    </div>
  );
}

/** The same status as a list, at the bottom of the sidebar. */
function SystemStatusList() {
  const status = useSystemStatus();
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-ui-sm">
      <dt className="text-ink-muted">Environment</dt>
      <dd className="justify-self-end font-medium text-ink">{status.live ? "Live" : "Sim"}</dd>
      <dt className="text-ink-muted">Bridge</dt>
      <dd className="justify-self-end text-right font-medium text-ink">{status.bridge.label}</dd>
    </dl>
  );
}
