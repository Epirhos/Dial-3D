// Exemple : lire les capteurs. Choisis leurs valeurs dans le panneau « Capteurs ».
#include <M5Dial.h>
#include <M5UnitENV.h>  // librairie M5Unit-ENV

SHT3X env;            // module ENV III, port A
bool envFound = false;
uint32_t last = 0;

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, true);  // encodeur et RFID
  M5Dial.Display.setTextDatum(middle_center);
  M5Dial.Display.setTextSize(2);
  M5Dial.Display.setTextColor(WHITE, BLACK);
  envFound = env.begin(&Wire, SHT3X_I2C_ADDR, 13, 15, 400000U);
}

void loop() {
  M5Dial.update();

  if (M5Dial.Rfid.PICC_IsNewCardPresent() && M5Dial.Rfid.PICC_ReadCardSerial()) {
    Serial.print("Carte :");
    for (byte i = 0; i < M5Dial.Rfid.uid.size; i++) Serial.printf(" %02X", M5Dial.Rfid.uid.uidByte[i]);
    Serial.println();
    M5Dial.Rfid.PICC_HaltA();
    M5Dial.Speaker.tone(4000, 50);
  }

  if (millis() - last > 500) {
    last = millis();
    auto now = M5Dial.Rtc.getTime();
    char text[24];
    snprintf(text, sizeof text, "%02d:%02d:%02d", now.hours, now.minutes, now.seconds);
    M5Dial.Display.drawString(text, 120, 70);
    if (envFound && env.update()) snprintf(text, sizeof text, "%.1f C  ", env.cTemp);
    else snprintf(text, sizeof text, "Port A ?");
    M5Dial.Display.drawString(text, 120, 115);
    snprintf(text, sizeof text, "%.2f V", analogReadMilliVolts(1) / 1000.0);  // port B, G1
    M5Dial.Display.drawString(text, 120, 160);
  }
}
