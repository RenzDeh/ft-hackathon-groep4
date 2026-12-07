import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";
import { SimDemo } from "./SimDemo";

export const metadata: Metadata = { title: "Simulator" };

/**
 * The 3D sim and the operator tab with the demo swarm, in a card on the admin
 * page. The emergency stop stays in the sim's toolbar (and the space bar).
 */
export default function SimPreviewPage() {
  return (
    <AdminPage title="Simulator" wide fill>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-surface-raised shadow-raised">
        <SimDemo />
      </div>
    </AdminPage>
  );
}
