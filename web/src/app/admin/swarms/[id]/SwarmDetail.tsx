"use client";

import Link from "next/link";
import { adminButtonClass } from "@/components/admin/AdminButton";
import { IconCube, IconDrone, IconSignal, IconSwarm } from "@/components/admin/AdminIcons";
import { AdminPage, Card, KpiCard, KpiGrid, StatusText } from "@/components/admin/AdminPage";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/AdminTable";
import { EmptyState, ErrorState, LoadingState } from "@/components/admin/AdminStates";
import { DroneLogList, LOG_STREAM } from "@/components/admin/DroneLogList";
import { SUPABASE_CONFIGURED, useDroneLogs } from "@/components/admin/useDroneLogs";
import { ago, batteryFraction, BRIDGE_LABEL, useBridgeMonitor, type DroneReading } from "@/components/admin/BridgeMonitor";
import { countDrones, useSwarms, type AdminSwarm } from "@/components/admin/useSwarms";
import { mockDroneLogs } from "@/lib/mocks";
import { dateFormat } from "../SwarmList";

const CRUMBS = [{ label: "Swarms", href: "/admin/swarms" }];

const READING_STATUS: Record<DroneReading["status"], { tone: "live" | "neutral" | "warning" | "danger"; label: string }> = {
  standby: { tone: "live", label: "Connected · standby" },
  flying: { tone: "live", label: "Connected · flying" },
  landed: { tone: "neutral", label: "Connected · landed" },
  crashed: { tone: "danger", label: "Crashed" },
  disconnected: { tone: "danger", label: "Not connected" },
};

export function SwarmDetail({ id }: { id: string }) {
  const swarms = useSwarms();
  const monitor = useBridgeMonitor();

  if (swarms.status === "loading") {
    return (
      <AdminPage title="Loading…" crumbs={CRUMBS}>
        <Card>
          <LoadingState label="Loading swarm…" rows={6} />
        </Card>
      </AdminPage>
    );
  }
  if (swarms.status === "error") {
    return (
      <AdminPage title="Swarm" crumbs={CRUMBS}>
        <ErrorState title="Could not load the swarm" message={swarms.message} onRetry={swarms.reload} />
      </AdminPage>
    );
  }

  const swarm = swarms.swarms.find((s) => s.id === id);
  if (!swarm) {
    return (
      <AdminPage title="Not found" crumbs={CRUMBS}>
        <Card>
          <EmptyState
            title="This swarm does not exist"
            action={
              <Link href="/admin/swarms" className={adminButtonClass({ size: "sm" })}>
                Back to swarms
              </Link>
            }
          >
            It may have been removed, or the link is wrong.
          </EmptyState>
        </Card>
      </AdminPage>
    );
  }

  const count = countDrones(swarm);
  const bridge = monitor.bridge(swarm.id);
  const bridgeLabel = BRIDGE_LABEL[bridge.status];
  const readings = new Map(bridge.readings.map((r) => [r.droneId, r]));

  return (
    <AdminPage
      title={swarm.name}
      crumbs={CRUMBS}
      meta={swarms.source === "mock" && <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>}
      actions={
        <>
          <Link href={`/admin/logs?swarm=${swarm.id}`} className={adminButtonClass({ size: "sm" })}>
            View logs
          </Link>
          <Link href={`/admin/swarms/${swarm.id}/edit`} className={adminButtonClass({ size: "sm", variant: "primary" })}>
            Edit swarm
          </Link>
        </>
      }
    >
      <KpiGrid label="Swarm details">
        <KpiCard
          icon={<IconDrone />}
          tone="warning"
          label="Drones"
          value={count.total}
          detail={`${count.real} real · ${count.virtual} virtual`}
        />
        <KpiCard
          icon={<IconSignal />}
          tone={bridge.status === "connected" ? "success" : "neutral"}
          label="Bridge"
          value={<span className="font-mono text-[18px]">{swarm.bridge_id ?? "None"}</span>}
          detail={swarm.bridge_id ? <StatusText tone={bridgeLabel.tone}>{bridgeLabel.label}</StatusText> : "Virtual only"}
        />
        <KpiCard
          icon={<IconCube />}
          tone="primary"
          label="Last telemetry"
          value={swarm.bridge_id ? ago(bridge.lastSeen, monitor.now) : "—"}
          detail={swarm.bridge_id ? "From the bridge, live" : "No real drones"}
        />
        <KpiCard
          icon={<IconSwarm />}
          tone="primary"
          label="Created"
          value={<time dateTime={swarm.created_at}>{dateFormat.format(new Date(swarm.created_at))}</time>}
          detail={<span className="truncate font-mono text-mono-sm">{swarm.id}</span>}
        />
      </KpiGrid>

      <Card title="Drones" description={`${count.total} in this swarm`}>
        {swarm.drones.length === 0 ? (
          <EmptyState title="No drones in this swarm" />
        ) : (
          <AdminTable caption={`Drones of ${swarm.name}`}>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Type</Th>
                <Th>Address</Th>
                <Th>Status</Th>
                <Th className="text-right">Battery</Th>
                <Th className="text-right">Signal</Th>
              </tr>
            </thead>
            <tbody>
              {swarm.drones.map((drone) => {
                const reading = readings.get(drone.id);
                const fresh = reading && bridge.status === "connected";
                const status =
                  drone.type === "virtual"
                    ? { tone: "accent" as const, label: "Simulated" }
                    : fresh
                      ? READING_STATUS[reading.status]
                      : { tone: "neutral" as const, label: "Not connected" };
                return (
                  <Tr key={drone.id}>
                    <Td className="font-semibold whitespace-nowrap">{drone.name}</Td>
                    <Td>
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <span aria-hidden className={drone.type === "real" ? "size-1.5 rounded-pill bg-brand" : "size-1.5 rounded-pill bg-accent"} />
                        {drone.type === "real" ? "Real" : "Virtual"}
                      </span>
                    </Td>
                    <Td className="font-mono text-ui-sm whitespace-nowrap text-ink-muted">{drone.uri ?? "—"}</Td>
                    <Td>
                      <StatusText tone={status.tone}>{status.label}</StatusText>
                    </Td>
                    <Td className="text-right font-mono text-ui-sm text-ink-muted tabular-nums">
                      {fresh ? `${Math.round(batteryFraction(reading.battery) * 100)}%` : "—"}
                    </Td>
                    <Td className="text-right font-mono text-ui-sm whitespace-nowrap text-ink-muted tabular-nums">
                      {fresh && reading.rssi !== null ? `${Math.round(reading.rssi)} dBm` : "—"}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </AdminTable>
        )}
      </Card>

      <SwarmEvents swarm={swarm} />
    </AdminPage>
  );
}

const RECENT_EVENTS = 8;

/** The latest drone_logs of this swarm, live (the same list as the operator tab and the logs page). */
function SwarmEvents({ swarm }: { swarm: AdminSwarm }) {
  const logs = useDroneLogs(swarm.id, { limit: RECENT_EVENTS });
  const names = new Map(swarm.drones.map((d) => [d.id, d.name]));
  const shown = SUPABASE_CONFIGURED ? logs.logs : mockDroneLogs.filter((l) => l.swarm_id === swarm.id).slice(0, RECENT_EVENTS);
  const stream = LOG_STREAM[logs.status];

  return (
    <Card
      title="Recent events"
      description={SUPABASE_CONFIGURED ? <StatusText tone={stream.tone}>{stream.label}</StatusText> : "Mock data"}
      actions={
        <Link href={`/admin/logs?swarm=${swarm.id}`} className={adminButtonClass({ size: "sm", variant: "ghost" })}>
          View all logs
        </Link>
      }
      bodyClassName="px-4 py-1"
    >
      {logs.error ? (
        <ErrorState className="my-3" title="Could not load the events" message={logs.error} />
      ) : !logs.loaded ? (
        <LoadingState label="Loading events…" rows={3} className="px-0" />
      ) : (
        <DroneLogList logs={shown} names={names} empty="No events for this swarm yet. Connections, low battery and emergency stops show up here." />
      )}
    </Card>
  );
}
