# Exemple : lire les capteurs. Choisis leurs valeurs dans le panneau « Capteurs ».
import M5
from M5 import *
from hardware import I2C, Pin, RFID, RTC
from unit import AngleUnit, ENVUnit
import time

M5.begin()
rfid = RFID()                                      # lecteur interne
clock = RTC()                                      # horloge interne
i2c = I2C(0, scl=Pin(15), sda=Pin(13), freq=100000)  # port A
angle = AngleUnit((1, 2))                          # port B
Lcd.setTextSize(2)
last = 0

while True:
    M5.update()

    if rfid.is_new_card_present():
        uid = rfid.read_card_uid()
        if uid:
            print("Carte :", " ".join("%02X" % b for b in uid))
            rfid.close()
            Speaker.tone(4000, 50)

    if time.ticks_diff(time.ticks_ms(), last) > 500:
        last = time.ticks_ms()
        now = clock.local_datetime()
        Lcd.drawString("%02d:%02d:%02d" % (now[4], now[5], now[6]), 72, 60)
        try:
            text = "%.1f C  " % ENVUnit(i2c, type=3).read_temperature()
        except OSError:
            text = "Port A ?"
        Lcd.drawString(text, 72, 105)
        Lcd.drawString("%.2f V" % angle.get_voltage(), 72, 150)
