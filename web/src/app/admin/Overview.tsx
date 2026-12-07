"use client";

import Link from "next/link";
import { useMemo } from "react";
import { adminButtonClass } from "@/components/admin/AdminButton";
import { IconCube, IconDrone, IconPlus, IconSignal, IconSwarm } from "@/components/admin/AdminIcons";
import { AdminPage, Card, KpiCard, KpiGrid, StatusText } from "@/components/admin/AdminPage";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/AdminTable";
import { EmptyState, ErrorState, LoadingState } from "@/components/admin/AdminStates";
import { ago, batteryFraction, BRIDGE_LABEL, useBridgeMonitor } from "@/components/admin/BridgeMonitor";
import { DroneLogList } from "@/components/admin/DroneLogList";
import { SUPABASE_CONFIGURED, useDroneLogs } from "@/components/admin/useDroneLogs";
import { countDrones, useSwarms } from "@/components/admin/useSwarms";
import { mockDroneLogs } from "@/lib/mocks";

const ALERT_LEVELS = ["warn", "error"] as const;

export function Overview() {
  const swarms = useSwarms();
  const monitor = useBridgeMonitor();
  const alerts = useDroneLogs(null, { allSwarms: true, levels: [...ALERT_LEVELS], limit: 8 });

  const list = useMemo(() => (swarms.status === "ready" ? swarms.swarms : []), [swarms]);
  const names = useMemo(() => new Map(list.flatMap((s) => s.drones.map((d) => [d.id, d.name] as const))), [list]);
  const swarmNames = useMemo(() => new Map(list.map((s) => [s.id, s.name])), [list]);
  const totals = list.reduce(
    (sum, s) => {
      const c = countDrones(s);
      return { total: sum.total + c.total, real: sum.real + c.real, virtual: sum.virtual + c.virtual };
    },
    { total: 0, real: 0, virtual: 0 },
  );
  const withBridge = list.filter((s) => s.bridge_id !== null);
  const connected = withBridge.filter((s) => monitor.bridge(s.id).status === "connected").length;

  const alertLogs = SUPABASE_CONFIGURED ? alerts.logs : mockDroneLogs.filter((l) => l.level !== "info");
  const ready = swarms.status === "ready";
  const dash = <span className="text-ink-muted">—</span>;

  let bridgeDetail;
  if (!monitor.realtime) bridgeDetail = <StatusText>Realtime not configured</StatusText>;
  else if (swarms.status === "error") bridgeDetail = "Unknown, swarms did not load";
  else if (!ready) bridgeDetail = "Loading…";
  else if (withBridge.length === 0) bridgeDetail = "No swarm uses a bridge";
  else if (connected > 0) bridgeDetail = <StatusText tone="live">Telemetry coming in</StatusText>;
  else if (withBridge.some((s) => monitor.bridge(s.id).status === "no_drone"))
    bridgeDetail = <StatusText tone="warning">Bridge on, drone offline</StatusText>;
  else bridgeDetail = <StatusText>No bridge connected</StatusText>;

  return (
    <AdminPage
      title="Overview"
      crumbs={[]}
      meta={ready && swarms.source === "mock" && <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>}
    >
      <section
        aria-labelledby="overview-hero"
        className="relative isolate overflow-hidden rounded-lg bg-primary-ui px-6 py-8 text-on-primary-ui shadow-raised sm:px-10 sm:py-10"
      >
        {/* Decoration only: soft circles, like drones in the sky. */}
        <span aria-hidden className="absolute -top-24 -right-16 -z-10 size-80 rounded-pill bg-white/10" />
        <span aria-hidden className="absolute -right-40 -bottom-40 -z-10 size-[28rem] rounded-pill bg-white/10" />
        <span aria-hidden className="absolute top-10 right-1/3 -z-10 size-24 rounded-pill bg-white/5" />
        <div className="flex max-w-xl flex-col gap-3">
          <h2 id="overview-hero" className="text-[26px] leading-8 font-bold tracking-tight sm:text-[30px] sm:leading-9">
            Drone swarm control
          </h2>
          <p className="text-ui text-white/85">
            Build swarms from a CSV, watch the bridge and the real drone, and follow every event in the logs. Real drones
            run as a dry run: they connect, they never fly.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/admin/swarms/new"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 text-ui font-semibold text-primary-ui hover:bg-white/90"
            >
              <IconPlus className="size-4" />
              New swarm
            </Link>
            <Link
              href="/admin/sim"
              className="inline-flex h-10 items-center rounded-md border border-white/60 px-4 text-ui font-medium text-white hover:bg-white/10"
            >
              Open simulator
            </Link>
          </div>
        </div>
      </section>

      {swarms.status === "error" && (
        <ErrorState title="Could not load the swarms" message={swarms.message} onRetry={swarms.reload} />
      )}

      <KpiGrid label="Key figures">
        <KpiCard
          icon={<IconSwarm />}
          tone="primary"
          label="Swarms"
          value={ready ? list.length : dash}
          detail={ready && `${withBridge.length} with a bridge`}
        />
        <KpiCard
          icon={<IconDrone />}
          tone="warning"
          label="Drones"
          value={ready ? totals.total : dash}
          detail={ready && `${totals.real} real · ${totals.virtual} virtual`}
        />
        <KpiCard
          icon={<IconSignal />}
          tone={connected > 0 ? "success" : "neutral"}
          label="Bridges online"
          value={ready ? `${connected} / ${withBridge.length}` : dash}
          detail={bridgeDetail}
        />
        <KpiCard
          icon={<IconCube />}
          tone={monitor.anyConnected ? "success" : "primary"}
          label="Environment"
          value={monitor.anyConnected ? "Live" : "Sim"}
          detail={monitor.anyConnected ? "A real drone sends telemetry" : "Virtual drones only"}
        />
      </KpiGrid>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title="Warnings and errors"
          description={SUPABASE_CONFIGURED ? "Latest across all swarms" : "Mock data"}
          actions={
            <Link href="/admin/logs" className={adminButtonClass({ size: "sm" })}>
              All logs
            </Link>
          }
          bodyClassName="px-5 py-1"
        >
          {alerts.error ? (
            <ErrorState className="my-4" title="Could not load the logs" message={alerts.error} />
          ) : !alerts.loaded ? (
            <LoadingState label="Loading logs…" rows={3} className="px-0" />
          ) : alertLogs.length === 0 ? (
            <EmptyState title="No warnings or errors">Low battery, crashes and lost connections show up here.</EmptyState>
          ) : (
            <DroneLogList logs={alertLogs} names={names} swarmNames={swarmNames} />
          )}
        </Card>

        <Card title="Bridges" description="Telemetry of the real drones">
          {swarms.status === "loading" ? (
            <LoadingState label="Loading swarms…" rows={2} />
          ) : withBridge.length === 0 ? (
            <EmptyState title="No swarm uses a bridge">A swarm with a real drone gets a bridge id when you upload it.</EmptyState>
          ) : (
            <AdminTable caption="Bridges per swarm">
              <thead>
                <tr>
                  <Th>Swarm</Th>
                  <Th>Bridge</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Last telemetry</Th>
                </tr>
              </thead>
              <tbody>
                {withBridge.map((swarm) => {
                  const bridge = monitor.bridge(swarm.id);
                  const label = BRIDGE_LABEL[bridge.status];
                  const reading = bridge.readings[0];
                  return (
                    <Tr key={swarm.id}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/admin/swarms/${swarm.id}`} className="rounded-xs font-semibold text-ink hover:text-link">
                          {swarm.name}
                        </Link>
                      </Td>
                      <Td className="font-mono text-ui-sm whitespace-nowrap text-ink-muted">{swarm.bridge_id}</Td>
                      <Td>
                        <StatusText tone={label.tone}>{label.label}</StatusText>
                        {bridge.status === "connected" && reading && (
                          <span className="ml-2 font-mono text-mono-sm text-ink-muted tabular-nums">
                            {Math.round(batteryFraction(reading.battery) * 100)}%
                            {reading.rssi !== null && ` · ${Math.round(reading.rssi)} dBm`}
                          </span>
                        )}
                      </Td>
                      <Td className="text-right font-mono text-ui-sm text-ink-muted tabular-nums">
                        {ago(bridge.lastSeen, monitor.now)}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </AdminTable>
          )}
        </Card>
      </div>
    </AdminPage>
  );
}
