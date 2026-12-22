# Programme personnel : un minuteur avec une minuterie, des widgets et un canvas.
import json, random, time
import M5
from M5 import *
from machine import Timer

ticks = 0
def tick(t):
    global ticks
    ticks += 1

M5.begin()
Widgets.fillScreen(0x102030)
title = Widgets.Label("Minuteur", 60, 30, 1.0, 0xFFFFFF, 0x102030, Widgets.FONTS.DejaVu18)
dot = Widgets.Circle(120, 120, 20, 0xFFFFFF, 0xFF8800)
bar = Widgets.Rectangle(60, 170, 100, 10)
arrow = Widgets.Triangle(120, 60, 110, 80, 130, 80)
line = Widgets.Line(0, 120, 240, 120, 0x00FF00)
canvas = Lcd.newCanvas(80, 40, 16, True)
timer = Timer(0)
timer.init(period=100, mode=Timer.PERIODIC, callback=tick)
Timer(1).init(period=250, mode=Timer.ONE_SHOT, callback=lambda t: print("une fois", ticks))
time.sleep(1)  # la minuterie doit avancer pendant l'attente
print("tics", ticks)
print(json.dumps({"de": 1 <= random.randint(1, 6) <= 6}))
s = time.time()
print("date", time.localtime(0)[:6], time.gmtime(s)[0] >= 2025, time.mktime(time.gmtime(s)) == s)
while ticks < 20:
    M5.update()
    canvas.fillScreen(0)
    canvas.drawCenterString(str(ticks), 40, 5)
    canvas.push(80, 100)
    dot.setCursor(100 + ticks, 120)
    if BtnA.wasDoubleClicked():
        print("double")
timer.deinit()
Lcd.setRotation(1)
M5.update()
print("doigt", Touch.getX(), Touch.getY())
