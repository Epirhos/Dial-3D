// Programme de référence qui sert à tester le banc lui-même.
#include <M5Dial.h>
#include <Preferences.h>
static Preferences prefs;
static int life = 40;
static long last = 0;
static void draw() { M5Dial.Display.fillRect(40, 80, 160, 80, TFT_BLACK); M5Dial.Display.drawNumber(life, 120, 120); }
void setup() {
  auto cfg = M5.config(); M5Dial.begin(cfg, true, false);
  M5Dial.Display.setTextDatum(middle_center); M5Dial.Display.setTextSize(6);
  prefs.begin("mtg", false); prefs.putInt("starts", prefs.getInt("starts", 0) + 1);
  draw();
}
void loop() {
  M5Dial.update();
  long detent = M5Dial.Encoder.read() / 4;
  if (detent != last) { life += detent - last; last = detent; M5Dial.Speaker.tone(4000, 10); draw(); }
  if (M5Dial.BtnA.wasPressed()) { life = 40; draw(); }
  auto t = M5Dial.Touch.getDetail(); if (t.wasPressed()) Serial.printf("touch %d %d\n", t.x, t.y);
  if (Serial.available()) { String s = Serial.readStringUntil('\n'); s.trim(); if (s == "etat") Serial.println("vie=" + String(life) + " starts=" + String(prefs.getInt("starts"))); if (s == "stop") M5Dial.Power.powerOff(); if (s == "dodo") delay(1000); }
}
