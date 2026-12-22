from _bench import SENSOR, host, timers


def reset():
    host.reset()
    raise SystemExit


class Timer:
    ONE_SHOT = 0
    PERIODIC = 1

    def __init__(self, id=-1, **options):
        self.id = id
        if options:
            self.init(**options)

    def init(self, *, mode=PERIODIC, freq=-1, period=-1, callback=None):
        self.deinit()
        self._every = int(1000000 / freq) if freq > 0 else max(1, period) * 1000
        self._mode, self._callback, self._next = mode, callback, host.micros() + self._every
        timers.append(self)

    def deinit(self):
        if self in timers:
            timers.remove(self)

    def _fire(self):
        if self._mode == self.ONE_SHOT:
            self.deinit()
        else:
            self._next += self._every
        if self._callback:
            self._callback(self)


class Pin:
    IN = 1
    OUT = 3
    PULL_UP = 2
    PULL_DOWN = 1

    def __init__(self, id, mode=-1, pull=-1, value=None):
        self._id = id
        if value is not None:
            self.value(value)
        if mode != -1:
            host.pin_mode(id, mode)

    def value(self, v=None):
        if v is None:
            return host.pin_read(self._id)
        host.pin_write(self._id, 1 if v else 0)

    __call__ = value

    def on(self):
        self.value(1)

    def off(self):
        self.value(0)


class ADC:
    ATTN_0DB = 0
    ATTN_2_5DB = 1
    ATTN_6DB = 2
    ATTN_11DB = 3

    def __init__(self, pin, atten=ATTN_11DB):
        self._id = pin._id if isinstance(pin, Pin) else pin

    def atten(self, value):
        pass

    def read(self):  # 0 à 4095
        return host.analog_read(self._id)

    def read_u16(self):
        return self.read() * 65535 // 4095

    def read_uv(self):
        return self.read() * 3300000 // 4095


class I2C:
    # Limité à la recherche d'adresses : bus interne (G11, G12) et port A (G13, G15).
    def __init__(self, id, *, scl, sda, freq=400000, timeout=50000):
        self._pins = (sda._id, scl._id)

    def scan(self):
        if self._pins == (13, 15):
            return [0x44, 0x70] if host.sensor(SENSOR.env) else []
        return [0x28, 0x38, 0x51] if self._pins == (11, 12) else []


class RTC:
    # Semaine : 0 = lundi. datetime() est en UTC, local_datetime() à l'heure du PC.
    def _access(self, value, utc):
        if value is None:
            y, mo, d, wd, h, mi, s = (host.rtc_get(i, utc) for i in range(7))
            return (y, mo, d, (wd + 6) % 7, h, mi, s, 0)
        y, mo, d, _, h, mi, s, _ = value
        host.rtc_set(utc, y, mo, d, h, mi, s)

    def datetime(self, value=None):
        return self._access(value, True)

    def local_datetime(self, value=None):
        return self._access(value, False)

    def init(self, value):
        y, mo, d, h, mi, s, _, us = value
        self.datetime((y, mo, d, 0, h, mi, s, us))
