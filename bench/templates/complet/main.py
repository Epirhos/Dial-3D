# Affiche un compteur réglé avec la bague. Le bouton le remet à zéro.
import M5
from M5 import *
from hardware import Rotary

from compteur import Compteur

M5.begin()
bague = Rotary()
compteur = Compteur(0, 100)
position = 0


def afficher():
    Lcd.fillScreen(0x000000)
    Lcd.setTextSize(4)
    Lcd.drawCenterString(str(compteur.valeur), 120, 104)


afficher()
while True:
    M5.update()
    nouvelle = bague.get_rotary_value()
    if nouvelle != position:
        compteur.ajouter(nouvelle - position)
        position = nouvelle
        afficher()
    if BtnA.wasPressed():
        compteur.valeur = 0
        afficher()
