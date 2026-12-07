"""Drone bridge: verbindt Supabase Realtime met de drones (sim of echt)."""

import asyncio
import os

from dotenv import load_dotenv
from supabase import acreate_client

from drones import Drone, RealDrone, SimDrone

load_dotenv()

MODE = os.getenv("MODE", "sim")
BRIDGE_ID = os.getenv("BRIDGE_ID", "bridge-1")


def make_drones() -> list[Drone]:
    uris = [u for u in os.getenv("DRONE_URIS", "").split(",") if u]
    if MODE == "real":
        return [RealDrone(f"cf{i + 1}", uri) for i, uri in enumerate(uris)]
    return [SimDrone(f"sim{i + 1}") for i in range(max(len(uris), 5))]


async def main():
    drones = make_drones()
    for d in drones:
        d.connect()

    client = await acreate_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_KEY"])
    channel = client.channel(f"bridge:{BRIDGE_ID}")

    def on_msg(payload):
        print("ontvangen:", payload)

    channel.on_broadcast("msg", on_msg)
    await channel.subscribe()
    print(f"Bridge {BRIDGE_ID} online ({MODE}, {len(drones)} drones)")

    try:
        await asyncio.Event().wait()
    finally:
        for d in drones:
            d.close()


if __name__ == "__main__":
    asyncio.run(main())
