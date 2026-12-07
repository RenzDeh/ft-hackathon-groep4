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
sys.stdout.reconfigure(line_buffering=True)  # every message shows up right away

URI = os.getenv("DRONE_URI", "radio://0/82/2M/E7E7E7E701")
HEIGHT = 0.3  # m: low on purpose, if anything goes wrong it only drops 30 cm
TAKEOFF_TIME = 2.0  # s
LAND_TIME = 2.5  # s
MAX_HOVER = 10.0  # s, then it lands by itself
MIN_BATTERY = 3.7  # V at rest before takeoff
LAND_BATTERY = 3.3  # V in the air: below this it lands right away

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


def position_is_stable(scf, timeout=10.0) -> bool:
    """Waits until the position estimate stops jumping (same check as the Bitcraze examples)."""
    from cflib.crazyflie.log import LogConfig
    from cflib.crazyflie.syncLogger import SyncLogger

    log = LogConfig(name="variance", period_in_ms=100)
    for axis in ("varPX", "varPY", "varPZ"):
        log.add_variable(f"kalman.{axis}", "float")
    history = {axis: [] for axis in ("varPX", "varPY", "varPZ")}
    start = time.time()
    with SyncLogger(scf, log) as logger:
        for _, data, _ in logger:
            for axis in history:
                history[axis] = (history[axis] + [data[f"kalman.{axis}"]])[-10:]
            full = all(len(values) == 10 for values in history.values())
            if full and all(max(v) - min(v) < 0.001 for v in history.values()):
                return True
            if time.time() - start > timeout:
                return False
    return False


def watch_battery(scf, low: threading.Event):
    """Battery during the flight: sets `low` when it drops too far, so the drone lands."""
    from cflib.crazyflie.log import LogConfig

    log = LogConfig(name="flight_battery", period_in_ms=500)
    log.add_variable("pm.vbat", "float")
    log.data_received_cb.add_callback(lambda _, data, __: data["pm.vbat"] < LAND_BATTERY and low.set())
    scf.cf.log.add_config(log)
    log.start()
    return log


def arm(cf, on: bool):
    # Newer firmware only lets the motors run after an arming request.
    if hasattr(cf, "platform") and hasattr(cf.platform, "send_arming_request"):
        cf.platform.send_arming_request(on)
        time.sleep(1 if on else 0)


def main() -> int:
    import cflib.crtp
    from cflib.crazyflie import Crazyflie
    from cflib.crazyflie.syncCrazyflie import SyncCrazyflie

    cflib.crtp.init_drivers()
    print(f"Connecting to {URI} ... (stuck here for 15 s? drone off or out of range: Ctrl+C is safe)")
    with SyncCrazyflie(URI, cf=Crazyflie(rw_cache="./cache")) as scf:
        cf = scf.cf

        # 1. Checks before anything moves: battery and positioning deck.
        battery = read_battery(scf)
        print(f"Battery {battery:.2f} V")
        if battery < MIN_BATTERY:
            print(f"Battery too low to fly (needs {MIN_BATTERY} V). Charge it first.")
            return 1
        deck = position_deck(scf)
        if not deck:
            print("No positioning deck (Flow, Lighthouse or Loco): the drone cannot hold its place. Not flying.")
            return 1
        print(f"Positioning: {deck}")

        # 2. Confirmation by the person next to the drone.
        print(f"\nThe drone takes off to {int(HEIGHT * 100)} cm, hovers max {int(MAX_HOVER)} s and lands.")
        print("Empty space, nobody within 1 m, drone flat on the floor.")
        print("Stop = Enter or Ctrl+C: it lands softly. Keep the radio close to the drone.")
        if input("Type fly to start: ").strip().lower() != "fly":
            print("Cancelled.")
            return 0

        # 3. Fresh position estimate, and only fly when it is stable.
        cf.param.set_value("kalman.resetEstimation", "1")
        time.sleep(0.1)
        cf.param.set_value("kalman.resetEstimation", "0")
        print("Checking position estimate ...")
        if not position_is_stable(scf):
            print("Position estimate is not stable (floor too shiny or too dark?). Not flying.")
            return 1

        # 4. Fly. From here on every way out ends in a soft landing.
        stop = threading.Event()
        low_battery = threading.Event()
        threading.Thread(target=lambda: (input(), stop.set()), daemon=True).start()
        hlc = cf.high_level_commander
        battery_log = watch_battery(scf, low_battery)
        try:
            arm(cf, True)
            print("Taking off ...")
            hlc.takeoff(HEIGHT, TAKEOFF_TIME)
            time.sleep(TAKEOFF_TIME)
            print("Hovering. Press Enter to land.")
            end = time.time() + MAX_HOVER
            while time.time() < end and not stop.is_set() and not low_battery.is_set():
                time.sleep(0.1)
            if low_battery.is_set():
                print("Battery low in the air.")
        except KeyboardInterrupt:
            pass
        finally:
            try:
                print("Landing ...")
                hlc.land(0.0, LAND_TIME)
                time.sleep(LAND_TIME + 0.5)
            except KeyboardInterrupt:
                print("EMERGENCY: motors off.")
                cf.commander.send_stop_setpoint()
            hlc.stop()
            arm(cf, False)
            battery_log.stop()
            print("Landed, motors off.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("Stopped before takeoff.")
        sys.exit(0)
    except Exception as error:  # noqa: BLE001
        print(f"Error: {str(error).strip().splitlines()[0]}")
        sys.exit(1)
