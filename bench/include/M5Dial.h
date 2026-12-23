// Banc d'essai : la partie de la librairie M5Dial utilisée par le projet, avec les mêmes noms.
// Une fonction absente ici provoque une erreur de compilation : elle ne sera jamais ignorée en silence.
#pragma once
#include "Arduino.h"
#include <ctime>
HOST(draw) void host_draw(int op, double a, double b, double c, double d, double e, double f, int color);
HOST(text) void host_text(const char *text, int size, double x, double y, int datum, double scale, int fg, int bg, int font);
HOST(text_width) int host_text_width(const char *text, int size, int font, double scale, int cursor);
HOST(encoder) int host_encoder();
HOST(card) int host_card(void *uid);
HOST(card_halt) void host_card_halt();
HOST(rtc_get) int host_rtc_get(int part);
HOST(rtc_set) void host_rtc_set(int year, int month, int day, int hours, int minutes, int seconds);
HOST(sprite) void host_sprite(int op, int id, double a, double b, double c);
HOST(touch) int host_touch(int what);

enum textdatum_t : uint8_t { top_left = 0, top_center = 1, top_right = 2, middle_left = 4, middle_center = 5, middle_right = 6, bottom_left = 8, bottom_center = 9, bottom_right = 10, baseline_left = 16, baseline_center = 17, baseline_right = 18 };
constexpr textdatum_t TL_DATUM = top_left, TC_DATUM = top_center, TR_DATUM = top_right, ML_DATUM = middle_left, MC_DATUM = middle_center, MR_DATUM = middle_right, BL_DATUM = bottom_left, BC_DATUM = bottom_center, BR_DATUM = bottom_right;
constexpr int TFT_BLACK = 0x0000, TFT_WHITE = 0xFFFF, TFT_RED = 0xF800, TFT_GREEN = 0x07E0, TFT_BLUE = 0x001F, TFT_YELLOW = 0xFFE0, TFT_CYAN = 0x07FF, TFT_MAGENTA = 0xF81F, TFT_ORANGE = 0xFDA0, TFT_DARKGREY = 0x7BEF, TFT_LIGHTGREY = 0xD69A, TFT_NAVY = 0x000F, TFT_PURPLE = 0x780F, TFT_PINK = 0xFE19, TFT_DARKGREEN = 0x03E0, TFT_DARKCYAN = 0x03EF, TFT_MAROON = 0x7800, TFT_OLIVE = 0x7BE0, TFT_GREENYELLOW = 0xB7E0, TFT_BROWN = 0x9A60, TFT_GOLD = 0xFEA0, TFT_SILVER = 0xC618, TFT_SKYBLUE = 0x867D, TFT_VIOLET = 0x915C;
constexpr int BLACK = TFT_BLACK, WHITE = TFT_WHITE, RED = TFT_RED, GREEN = TFT_GREEN, BLUE = TFT_BLUE, YELLOW = TFT_YELLOW, ORANGE = TFT_ORANGE;

// Comme dans M5GFX : un uint32_t est une couleur sur 24 bits, les autres entiers sont en RGB565.
struct Color {
  int value;
  Color(int v) : value(v & 0xFFFF) {}
  Color(uint16_t v) : value(v) {}
  Color(uint32_t v) : value(((v >> 8) & 0xF800) | ((v >> 5) & 0x07E0) | ((v >> 3) & 0x001F)) {}
};

// Mêmes polices que M5GFX, au point près. Numéro dans bench/fonts.js, hauteur, interligne.
struct Font { int id, height, line; };
namespace fonts {
inline const Font Font0{0, 8, 8}, Font2{1, 16, 16}, Font4{2, 26, 26}, Font6{3, 48, 48}, Font7{4, 48, 48}, Font8{5, 75, 75}, DejaVu9{6, 10, 10}, DejaVu12{7, 13, 13}, DejaVu18{8, 18, 18}, DejaVu24{9, 25, 25}, DejaVu40{10, 42, 42}, DejaVu56{11, 58, 58}, DejaVu72{12, 75, 75}, Orbitron_Light_24{13, 30, 24}, Orbitron_Light_32{14, 41, 32}, FreeSans9pt7b{15, 18, 22}, FreeSans12pt7b{16, 23, 29}, FreeSans18pt7b{17, 35, 42}, FreeSans24pt7b{18, 45, 56}, FreeSansBold9pt7b{19, 18, 22}, FreeSansBold12pt7b{20, 23, 29}, FreeSansBold18pt7b{21, 33, 42}, FreeSansBold24pt7b{22, 47, 56};
}

// Surface de dessin : l'écran (numéro 0) ou une image en mémoire, le sprite.
class LovyanGFX : public Print {
public:
  int width() const { return w_; }
  int height() const { return h_; }
  static uint16_t color565(uint8_t r, uint8_t g, uint8_t b) { return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3); }
  static uint32_t color888(uint8_t r, uint8_t g, uint8_t b) { return (r << 16) | (g << 8) | b; }
  void setBrightness(uint8_t v) { brightness_ = v; host_draw(0, v, 0, 0, 0, 0, 0, 0); }
  uint8_t getBrightness() const { return brightness_; }
  void sleep() { host_draw(0, 0, 0, 0, 0, 0, 0, 0); }  // écran noir, réglage gardé
  void wakeup() { setBrightness(brightness_); }
  void fillScreen(Color c) { fillRect(0, 0, w_, h_, c); }
  void clear(Color c = TFT_BLACK) { fillScreen(c); }
  void fillRect(int x, int y, int w, int h, Color c) { shape(1, x, y, w, h, 0, 0, c.value); }
  void drawRect(int x, int y, int w, int h, Color c) { shape(2, x, y, w, h, 0, 0, c.value); }
  void fillRoundRect(int x, int y, int w, int h, int r, Color c) { shape(1, x, y, w, h, r, 0, c.value); }
  void drawRoundRect(int x, int y, int w, int h, int r, Color c) { shape(2, x, y, w, h, r, 0, c.value); }
  void fillCircle(int x, int y, int r, Color c) { shape(3, x, y, r, 0, 0, 0, c.value); }
  void drawCircle(int x, int y, int r, Color c) { shape(4, x, y, r, 0, 0, 0, c.value); }
  void drawLine(int x0, int y0, int x1, int y1, Color c) { shape(5, x0, y0, x1, y1, 0, 0, c.value); }
  void drawFastHLine(int x, int y, int w, Color c) { fillRect(x, y, w, 1, c); }
  void drawFastVLine(int x, int y, int h, Color c) { fillRect(x, y, 1, h, c); }
  void drawPixel(int x, int y, Color c) { fillRect(x, y, 1, 1, c); }
  void fillArc(int x, int y, int r0, int r1, float a0, float a1, Color c) { shape(6, x, y, r0, r1, a0, a1, c.value); }
  void drawArc(int x, int y, int r0, int r1, float a0, float a1, Color c) { shape(11, x, y, r0, r1, a0, a1, c.value); }
  void fillTriangle(int x0, int y0, int x1, int y1, int x2, int y2, Color c) { shape(7, x0, y0, x1, y1, x2, y2, c.value); }
  void drawTriangle(int x0, int y0, int x1, int y1, int x2, int y2, Color c) { shape(8, x0, y0, x1, y1, x2, y2, c.value); }
  void fillEllipse(int x, int y, int rx, int ry, Color c) { shape(9, x, y, rx, ry, 0, 0, c.value); }
  void drawEllipse(int x, int y, int rx, int ry, Color c) { shape(10, x, y, rx, ry, 0, 0, c.value); }
  void fillSmoothCircle(int x, int y, int r, Color c) { fillCircle(x, y, r, c); }
  void fillSmoothRoundRect(int x, int y, int w, int h, int r, Color c) { fillRoundRect(x, y, w, h, r, c); }
  void startWrite() {}
  void endWrite() {}
  void setTextDatum(textdatum_t d) { datum_ = d; }
  void setTextSize(float s) { size_ = s; }
  void setFont(const Font *f) { font_ = f ? f : &fonts::Font0; }
  void setTextWrap(bool x, bool = false) { wrap_ = x; }
  void setTextFont(const Font *f) { setFont(f); }
  void setTextColor(Color fg) { fg_ = fg.value; bg_ = -1; }
  void setTextColor(Color fg, Color bg) { fg_ = fg.value; bg_ = bg.value; }
  void setCursor(int x, int y) { cx_ = x; cy_ = y; }
  int getCursorX() const { return cx_; }
  int getCursorY() const { return cy_; }
  int textWidth(const String &s) const { return textWidth(s.c_str()); }
  int textWidth(const char *s) const { return host_text_width(s, (int)strlen(s), font_->id, size_, 0); }
  int fontHeight() const { return (int)(font_->height * size_); }
  void drawString(const char *s, int x, int y) { write(s, (int)strlen(s), x, y, datum_); }
  void drawCentreString(const String &s, int x, int y) { write(s.c_str(), (int)s.size(), x, y, top_center); }
  void drawCenterString(const String &s, int x, int y) { drawCentreString(s, x, y); }
  void drawRightString(const String &s, int x, int y) { write(s.c_str(), (int)s.size(), x, y, top_right); }
  void drawString(const std::string &s, int x, int y) { drawString(s.c_str(), x, y); }
  void drawNumber(long v, int x, int y) { drawString(std::to_string(v), x, y); }
  void drawFloat(float v, uint8_t digits, int x, int y) { drawString(String(v, digits), x, y); }
  void emit(const char *data, size_t size) override {
    size_t from = 0;  // début du morceau de texte pas encore dessiné
    int x = cx_;
    auto show = [&](size_t to) { if (to > from) write(data + from, (int)(to - from), cx_, cy_, top_left); from = to; cx_ = x; };
    auto newLine = [&] { cx_ = x = 0; cy_ += (int)(font_->line * size_); };
    for (size_t i = 0, next; i < size; i = next) {
      next = i + 1;
      if (data[i] == '\r') { show(i); from = next; continue; }
      if (data[i] == '\n') { show(i); from = next; newLine(); continue; }
      while (next < size && (data[next] & 0xC0) == 0x80) next++;  // suite d'un caractère UTF-8
      if (wrap_ && x + host_text_width(data + i, (int)(next - i), font_->id, size_, 0) > w_) { show(i); newLine(); }  // retour à la ligne automatique
      x += host_text_width(data + i, (int)(next - i), font_->id, size_, 1);
    }
    show(size);
  }
protected:
  LovyanGFX(int id, int w, int h) : id_(id), w_(w), h_(h) {}
  int id_, w_, h_;
private:
  uint8_t brightness_ = 127;
  // Chaque ordre part vers la surface de cet objet.
  void aim() { static int current = 0; if (current != id_) host_sprite(3, current = id_, 0, 0, 0); }
  void shape(int op, double a, double b, double c, double d, double e, double f, int color) { aim(); host_draw(op, a, b, c, d, e, f, color); }
  void write(const char *s, int n, int x, int y, textdatum_t datum) { aim(); host_text(s, n, x, y, datum, size_, fg_, bg_, font_->id); }
  textdatum_t datum_ = top_left;
  float size_ = 1;
  const Font *font_ = &fonts::Font0;
  bool wrap_ = true;
  int fg_ = TFT_WHITE, bg_ = -1, cx_ = 0, cy_ = 0;
};
class M5GFX : public LovyanGFX {
public:
  M5GFX() : LovyanGFX(0, 240, 240) {}
  void setRotation(uint8_t r) { rotation_ = r & 3; host_draw(12, rotation_, 0, 0, 0, 0, 0, 0); }
  uint8_t getRotation() const { return rotation_; }
private:
  uint8_t rotation_ = 0;
};
// Dessine en mémoire, puis montre l'image d'un coup : aucun scintillement.
class M5Canvas : public LovyanGFX {
public:
  M5Canvas(LovyanGFX * = nullptr) : LovyanGFX(next(), 0, 0) {}
  ~M5Canvas() { deleteSprite(); }
  M5Canvas(const M5Canvas &) = delete;
  void setColorDepth(int) {}
  void setPsram(bool) {}
  void *createSprite(int w, int h) { w_ = w; h_ = h; host_sprite(0, id_, w, h, 0); return this; }
  void deleteSprite() { if (w_) host_sprite(2, id_, 0, 0, 0); w_ = h_ = 0; }
  void fillSprite(Color c) { fillScreen(c); }
  void pushSprite(int x, int y) { host_sprite(1, id_, x, y, -1); }
  void pushSprite(int x, int y, Color transparent) { host_sprite(1, id_, x, y, transparent.value); }
  void pushSprite(M5GFX *, int x, int y) { pushSprite(x, y); }
  void pushSprite(M5GFX *, int x, int y, Color transparent) { pushSprite(x, y, transparent); }
private:
  static int next() { static int last = 0; return ++last; }
};

// Un changement n'est vu qu'au moment de update(), comme sur la carte.
class Button_Class {
public:
  void refresh(bool down, uint32_t now) {
    if (decided_) { decided_ = false; clicks_ = 0; }
    pressed_ = down && !down_; released_ = !down && down_; clicked_ = released_ && now - since_ < hold_; held_ = false;
    if (pressed_ || released_) { length_ = now - since_; since_ = now; holdSent_ = false; }
    down_ = down;
    if (clicked_) clicks_++;
    if (down_ && !holdSent_ && now - since_ >= hold_) { held_ = holdSent_ = true; clicks_ = 0; }
    if (!down_ && clicks_ && now - since_ >= hold_) decided_ = true;  // plus de clic à attendre
    now_ = now;
  }
  bool isPressed() const { return down_; }
  bool isReleased() const { return !down_; }
  bool wasPressed() const { return pressed_; }
  bool wasReleased() const { return released_; }
  bool wasClicked() const { return clicked_; }
  bool wasHold() const { return held_; }
  bool wasSingleClicked() const { return decided_ && clicks_ == 1; }
  bool wasDoubleClicked() const { return decided_ && clicks_ == 2; }
  bool wasDecideClickCount() const { return decided_; }
  uint8_t getClickCount() const { return clicks_; }
  void setHoldThresh(uint32_t ms) { hold_ = ms; }
  void setDebounceThresh(uint32_t) {}
  bool isHolding() const { return down_ && now_ - since_ >= hold_; }
  bool pressedFor(uint32_t ms) const { return down_ && now_ - since_ >= ms; }
  bool releasedFor(uint32_t ms) const { return !down_ && now_ - since_ >= ms; }
  bool wasReleaseFor(uint32_t ms) const { return released_ && length_ >= ms; }
private:
  bool down_ = false, pressed_ = false, released_ = false, clicked_ = false, held_ = false, holdSent_ = false, decided_ = false;
  uint8_t clicks_ = 0;
  uint32_t since_ = 0, now_ = 0, length_ = 0, hold_ = 500;
};

struct touch_detail_t {
  int16_t x = 0, y = 0, prev_x = 0, prev_y = 0, base_x = 0, base_y = 0;
  bool down = false, before = false, held = false, holdStart = false, moved = false;
  int deltaX() const { return x - prev_x; }
  int deltaY() const { return y - prev_y; }
  int distanceX() const { return x - base_x; }
  int distanceY() const { return y - base_y; }
  bool isPressed() const { return down; }
  bool isReleased() const { return !down; }
  bool wasPressed() const { return down && !before; }
  bool wasReleased() const { return !down && before; }
  bool wasClicked() const { return wasReleased() && !held && !moved; }
  bool isHolding() const { return down && held; }
  bool wasHold() const { return holdStart; }
};
class Touch_Class {
public:
  void refresh(int rotation, uint32_t now) {
    auto &t = t_;
    t.before = t.down; t.down = host_touch(0); t.holdStart = false; t.prev_x = t.x; t.prev_y = t.y;
    if (!t.down) return;
    int x = host_touch(1), y = host_touch(2);
    for (int i = 0; i < rotation; i++) { int old = x; x = y; y = 239 - old; }  // suit setRotation()
    t.x = x; t.y = y;
    if (!t.before) { t.base_x = t.prev_x = x; t.base_y = t.prev_y = y; t.held = t.moved = false; since_ = now; }
    if (abs(t.distanceX()) > flick_ || abs(t.distanceY()) > flick_) t.moved = true;
    if (!t.held && !t.moved && now - since_ >= hold_) t.held = t.holdStart = true;
  }
  uint8_t getCount() const { return t_.down; }
  touch_detail_t getDetail(int = 0) const { return t_; }
  void setHoldThresh(uint16_t ms) { hold_ = ms; }
  void setFlickThresh(uint16_t distance) { flick_ = distance; }
private:
  touch_detail_t t_;
  uint32_t since_ = 0, hold_ = 500;
  int flick_ = 8;
};

// 64 transitions par tour, 4 par cran. Lu par interruption : aucun cran perdu pendant un delay().
class ENCODER {
public:
  void enable(bool on) { on_ = on; }
  long read() { return on_ ? host_encoder() - origin_ : 0; }
  long readAndReset() { long v = read(); write(0); return v; }
  void write(long v) { origin_ = host_encoder() - v; }
private:
  bool on_ = false;
  long origin_ = 0;
};
class Speaker_Class {
public:
  bool tone(float frequency, uint32_t ms = 1000) { if (volume_) host_tone(frequency, ms); return true; }
  void stop() { host_tone(0, 0); }
  void setVolume(uint8_t v) { volume_ = v; }
  uint8_t getVolume() const { return volume_; }
private:
  uint8_t volume_ = 64;
};

class Power_Class {
public:
  void powerOff() { digitalWrite(46, LOW); delay(1); }
};

// Lecteur interne WS1850S. Il lit le numéro des cartes ; leurs blocs de mémoire ne sont pas simulés.
class MFRC522 {
public:
  enum PICC_Type : uint8_t { PICC_TYPE_UNKNOWN, PICC_TYPE_ISO_14443_4, PICC_TYPE_ISO_18092, PICC_TYPE_MIFARE_MINI, PICC_TYPE_MIFARE_1K, PICC_TYPE_MIFARE_4K, PICC_TYPE_MIFARE_UL };
  struct Uid { uint8_t size = 0, uidByte[10] = {}, sak = 0; } uid;
  void begin() { on_ = true; }
  bool PICC_IsNewCardPresent() { uint8_t id[4]; return on_ && host_card(id) > 0; }
  bool PICC_ReadCardSerial() { uid.size = on_ ? host_card(uid.uidByte) : 0; uid.sak = 0x08; return uid.size > 0; }
  void PICC_HaltA() { host_card_halt(); }
  void PCD_StopCrypto1() {}
  static uint8_t PICC_GetType(uint8_t sak) { return sak == 0x08 ? PICC_TYPE_MIFARE_1K : PICC_TYPE_UNKNOWN; }
  static const char *PICC_GetTypeName(uint8_t type) { return type == PICC_TYPE_MIFARE_1K ? "MIFARE 1KB" : "Unknown type"; }
private:
  bool on_ = false;
};

namespace m5 {
struct rtc_time_t { int8_t hours = -1, minutes = -1, seconds = -1; };
struct rtc_date_t { int16_t year = 2000; int8_t month = 1, date = -1, weekDay = -1; };
struct rtc_datetime_t { rtc_date_t date; rtc_time_t time; };
class RTC8563_Class {
public:
  bool isEnabled() const { return true; }
  rtc_datetime_t getDateTime() const {
    auto p = host_rtc_get;
    return {{(int16_t)p(0), (int8_t)p(1), (int8_t)p(2), (int8_t)p(3)}, {(int8_t)p(4), (int8_t)p(5), (int8_t)p(6)}};
  }
  rtc_date_t getDate() const { return getDateTime().date; }
  rtc_time_t getTime() const { return getDateTime().time; }
  void setDateTime(const rtc_datetime_t &v) { host_rtc_set(v.date.year, v.date.month, v.date.date, v.time.hours, v.time.minutes, v.time.seconds); }
  bool setDateTime(const tm *t) { if (t) host_rtc_set(t->tm_year + 1900, t->tm_mon + 1, t->tm_mday, t->tm_hour, t->tm_min, t->tm_sec); return t; }
  void setDate(const rtc_date_t &d) { setDateTime({d, getTime()}); }
  void setTime(const rtc_time_t &t) { setDateTime({getDate(), t}); }
};
}

struct M5Config { uint32_t serial_baudrate = 115200; bool clear_display = true; };
// M5 et M5Dial désignent les mêmes composants, comme dans la vraie librairie.
class M5Unified {
public:
  M5GFX Display;
  M5GFX &Lcd = Display;
  Button_Class BtnA;
  Touch_Class Touch;
  Speaker_Class Speaker;
  Power_Class Power;
  m5::RTC8563_Class Rtc;
  M5Config config() const { return {}; }
  void begin(M5Config cfg = {}) {
    pinMode(42, INPUT);
    pinMode(46, OUTPUT);  // begin() maintient l'alimentation
    digitalWrite(46, HIGH);
    Display.setBrightness(127);
    if (cfg.clear_display) Display.clear();
  }
  void update() { BtnA.refresh(digitalRead(42) == LOW, millis()); Touch.refresh(Display.getRotation(), millis()); }
};
inline M5Unified M5;

class M5DialDevice {
public:
  M5GFX &Display = M5.Display, &Lcd = M5.Display;
  Button_Class &BtnA = M5.BtnA;
  Touch_Class &Touch = M5.Touch;
  Speaker_Class &Speaker = M5.Speaker;
  Power_Class &Power = M5.Power;
  m5::RTC8563_Class &Rtc = M5.Rtc;
  ENCODER Encoder;
  MFRC522 Rfid;
  void begin(bool encoder = false, bool rfid = false) { begin(M5Config{}, encoder, rfid); }
  void begin(M5Config cfg, bool encoder = false, bool rfid = false) {
    M5.begin(cfg);
    Encoder.enable(encoder);
    if (rfid) Rfid.begin();
  }
  void update() { M5.update(); }
};
inline M5DialDevice M5Dial;
