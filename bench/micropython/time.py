from _bench import advance, host

_PERIOD = 1 << 30


def ticks_us():
    advance(10)
    return int(host.micros()) % _PERIOD


def ticks_ms():
    advance(10)
    return int(host.micros() // 1000) % _PERIOD


def ticks_cpu():
    return ticks_us()


def ticks_add(t, delta):
    return (t + delta) % _PERIOD


def ticks_diff(a, b):
    return ((a - b + _PERIOD // 2) % _PERIOD) - _PERIOD // 2


def sleep_us(us):
    advance(max(0, us))


def sleep_ms(ms):
    advance(max(0, ms) * 1000)


def sleep(s):
    advance(max(0, s) * 1000000)


# Comme MicroPython sur ESP32 : les secondes se comptent depuis le 1er janvier 2000.
def _days(y, mo, d):
    y -= mo <= 2
    era = y // 400
    return era * 146097 + (y % 400) * 365 + (y % 400) // 4 - (y % 400) // 100 + (153 * (mo + (-3 if mo > 2 else 9)) + 2) // 5 + d - 730426


def mktime(t):
    return _days(t[0], t[1], t[2]) * 86400 + t[3] * 3600 + t[4] * 60 + t[5]


def time():
    y, mo, d, _, h, mi, s = (host.rtc_get(i, True) for i in range(7))
    return mktime((y, mo, d, h, mi, s))


def _split(secs):
    days = secs // 86400
    y = 2000 + days // 366
    while _days(y + 1, 1, 1) <= days:
        y += 1
    mo = 12
    while _days(y, mo, 1) > days:
        mo -= 1
    rest = secs % 86400
    return y, mo, days - _days(y, mo, 1) + 1, (days + 6) % 7, rest // 3600, rest // 60 % 60, rest % 60


def gmtime(secs=None):
    return localtime(time() if secs is None else secs)


def localtime(secs=None):
    y, mo, d, wd, h, mi, s = _split(int(secs)) if secs is not None else (host.rtc_get(i, False) for i in range(7))
    leap = y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
    yearday = (0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)[mo - 1] + d + (1 if leap and mo > 2 else 0)
    return (y, mo, d, h, mi, s, (wd + 6) % 7, yearday)
