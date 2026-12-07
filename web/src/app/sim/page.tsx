import type { Metadata } from "next";
import { adminFonts, adminPageFonts } from "@/components/admin/fonts";
import { SwarmsProvider } from "@/components/admin/useSwarms";
import { SimViewer } from "./SimViewer";

export const metadata: Metadata = {
  title: "Simulator · Drone Draw",
  description: "Watch the drone swarm fly the drawing in 3D.",
};

/**
 * The 3D sim for anyone with the link, no admin PIN: it follows the running game (or shows the demo swarm),
 * watch only. Same light look as the simulator in /admin, over the whole window.
 */
export default function SimPage() {
  return (
    <div
      data-theme="admin"
      data-skin="light"
      className={`${adminFonts} ${adminPageFonts} fixed inset-0 z-20 flex flex-col bg-surface text-ui text-ink antialiased`}
    >
      <SwarmsProvider>
        <SimViewer />
      </SwarmsProvider>
    </div>
  );
}
