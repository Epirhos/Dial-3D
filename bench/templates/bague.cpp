// Exemple : afficher la position de la bague. L'encodeur compte 4 par cran.
#include <M5Dial.h>

long previous = -1;

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, false);
  M5Dial.Display.setTextColor(GREEN);
  M5Dial.Display.setTextDatum(middle_center);
  M5Dial.Display.setTextFont(&fonts::Orbitron_Light_32);
  M5Dial.Display.setTextSize(2);
}

void loop() {
  M5Dial.update();
  long position = M5Dial.Encoder.read();
  if (position != previous) {
    previous = position;
    M5Dial.Speaker.tone(8000, 20);
    M5Dial.Display.clear();
    M5Dial.Display.drawString(String(position), 120, 120);
    Serial.println(position);
  }
  if (M5Dial.BtnA.wasPressed()) M5Dial.Encoder.readAndReset();
}
