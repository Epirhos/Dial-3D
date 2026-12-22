#include <M5Dial.h>

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, true);  // bague, lecteur RFID
}

void loop() {
  M5Dial.update();
}
