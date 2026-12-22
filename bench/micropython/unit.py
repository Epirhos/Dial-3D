# Modules M5Stack à brancher sur les ports, avec les méthodes de UIFlow2.
from _bench import SENSOR, host
from machine import ADC, Pin


class ENVUnit:
    def __init__(self, i2c, type=3):
        if type != 3:
            raise NotImplementedError("Le simulateur ne connait que ENV III (type=3)")
        self._i2c = i2c
        self._check()

    def _check(self):
        if 0x44 not in self._i2c.scan():
            raise OSError(19, "ENODEV")

    def read_temperature(self):
        self._check()
        return host.sensor(SENSOR.temperature) / 100

    def read_humidity(self):
        self._check()
        return host.sensor(SENSOR.humidity) / 100

    def read_pressure(self):
        self._check()
        return host.sensor(SENSOR.pressure) / 10


class AngleUnit:
    def __init__(self, port):
        self._adc = ADC(Pin(port[0]), atten=ADC.ATTN_11DB)

    def get_voltage(self):
        return self._adc.read_uv() / 1000000

    def get_value(self):
        return self._adc.read_u16()


class LightUnit:
    def __init__(self, port):
        self._ain = ADC(Pin(port[0]), atten=ADC.ATTN_11DB)

    def get_analog_value(self):
        return self._ain.read_u16()

    def get_ohm(self):
        v = self._ain.read_uv() / 1000000
        return int(v * 10000 / (3.3 - v)) if v < 3.3 else 1 << 30


class PIRUnit:
    def __init__(self, port):
        self._pin = Pin(port[0], Pin.IN)

    def get_status(self):
        return bool(self._pin.value())
