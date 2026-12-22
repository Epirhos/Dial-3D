# Ton programme pour le M5Stack Dial, avec les modules de UIFlow2 (M5Stack).
import M5
from M5 import *
from hardware import Rotary

rotary = None
label = None


def setup():
    global rotary, label
    M5.begin()  # met aussi HOLD (G46) à 1
    Widgets.fillScreen(0x000000)
    label = Widgets.Label("Pret", 60, 100, 1.0, 0xFFFFFF, 0x000000, Widgets.FONTS.DejaVu40)
    rotary = Rotary()
    print("Programme demarre")


def loop():
    M5.update()
    # À toi : lis la bague, compte les points de vie, affiche-les.


setup()
while True:
    loop()
