"""Drone bridge: listens on swarm:{SWARM_ID} and passes drone_command messages to the real drone (dry run)."""

import asyncio
import logging
import os
import re
import warnings

from dotenv import load_dotenv
from supabase import acreate_client

from drones import Drone, MockRealDrone, RealDrone

load_dotenv()
logging.getLogger("cflib").setLevel(logging.CRITICAL)
warnings.filterwarnings("ignore")

MODE = os.getenv("MODE", "mock")  # mock = fake drone, real = Crazyflie via DRONE_URI
SWARM_ID = os.getenv("SWARM_ID", "00000000-0000-0000-0000-000000000001")
DRONE_URI = os.getenv("DRONE_URI")  # overrides the uri from the database for the (first) real drone
COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
TELEMETRY_SECONDS = 0.3  # live, only over Realtime: never in the database
LOW_BATTERY_V = 3.3  # about 20% for a Crazyflie, same as LOW_BATTERY in web/src/lib/drone.ts


def make_drones(rows: list[dict]) -> dict[str, Drone]:
    drones: dict[str, Drone] = {}
    for i, row in enumerate(rows):
        if MODE == "real":
            uri = DRONE_URI if (DRONE_URI and i == 0) else row["uri"]
            drones[row["id"]] = RealDrone(row["id"], row["name"], uri)
        else:
            drones[row["id"]] = MockRealDrone(row["id"], row["name"])
    return drones


def run_command(drone: Drone, command: dict) -> str | None:
    """Same check as droneCommandSchema in types.ts: anything else is ignored."""
    name = command.get("name")
    if name == "goTo":
        position = command.get("position")
        if isinstance(position, list) and len(position) == 3 and all(isinstance(v, (int, float)) for v in position):
            return drone.go_to(*position)
    elif name == "land":
        return drone.land()
    elif name == "setLed" and isinstance(command.get("color"), str) and COLOR.match(command["color"]):
        return drone.set_led(command["color"])
    return None


def handle_message(drones: dict[str, Drone], msg: dict) -> tuple[Drone, str] | None:
    # Commands for virtual drones also pass by on this channel: those belong to the browser.
    if msg.get("type") != "drone_command" or msg.get("swarmId") != SWARM_ID:
        return None
    drone = drones.get(msg.get("droneId"))
    if not drone or not isinstance(msg.get("command"), dict):
        return None
    line = run_command(drone, msg["command"])
    return (drone, line) if line else None


def telemetry_message(drone: Drone) -> dict:
    # The bridge does not know where the drone stands in the sim; the web app keeps its own position.
    msg = {"type": "drone_telemetry", "swarmId": SWARM_ID, "droneId": drone.drone_id, "position": [0, 0, 0]}
    msg.update({k: v for k, v in drone.telemetry().items() if v is not None})
    return msg


class EventTracker:
    """Turns telemetry into drone_logs rows, only when something changes (connected, disconnected, low battery)."""

    def __init__(self):
        self.connected: dict[str, bool] = {}
        self.low: set[str] = set()

    def events(self, drone: Drone, msg: dict) -> list[tuple[str, str, str]]:
        found = []
        connected = msg["status"] != "disconnected"
        if self.connected.get(drone.drone_id) != connected:
            self.connected[drone.drone_id] = connected
            if connected:
                found.append(("info", "connected", f"{drone.name} connected"))
            else:
                found.append(("warn", "disconnected", f"{drone.name} disconnected"))
        battery = msg.get("battery", 0)
        if connected and 0 < battery < LOW_BATTERY_V and drone.drone_id not in self.low:
            self.low.add(drone.drone_id)
            found.append(("warn", "low_battery", f"{drone.name} battery low ({battery:.2f} V)"))
        return found


async def main():
    url, key = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_KEY", "")
    if not url.startswith("https://") or "<" in url or not key or "<" in key:
        print("SUPABASE_URL / SUPABASE_KEY missing in bridge/.env (same values as web/.env.local).")
        return
    if MODE not in ("mock", "real"):
        print(f"Unknown MODE={MODE}, use mock or real.")
        return

    client = await acreate_client(url, key)

    # Which droneId belongs to the real drone(s) of this swarm.
    result = await client.table("drones").select("id,name,uri").eq("swarm_id", SWARM_ID).eq("type", "real").execute()
    drones = make_drones(result.data)
    if not drones:
        print(f"No real drones in swarm {SWARM_ID}: only listening.")
    for drone in drones.values():
        try:
            drone.connect()
        except Exception as error:  # noqa: BLE001 - the bridge keeps running, telemetry says disconnected
            print(f"{drone.name} not connected: {str(error).strip().splitlines()[0]}", flush=True)

    async def log(drone: Drone, level: str, type_: str, message: str, data: dict | None = None):
        row = {"swarm_id": SWARM_ID, "drone_id": drone.drone_id, "level": level, "type": type_, "message": message}
        if data:
            row["data"] = data
        try:
            await client.table("drone_logs").insert(row).execute()
        except Exception as error:  # noqa: BLE001 - a failed log must not stop the bridge
            print(f"drone_logs insert failed: {error}", flush=True)

    async def log_command(drone: Drone, line: str):
        await log(drone, "info", "command", line)

    loop = asyncio.get_running_loop()

    def on_msg(payload):
        handled = handle_message(drones, payload.get("payload", {}))
        if handled:
            loop.create_task(log_command(*handled))

    channel = client.channel(f"swarm:{SWARM_ID}", {"config": {"broadcast": {"self": False}}})
    channel.on_broadcast("msg", on_msg)
    await channel.subscribe()
    print(f"Bridge online ({MODE}) on swarm:{SWARM_ID}, {len(drones)} real drone(s). Ctrl+C to stop.", flush=True)

    tracker = EventTracker()
    try:
        while True:
            for drone in drones.values():
                msg = telemetry_message(drone)
                await channel.send_broadcast("msg", msg)
                for level, type_, message in tracker.events(drone, msg):
                    print(message, flush=True)
                    await log(drone, level, type_, message, {"battery": msg.get("battery")})
            await asyncio.sleep(TELEMETRY_SECONDS)
    finally:
        for drone in drones.values():
            drone.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Bridge stopped.")
