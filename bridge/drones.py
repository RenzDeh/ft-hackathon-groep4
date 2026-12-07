"""The drones the bridge controls. Virtual drones live in the browser, so here there are only real ones.

Dry run: the real drone gets connected, but commands are only printed and logged. It never flies.
"""

import random
import time
from abc import ABC, abstractmethod


class Drone(ABC):
    def __init__(self, drone_id: str, name: str):
        self.drone_id = drone_id  # id in the drones table, the app uses it as droneId
        self.name = name
        self.battery = 0.0  # volts, like the mock bridge in the web app (3.0 V empty, 4.2 V full)
        self.rssi: float | None = None
        self.stopped = False  # after an emergency stop: no commands until the bridge restarts

    @abstractmethod
    def connect(self) -> None: ...

    @abstractmethod
    def close(self) -> None: ...

    @abstractmethod
    def is_connected(self) -> bool: ...

    def reconnect(self) -> None:
        self.close()
        self.connect()

    def emergency_stop(self) -> str:
        self.stopped = True
        return self._dry_run("EMERGENCY STOP")

    # What the app shows in the operator tab: status, battery and signal (drone_telemetry in types.ts).
    def telemetry(self) -> dict:
        status = "landed" if self.stopped else "standby"
        return {
            "status": status if self.is_connected() else "disconnected",
            "battery": round(self.battery, 2),
            "rssi": self.rssi,
        }

    # The same three commands as the web app (drone_command in web/src/lib/types.ts).
    def go_to(self, x: float, y: float, z: float) -> str:
        return self._dry_run(f"goTo({x:.2f}, {y:.2f}, {z:.2f})")

    def land(self) -> str:
        return self._dry_run("land()")

    def set_led(self, color: str) -> str:
        return self._dry_run(f"setLed({color})")

    def _dry_run(self, command: str) -> str:
        line = f"[DRY RUN] {self.name} {command}"
        print(line, flush=True)
        return line


class MockRealDrone(Drone):
    """Behaves like the real drone without hardware, so the bridge can be built without borrowing it."""

    def __init__(self, drone_id: str, name: str):
        super().__init__(drone_id, name)
        self.connected = False
        self.started = time.time()

    def connect(self):
        self.connected = True
        self.started = time.time()
        print(f"{self.name} connected (mock)", flush=True)

    def close(self):
        if self.connected:
            self.connected = False
            print(f"{self.name} disconnected (mock)", flush=True)

    def drop(self):
        """Simulates a lost connection (cable out, drone off), so reconnect can be tested without hardware."""
        self.connected = False
        print(f"{self.name} connection lost (mock)", flush=True)

    def is_connected(self):
        return self.connected

    def telemetry(self):
        # Battery slowly drains (about 0.05 V per minute), the signal moves a little.
        minutes = (time.time() - self.started) / 60
        self.battery = max(3.0, 4.1 - minutes * 0.05)
        self.rssi = -42 - random.randint(0, 6)
        return super().telemetry()


class RealDrone(Drone):
    """Crazyflie via cflib: really connected, but no takeoff or movement command is ever sent."""

    def __init__(self, drone_id: str, name: str, uri: str):
        super().__init__(drone_id, name)
        self.uri = uri
        self.scf = None

    def connect(self):
        import cflib.crtp
        from cflib.crazyflie import Crazyflie
        from cflib.crazyflie.syncCrazyflie import SyncCrazyflie

        cflib.crtp.init_drivers()
        self.scf = SyncCrazyflie(self.uri, cf=Crazyflie(rw_cache="./cache"))
        self.scf.open_link()
        self._start_logging()
        print(f"{self.name} connected ({self.uri})", flush=True)

    def _start_logging(self):
        """The drone pushes its battery (and signal, if the firmware has it) every 500 ms. Only reading."""
        from cflib.crazyflie.log import LogConfig

        cf = self.scf.cf
        log = LogConfig(name="telemetry", period_in_ms=500)
        log.add_variable("pm.vbat", "float")
        if cf.log.toc.get_element_by_complete_name("radio.rssi"):
            log.add_variable("radio.rssi", "uint8_t")

        def on_data(_, data, __):
            self.battery = data["pm.vbat"]
            if "radio.rssi" in data:
                self.rssi = -float(data["radio.rssi"])  # firmware gives it without the minus sign

        log.data_received_cb.add_callback(on_data)
        cf.log.add_config(log)
        log.start()

    def is_connected(self):
        return bool(self.scf and self.scf.is_link_open())

    def close(self):
        if self.scf:
            try:
                self.scf.close_link()
            except Exception:  # noqa: BLE001 - the link may already be gone
                pass
            self.scf = None
            print(f"{self.name} disconnected", flush=True)
