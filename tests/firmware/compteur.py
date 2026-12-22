import M5
from M5 import *
from hardware import Rotary
from esp32 import NVS
import time

nvs = NVS("mtg")
M5.begin()
try:
    starts = nvs.get_i32("starts") + 1
except OSError:
    starts = 1
nvs.set_i32("starts", starts)
rotary = Rotary()
life = 40
label = Widgets.Label("40", 80, 90, 1.0, 0xFFFFFF, 0x000000, Widgets.FONTS.DejaVu56)
t0 = time.ticks_ms()
time.sleep_ms(50)
print("starts", starts, "slept", time.ticks_diff(time.ticks_ms(), t0))
while True:
    M5.update()
    if rotary.get_rotary_status():
        life += rotary.get_rotary_increments()
        Speaker.tone(4000, 10)
        label.setText(str(life))
    if BtnA.wasPressed():
        life = 40
        label.setText("40")
