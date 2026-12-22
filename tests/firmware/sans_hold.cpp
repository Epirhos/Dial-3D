#include <M5Dial.h>
// Fautif : lache HOLD, ne compte pas, ne fait pas de bruit.
void setup() { M5Dial.begin(M5.config(), true); digitalWrite(46, LOW); M5Dial.Display.drawString("40", 120, 120); }
void loop() { M5Dial.update(); }
