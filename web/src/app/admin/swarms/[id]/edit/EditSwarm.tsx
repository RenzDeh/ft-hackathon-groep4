"use client";

import Link from "next/link";
import { adminButtonClass } from "@/components/admin/AdminButton";
import { AdminPage, Card } from "@/components/admin/AdminPage";
import { EmptyState, ErrorState, LoadingState } from "@/components/admin/AdminStates";
import { useSwarms } from "@/components/admin/useSwarms";
import { SwarmForm } from "../../SwarmForm";

const CRUMBS = [{ label: "Swarms", href: "/admin/swarms" }];

/** The swarm form, filled in with this swarm once the swarms are loaded. */
export function EditSwarm({ id }: { id: string }) {
  const swarms = useSwarms();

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
      <AdminPage title="Edit swarm" crumbs={CRUMBS}>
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

  // Keyed by id, so the form starts again from the saved values for another swarm.
  return <SwarmForm key={swarm.id} swarm={swarm} />;
}
