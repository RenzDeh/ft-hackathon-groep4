"""The drones the bridge controls. Virtual drones live in the browser, so here there are only real ones.

Dry run: the real drone gets connected, but commands are only printed and logged. It never flies.
"""

from abc import ABC, abstractmethod


class Drone(ABC):
    def __init__(self, drone_id: str, name: str):
        self.drone_id = drone_id  # id in the drones table, the app uses it as droneId
        self.name = name

    @abstractmethod
    def connect(self) -> None: ...

    @abstractmethod
    def close(self) -> None: ...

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

    def connect(self):
        print(f"{self.name} connected (mock)", flush=True)

    def close(self):
        print(f"{self.name} disconnected (mock)", flush=True)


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
        print(f"{self.name} connected ({self.uri})", flush=True)

    def close(self):
        if self.scf:
            self.scf.close_link()
            self.scf = None
            print(f"{self.name} disconnected", flush=True)
