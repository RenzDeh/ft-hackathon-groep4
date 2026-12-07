"use client";

import Link from "next/link";
import { useMemo } from "react";
import { adminButtonClass } from "@/components/admin/AdminButton";
import { AdminPage, Card, StatStrip, StatTile, StatusText } from "@/components/admin/AdminPage";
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
  else if (connected > 0) bridgeDetail = <StatusText tone="live">{connected === 1 ? "Telemetry coming in" : `${connected} bridges live`}</StatusText>;
  else bridgeDetail = <StatusText>No bridge connected</StatusText>;

  return (
    <AdminPage
      title="Overview"
      meta={ready && swarms.source === "mock" && <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>}
      actions={
        <Link href="/admin/swarms/new" className={adminButtonClass({ variant: "primary", size: "sm" })}>
          New swarm
        </Link>
      }
    >
      {swarms.status === "error" && (
        <ErrorState title="Could not load the swarms" message={swarms.message} onRetry={swarms.reload} />
      )}

      <StatStrip label="Key figures">
        <StatTile label="Swarms" value={ready ? list.length : dash} detail={ready && `${withBridge.length} with a bridge`} />
        <StatTile
          label="Drones"
          value={ready ? totals.total : dash}
          detail={
            ready && (
              <>
                <span className="tabular-nums">{totals.real} real</span>
                <span aria-hidden className="text-line-strong">·</span>
                <span className="tabular-nums">{totals.virtual} virtual</span>
              </>
            )
          }
        />
        <StatTile label="Bridges online" value={ready ? `${connected}/${withBridge.length}` : dash} detail={bridgeDetail} />
        <StatTile
          label="Environment"
          value={monitor.anyConnected ? "Live" : "Sim"}
          detail={monitor.anyConnected ? "A real drone sends telemetry (dry run)" : "Virtual drones only"}
        />
      </StatStrip>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card
          title="Warnings and errors"
          description={SUPABASE_CONFIGURED ? "Latest across all swarms" : "Mock data"}
          actions={
            <Link href="/admin/logs" className="rounded-xs text-ui-sm text-link hover:underline">
              All logs
            </Link>
          }
          bodyClassName="px-4 py-1"
        >
          {alerts.error ? (
            <ErrorState className="my-3" title="Could not load the logs" message={alerts.error} />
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
            <EmptyState title="No swarm uses a bridge">
              A swarm with a real drone gets a bridge id when you upload it.
            </EmptyState>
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
                      <Td>
                        <Link href={`/admin/swarms/${swarm.id}`} className="rounded-xs font-medium hover:underline">
                          {swarm.name}
                        </Link>
                      </Td>
                      <Td className="font-mono text-ui-sm text-ink-muted">{swarm.bridge_id}</Td>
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
