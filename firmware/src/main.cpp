// Ton programme pour le M5Stack Dial. Ce fichier est le même sur le banc d'essai et sur la carte.
#include <M5Dial.h>

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, false);  // encodeur : oui, RFID : non. Met aussi HOLD (G46) à 1.

  M5Dial.Display.setTextDatum(middle_center);
  M5Dial.Display.setTextSize(3);
  M5Dial.Display.drawString("Pret", 120, 120);
  Serial.println("Programme demarre");
}

void loop() {
  M5Dial.update();
  // À toi : lis la bague, compte les points de vie, affiche-les.
}
