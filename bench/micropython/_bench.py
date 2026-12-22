# Lien entre les modules simulés et le Dial (bench/python_runtime.js).
import _dial as host


class SENSOR:  # même ordre que bench/sensors.js
    card, env, temperature, humidity, pressure = range(5)


timers = []  # minuteries actives, voir machine.Timer
_firing = False


def _pass(us):
    # Laisse passer du temps. Si l'appareil vient d'être éteint, le programme s'arrête net.
    if not host.advance(us):
        raise SystemExit


def advance(us):
    # Une minuterie se déclenche au bon moment, même au milieu d'une longue attente.
    global _firing
    if not timers or _firing:
        return _pass(us)
    end = host.micros() + us
    while timers:
        first = min(timers, key=lambda t: t._next)
        if first._next > end:
            break
        _pass(max(0, first._next - host.micros()))
        _firing = True
        try:
            first._fire()
        finally:
            _firing = False
    _pass(max(0, end - host.micros()))


def linger():
    # Le programme est fini, mais ses minuteries continuent, comme sur la carte.
    while timers:
        advance(1000)


def rgb565(c):
    return ((c >> 8) & 0xF800) | ((c >> 5) & 0x07E0) | ((c >> 3) & 0x001F)
