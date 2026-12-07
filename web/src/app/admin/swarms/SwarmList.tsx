"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminButtonClass } from "@/components/admin/AdminButton";
import { IconPlus } from "@/components/admin/AdminIcons";
import { AdminPage, Card, StatusText } from "@/components/admin/AdminPage";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { AdminTable, Td, Th, Tr } from "@/components/admin/AdminTable";
import { EmptyState, ErrorState, LoadingState } from "@/components/admin/AdminStates";
import { BRIDGE_LABEL, useBridgeMonitor } from "@/components/admin/BridgeMonitor";
import { countDrones, useSwarms } from "@/components/admin/useSwarms";

export const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export function SwarmList() {
  const swarms = useSwarms();
  const monitor = useBridgeMonitor();
  const router = useRouter();
  const newSwarm = (
    <Link href="/admin/swarms/new" className={adminButtonClass({ variant: "primary" })}>
      <IconPlus className="size-4" />
      New swarm
    </Link>
  );

  return (
    <AdminPage
      title="Swarms"
      meta={
        swarms.status === "ready" && (
          <>
            <span className="font-mono text-ui-sm text-ink-muted tabular-nums">{swarms.swarms.length}</span>
            {swarms.source === "mock" && <AdminStatusBadge tone="warning">Mock data</AdminStatusBadge>}
          </>
        )
      }
      actions={newSwarm}
    >
      <Card>
        {swarms.status === "loading" && <LoadingState label="Loading swarms…" rows={5} />}
        {swarms.status === "error" && (
          <ErrorState className="m-4" title="Could not load the swarms" message={swarms.message} onRetry={swarms.reload} />
        )}
        {swarms.status === "ready" && swarms.swarms.length === 0 && (
          <EmptyState title="No swarms yet" action={newSwarm}>
            Upload a CSV with your drones to create the first swarm.
          </EmptyState>
        )}
        {swarms.status === "ready" && swarms.swarms.length > 0 && (
          <AdminTable caption="All swarms">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th className="text-right">Drones</Th>
                <Th className="text-right">Real</Th>
                <Th className="text-right">Virtual</Th>
                <Th>Bridge</Th>
                <Th className="text-right">Created</Th>
              </tr>
            </thead>
            <tbody>
              {swarms.swarms.map((swarm) => {
                const count = countDrones(swarm);
                const bridge = swarm.bridge_id ? BRIDGE_LABEL[monitor.bridge(swarm.id).status] : null;
                const href = `/admin/swarms/${swarm.id}`;
                return (
                  <Tr key={swarm.id} className="cursor-pointer" onClick={() => router.push(href)}>
                    <Td>
                      <Link href={href} className="rounded-xs font-semibold text-ink hover:text-link">
                        {swarm.name}
                      </Link>
                    </Td>
                    <Td className="text-right tabular-nums">{count.total}</Td>
                    <Td className="text-right text-ink-muted tabular-nums">{count.real}</Td>
                    <Td className="text-right text-ink-muted tabular-nums">{count.virtual}</Td>
                    <Td>
                      {swarm.bridge_id && bridge ? (
                        <span className="flex items-center gap-3 whitespace-nowrap">
                          <span className="font-mono text-ui-sm text-ink-muted">{swarm.bridge_id}</span>
                          <StatusText tone={bridge.tone}>{bridge.label}</StatusText>
                        </span>
                      ) : (
                        <span className="text-ink-muted">None, virtual only</span>
                      )}
                    </Td>
                    <Td className="text-right font-mono text-ui-sm whitespace-nowrap text-ink-muted tabular-nums">
                      <time dateTime={swarm.created_at}>{dateFormat.format(new Date(swarm.created_at))}</time>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </AdminTable>
        )}
      </Card>
    </AdminPage>
  );
}
