"""Short connection test with the real Crazyflie: connect, read the battery once, disconnect.

Only reads: no takeoff, no motors. Works over the Crazyradio or a USB cable:
    python check_connection.py

Optional, only on request: the drone's own propeller test (each motor spins briefly, one at a time,
far too weak to lift off). Asks for confirmation first:
    python check_connection.py --motor-test
"""

import logging
import os
import sys
import time
import warnings

from dotenv import load_dotenv

load_dotenv()

# cflib prints long tracebacks for every failed attempt; we print one clear line instead.
logging.getLogger("cflib").setLevel(logging.CRITICAL)
warnings.filterwarnings("ignore")

URI = os.getenv("DRONE_URI")  # empty = take the first drone the scan finds
MOTOR_TEST = "--motor-test" in sys.argv


def confirm_motor_test() -> bool:
    print("Motor test: each motor spins briefly, one after the other. The drone does not take off.")
    print("Put the drone flat on a table, propellers free, hands and cables away.")
    return input("Type yes to start: ").strip().lower() == "yes"


def main() -> int:
    import cflib.crtp
    from cflib.crazyflie import Crazyflie
    from cflib.crazyflie.log import LogConfig
    from cflib.crazyflie.syncCrazyflie import SyncCrazyflie
    from cflib.crazyflie.syncLogger import SyncLogger

    cflib.crtp.init_drivers()

    # No address set: scan the default address (our drone is not on it, see .env.example).
    uri = URI
    if not uri:
        found = [uri for uri, _ in cflib.crtp.scan_interfaces()]
        print(f"Found: {', '.join(found) if found else 'nothing'}")
        uri = found[0] if found else None
    if not uri:
        print("No drone found: is it switched on? (Crazyradio plugged in, or a data USB cable)")
        return 1
    if MOTOR_TEST and not confirm_motor_test():
        print("Motor test cancelled.")
        run_motor_test = False
    else:
        run_motor_test = MOTOR_TEST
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

            if run_motor_test:
                # Built-in firmware test (the same one as at power-on), no thrust or flight commands.
                if not scf.cf.param.toc.get_element_by_complete_name("health.startPropTest"):
                    print("This firmware has no propeller test (health.startPropTest), skipped.")
                else:
                    print("Motor test running ...")
                    scf.cf.param.set_value("health.startPropTest", "1")
                    time.sleep(5)  # stay connected until all four motors are done
                    print("Motor test done.")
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
