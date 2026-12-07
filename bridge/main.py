"""Drone bridge: listens on swarm:{SWARM_ID} and passes drone_command messages to the real drone (dry run)."""

import asyncio
import logging
import math
import os
import re
import sys
import threading
import time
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
RECONNECT_SECONDS = 3  # wait between two reconnect attempts
CONNECT_TIMEOUT = 10  # cflib can hang when the drone is gone: give up after this and try again later
MOCK_DROP_SECONDS = float(os.getenv("MOCK_DROP_SECONDS", "0"))  # mock: drop the connection every N s (0 = off)
STATUS_SECONDS = 5  # how often the terminal shows status and battery


def make_drones(rows: list[dict]) -> dict[str, Drone]:
    drones: dict[str, Drone] = {}
    for i, row in enumerate(rows):
        if MODE == "real":
            uri = DRONE_URI if (DRONE_URI and i == 0) else row["uri"]
            drones[row["id"]] = RealDrone(row["id"], row["name"], uri)
        else:
            drones[row["id"]] = MockRealDrone(row["id"], row["name"])
    return drones


def is_coordinate(value) -> bool:
    # bool is an int in Python, and JSON can carry NaN/Infinity: zod rejects all three.
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def run_command(drone: Drone, command: dict) -> str | None:
    """Same check as droneCommandSchema in types.ts: anything else is ignored."""
    name = command.get("name")
    if name == "goTo":
        position = command.get("position")
        if isinstance(position, list) and len(position) == 3 and all(is_coordinate(v) for v in position):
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
    # After an emergency stop every command is ignored until the bridge restarts.
    if not drone or drone.stopped or not isinstance(msg.get("command"), dict):
        return None
    line = run_command(drone, msg["command"])
    return (drone, line) if line else None


def status_line(drone: Drone, msg: dict) -> str:
    battery = msg.get("battery", 0)
    if not battery:
        return f"{drone.name}: {msg['status']}, battery —"
    percent = round(min(1, max(0, (battery - 3.0) / 1.2)) * 100)  # same conversion as RealDrone in drone.ts
    return f"{drone.name}: {msg['status']}, battery {battery:.2f} V ({percent}%)"


def is_emergency_stop(msg: dict) -> bool:
    return msg.get("type") == "emergency_stop" and msg.get("swarmId") == SWARM_ID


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
    # Same names as bridge/.env.example, or copied straight from web/.env.local.
    url = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
    key = os.getenv("SUPABASE_KEY") or os.getenv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "")
    if not url.startswith("https://") or "<" in url or not key or "<" in key:
        print("SUPABASE_URL / SUPABASE_KEY missing in bridge/.env (URL as in web/.env.local, KEY = service_role key).")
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
        except Exception as error:  # noqa: BLE001 - the bridge keeps running and reconnects
            print(f"{drone.name} not connected: {first_line(error)}", flush=True)

    async def log(drone: Drone | None, level: str, type_: str, message: str, data: dict | None = None):
        row = {
            "swarm_id": SWARM_ID,
            "drone_id": drone.drone_id if drone else None,
            "level": level,
            "type": type_,
            "message": message,
        }
        if data:
            row["data"] = data
        try:
            await client.table("drone_logs").insert(row).execute()
        except Exception as error:  # noqa: BLE001 - a failed log must not stop the bridge
            print(f"drone_logs insert failed: {error}", flush=True)

    loop = asyncio.get_running_loop()

    def on_msg(payload):
        msg = payload.get("payload", {})
        if is_emergency_stop(msg):
            for drone in drones.values():
                if not drone.stopped:
                    line = drone.emergency_stop()
                    loop.create_task(log(drone, "error", "emergency_stop", f"{line} (bridge)"))
            return
        handled = handle_message(drones, msg)
        if handled:
            loop.create_task(log(handled[0], "info", "command", handled[1]))

    # Private channel (supabase/migrations/0004_lockdown.sql): the service_role key in SUPABASE_KEY may join it.
    channel = client.channel(f"swarm:{SWARM_ID}", {"config": {"broadcast": {"self": False}, "private": True}})
    channel.on_broadcast("msg", on_msg)
    await channel.subscribe()
    print(f"Bridge online ({MODE}) on swarm:{SWARM_ID}, {len(drones)} real drone(s). Ctrl+C to stop.", flush=True)
    if MODE == "mock":
        start_mock_drop_keys(drones, loop)

    tracker = EventTracker()
    next_status = 0.0
    reconnecting: set[str] = set()
    next_try: dict[str, float] = {}
    next_drop = time.time() + MOCK_DROP_SECONDS

    async def reconnect(drone: Drone):
        """One attempt in a thread, so the telemetry for other drones keeps going while cflib connects."""
        print(f"{drone.name}: reconnecting ...", flush=True)
        try:
            await asyncio.wait_for(asyncio.to_thread(drone.reconnect), CONNECT_TIMEOUT)
        except Exception as error:  # noqa: BLE001 - try again in a few seconds
            print(f"{drone.name}: reconnect failed ({first_line(error) or 'timeout'})", flush=True)
        finally:
            reconnecting.discard(drone.drone_id)
            next_try[drone.drone_id] = time.time() + RECONNECT_SECONDS

    try:
        while True:
            if MODE == "mock" and MOCK_DROP_SECONDS > 0 and time.time() > next_drop:
                next_drop = time.time() + MOCK_DROP_SECONDS
                for drone in drones.values():
                    if isinstance(drone, MockRealDrone):
                        drone.drop()
            for drone in drones.values():
                msg = telemetry_message(drone)
                await channel.send_broadcast("msg", msg)
                for level, type_, message in tracker.events(drone, msg):
                    print(message, flush=True)
                    await log(drone, level, type_, message, {"battery": msg.get("battery")})
                # Connection gone: try again, one attempt at a time, every few seconds.
                gone = not drone.is_connected()
                if gone and drone.drone_id not in reconnecting and time.time() >= next_try.get(drone.drone_id, 0):
                    reconnecting.add(drone.drone_id)
                    loop.create_task(reconnect(drone))
            if time.time() >= next_status:
                next_status = time.time() + STATUS_SECONDS
                for drone in drones.values():
                    print(status_line(drone, telemetry_message(drone)), flush=True)
            await asyncio.sleep(TELEMETRY_SECONDS)
    finally:
        # Ctrl+C: close the drone link and leave a trace in the logs.
        for drone in drones.values():
            drone.close()
            try:
                await asyncio.wait_for(log(drone, "info", "disconnected", f"{drone.name} disconnected (bridge stopped)"), 3)
            except Exception:  # noqa: BLE001 - shutting down anyway
                pass
        try:
            await asyncio.wait_for(channel.unsubscribe(), 3)
        except Exception:  # noqa: BLE001
            pass


def first_line(error: Exception) -> str:
    return (str(error).strip().splitlines() or [""])[0]


def start_mock_drop_keys(drones: dict[str, Drone], loop: asyncio.AbstractEventLoop):
    """Mock only: type d + Enter in the terminal to drop the connection and watch the reconnect."""
    if not sys.stdin or not sys.stdin.isatty():
        return
    print("Mock: type d + Enter to simulate a lost connection.", flush=True)

    def read_keys():
        for line in sys.stdin:
            if line.strip().lower() == "d":
                for drone in drones.values():
                    if isinstance(drone, MockRealDrone):
                        loop.call_soon_threadsafe(drone.drop)

    threading.Thread(target=read_keys, daemon=True).start()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Bridge stopped.")
