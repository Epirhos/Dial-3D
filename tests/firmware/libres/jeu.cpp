// Programme personnel : une balle rebondit, dessinée dans un sprite.
#include <M5Unified.h>
#include <M5Dial.h>
#include <vector>
struct Ball { float x, y, dx, dy; uint16_t color; };
std::vector<Ball> balls;
M5Canvas canvas(&M5Dial.Display);
int score = 0;
String title = "Score ";
void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, false);
  Serial.begin(115200);
  canvas.setColorDepth(8);
  canvas.createSprite(M5Dial.Display.width(), M5Dial.Display.height());
  canvas.setTextDatum(middle_center);
  randomSeed(42);
  for (int i = 0; i < 5; i++) balls.push_back({random(60, 180) * 1.0f, random(60, 180) * 1.0f, random(-3, 4) + 0.5f, 1.5f, TFT_ORANGE});
}
void loop() {
  M5Dial.update();
  canvas.fillSprite(TFT_BLACK);
  for (auto &b : balls) {
    b.x += b.dx; b.y += b.dy;
    if (sq(b.x - 120) + sq(b.y - 120) > sq(110)) { b.dx = -b.dx; b.dy = -b.dy; score++; }
    canvas.fillCircle(b.x, b.y, 8, b.color);
  }
  canvas.fillTriangle(120, 20, 110, 40, 130, 40, TFT_GREEN);
  String line = title; line += score; line += '!';
  canvas.setTextColor(WHITE); canvas.setTextSize(2);
  canvas.drawString(line, 120, 200);
  canvas.pushSprite(0, 0);
  if (M5Dial.BtnA.wasDoubleClicked()) Serial.println("double");
  if (M5Dial.BtnA.wasSingleClicked()) Serial.println("simple");
  auto t = M5.Touch.getDetail();
  if (t.wasPressed()) Serial.printf("doigt %d %d\n", t.x, t.y);
  if (M5Dial.BtnA.wasHold()) { Serial.println("redemarre"); ESP.restart(); }
  delay(16);
}
