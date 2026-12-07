"""Short test flight with the real Crazyflie: take off to 30 cm, hover, land softly.

Only run this when you are next to the drone, in an empty space:
    python fly_test.py

Stop = Enter or Ctrl+C: the drone LANDS softly (it does not just switch off).
Only in an emergency, press Ctrl+C again while it lands: the motors stop at once and it drops.
"""

import logging
import os
import sys
import threading
import time
import warnings

from dotenv import load_dotenv

load_dotenv()
logging.getLogger("cflib").setLevel(logging.CRITICAL)
warnings.filterwarnings("ignore")

URI = os.getenv("DRONE_URI", "radio://0/82/2M/E7E7E7E701")
HEIGHT = 0.3  # m, low on purpose
TAKEOFF_TIME = 2.0  # s
LAND_TIME = 2.5  # s
MAX_HOVER = 10.0  # s, then it lands by itself
MIN_BATTERY = 3.7  # V at rest; lower and the drone may drop during the flight

# Without one of these decks the drone cannot hold its position: it drifts away and crashes.
POSITION_DECKS = {
    "deck.bcFlow2": "Flow deck v2",
    "deck.bcFlow": "Flow deck",
    "deck.bcLighthouse4": "Lighthouse deck",
    "deck.bcLoco": "Loco deck",
}


def read_battery(scf) -> float:
    from cflib.crazyflie.log import LogConfig
    from cflib.crazyflie.syncLogger import SyncLogger

    log = LogConfig(name="battery", period_in_ms=100)
    log.add_variable("pm.vbat", "float")
    with SyncLogger(scf, log) as logger:
        for _, data, _ in logger:
            return data["pm.vbat"]
    return 0.0


def position_deck(scf) -> str | None:
    param = scf.cf.param
    for name, label in POSITION_DECKS.items():
        if param.toc.get_element_by_complete_name(name) and param.get_value(name) == "1":
            return label
    return None


def main() -> int:
    import cflib.crtp
    from cflib.crazyflie import Crazyflie
    from cflib.crazyflie.syncCrazyflie import SyncCrazyflie

    cflib.crtp.init_drivers()
    print(f"Connecting to {URI} ...")
    with SyncCrazyflie(URI, cf=Crazyflie(rw_cache="./cache")) as scf:
        cf = scf.cf

        # Safety checks before anything moves.
        battery = read_battery(scf)
        print(f"Battery {battery:.2f} V")
        if battery < MIN_BATTERY:
            print(f"Battery too low to fly (needs {MIN_BATTERY} V). Charge it first.")
            return 1
        deck = position_deck(scf)
        if not deck:
            print("No positioning deck (Flow, Lighthouse or Loco) found: the drone cannot hold its place. Not flying.")
            return 1
        print(f"Positioning: {deck}")

        print(f"\nThe drone takes off to {int(HEIGHT * 100)} cm, hovers max {int(MAX_HOVER)} s and lands.")
        print("Empty space, nobody within 1 m. Stop = Enter or Ctrl+C (it lands softly).")
        if input("Type fly to start: ").strip().lower() != "fly":
            print("Cancelled.")
            return 0

        # Fresh position estimate, otherwise it may think it is somewhere else.
        cf.param.set_value("kalman.resetEstimation", "1")
        time.sleep(0.1)
        cf.param.set_value("kalman.resetEstimation", "0")
        time.sleep(2)

        # Newer firmware only lets the motors run after an arming request.
        if hasattr(cf, "platform") and hasattr(cf.platform, "send_arming_request"):
            cf.platform.send_arming_request(True)
            time.sleep(1)

        stop = threading.Event()
        threading.Thread(target=lambda: (input(), stop.set()), daemon=True).start()
        hlc = cf.high_level_commander

        try:
            print("Taking off ...")
            hlc.takeoff(HEIGHT, TAKEOFF_TIME)
            time.sleep(TAKEOFF_TIME)
            print("Hovering. Press Enter to land.")
            stop.wait(MAX_HOVER)
        except KeyboardInterrupt:
            pass
        finally:
            # Always land softly, also after Ctrl+C or an error.
            try:
                print("Landing ...")
                hlc.land(0.0, LAND_TIME)
                time.sleep(LAND_TIME + 0.5)
            except KeyboardInterrupt:
                print("EMERGENCY: motors off.")
                cf.commander.send_stop_setpoint()
            hlc.stop()
            if hasattr(cf, "platform") and hasattr(cf.platform, "send_arming_request"):
                cf.platform.send_arming_request(False)
            print("Landed, motors off.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:  # noqa: BLE001
        print(f"Error: {str(error).strip().splitlines()[0]}")
        sys.exit(1)
