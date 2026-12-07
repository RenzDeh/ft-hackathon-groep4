// Starts the dev server on the laptop's LAN IP instead of localhost, so phones on the same wifi can connect.
import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";

const port = process.env.PORT ?? "3000";

/** First private IPv4 address; wifi/ethernet first, virtual adapters (WSL, Docker, VPN) last. */
function lanIp() {
  const virtual = /vethernet|wsl|docker|virtualbox|vmware|vpn|tailscale|loopback/i;
  const found = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family !== "IPv4" || net.internal) continue;
      if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address)) continue;
      found.push({ address: net.address, virtual: virtual.test(name) });
    }
  }
  found.sort((a, b) => Number(a.virtual) - Number(b.virtual));
  return found[0]?.address;
}

const host = process.env.HOST_IP ?? lanIp();
if (!host) {
  console.error("No LAN IP found. Connect to wifi, or set HOST_IP=<your ip> and try again.");
  process.exit(1);
}

console.log(`\n  Open the app at http://${host}:${port} (not localhost, phones can't reach that)\n`);

const child = spawn(`npx next dev -H ${host} -p ${port}`, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
