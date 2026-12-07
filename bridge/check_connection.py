"""Short connection test with the real Crazyflie: connect, read the battery once, disconnect.

Only reads: no takeoff, no motors. Works over the Crazyradio or a USB cable:
    python check_connection.py
"""

import logging
import os
import sys
import warnings

from dotenv import load_dotenv

load_dotenv()

# cflib prints long tracebacks for every failed attempt; we print one clear line instead.
logging.getLogger("cflib").setLevel(logging.CRITICAL)
warnings.filterwarnings("ignore")

URI = os.getenv("DRONE_URI")  # empty = take the first drone the scan finds


def main() -> int:
    import cflib.crtp
    from cflib.crazyflie import Crazyflie
    from cflib.crazyflie.log import LogConfig
    from cflib.crazyflie.syncCrazyflie import SyncCrazyflie
    from cflib.crazyflie.syncLogger import SyncLogger

    cflib.crtp.init_drivers()

    # Shows what cflib can see before we try, handy when it fails.
    found = [uri for uri, _ in cflib.crtp.scan_interfaces()]
    print(f"Found: {', '.join(found) if found else 'nothing'}")
    uri = URI or (found[0] if found else "usb://0")
    print(f"Connecting to {uri} ...")

    try:
        with SyncCrazyflie(uri, cf=Crazyflie(rw_cache="./cache")) as scf:
            # Battery voltage is a log variable: ask for one sample and stop.
            log = LogConfig(name="battery", period_in_ms=100)
            log.add_variable("pm.vbat", "float")
            with SyncLogger(scf, log) as logger:
                for _, data, _ in logger:
                    print(f"Connected, battery {data['pm.vbat']:.2f} V")
                    break
    except Exception as error:  # noqa: BLE001 - every failure gets the same hints
        reason = str(error).strip().splitlines()[0]
        print(f"Not connected: {reason}")
        if "No backend available" in reason:
            print("The USB driver is missing: install libusb-win32 with Zadig (for the Crazyradio or the Crazyflie).")
        else:
            print("Check: drone switched on, Crazyradio plugged in (or a data USB cable), Zadig driver installed.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
