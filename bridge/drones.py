"""Drone-interface: SimDrone en RealDrone krijgen dezelfde commando's."""

from abc import ABC, abstractmethod


class Drone(ABC):
    def __init__(self, drone_id: str):
        self.id = drone_id

    @abstractmethod
    def connect(self) -> None: ...

    @abstractmethod
    def takeoff(self, height: float, duration: float) -> None: ...

    @abstractmethod
    def go_to(self, x: float, y: float, z: float, duration: float) -> None: ...

    @abstractmethod
    def land(self, duration: float) -> None: ...

    @abstractmethod
    def set_led(self, color: str) -> None: ...

    @abstractmethod
    def close(self) -> None: ...


class SimDrone(Drone):
    def __init__(self, drone_id: str):
        super().__init__(drone_id)
        self.pos = (0.0, 0.0, 0.0)

    def connect(self): pass
    def takeoff(self, height, duration): self.pos = (self.pos[0], self.pos[1], height)
    def go_to(self, x, y, z, duration): self.pos = (x, y, z)
    def land(self, duration): self.pos = (self.pos[0], self.pos[1], 0.0)
    def set_led(self, color): pass
    def close(self): pass


class RealDrone(Drone):
    """Crazyflie via cflib (high-level commander)."""

    def __init__(self, drone_id: str, uri: str):
        super().__init__(drone_id)
        self.uri = uri
        self.scf = None

    def connect(self):
        import cflib.crtp
        from cflib.crazyflie import Crazyflie
        from cflib.crazyflie.syncCrazyflie import SyncCrazyflie

        cflib.crtp.init_drivers()
        self.scf = SyncCrazyflie(self.uri, cf=Crazyflie(rw_cache="./cache"))
        self.scf.open_link()

    @property
    def _hlc(self):
        return self.scf.cf.high_level_commander

    def takeoff(self, height, duration): self._hlc.takeoff(height, duration)
    def go_to(self, x, y, z, duration): self._hlc.go_to(x, y, z, 0, duration)
    def land(self, duration): self._hlc.land(0.0, duration)
    def set_led(self, color): pass  # TODO: LED-deck
    def close(self):
        if self.scf:
            self.scf.close_link()
