from _bench import host
from machine import ADC, I2C, RTC, Pin  # noqa: F401


class Rotary:
    # Mêmes méthodes que UIFlow2. Une unité = un cran = 4 transitions.
    def __init__(self):
        self._origin = self._detents()
        self._last = 0

    def _detents(self):
        return int(host.encoder() / 4)

    def _value(self):
        return self._detents() - self._origin

    def get_rotary_status(self):
        return self._value() != self._last

    def get_rotary_value(self):
        self._last = self._value()
        return self._last

    def get_rotary_increments(self):
        before = self._last
        return self.get_rotary_value() - before

    def set_rotary_value(self, val):
        self._origin = self._detents() - val
        self._last = val

    def reset_rotary_value(self):
        self.set_rotary_value(0)


class RFID:
    # Lit le numéro des cartes ; leurs blocs de mémoire ne sont pas simulés.
    def _uid(self):
        return [b for b in (host.card(i) for i in range(4)) if b >= 0]

    def is_new_card_present(self):
        return bool(self._uid())

    def read_card_uid(self):
        return bytes(self._uid()) or None

    def close(self):
        host.card_halt()
