// Banc d'essai : fonctions Arduino utiles au projet, reliées au Dial simulé (bench/runtime.js).
#pragma once
#ifndef __cplusplus
#include "ArduinoC.h"  // fichier .c : seulement les fonctions simples
#else
#include <algorithm>
#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

#define HOST(name) extern "C" __attribute__((import_module("host"), import_name(#name)))
HOST(micros) double host_micros();
HOST(random) double host_random();
HOST(restart) void host_restart();
HOST(tone) void host_tone(double frequency, double ms);
HOST(delay) void host_delay(double microseconds);
HOST(pin_mode) void host_pin_mode(int pin, int mode);
HOST(pin_write) void host_pin_write(int pin, int value);
HOST(pin_read) int host_pin_read(int pin);
HOST(analog_read) int host_analog_read(int pin);
HOST(sensor) int host_sensor(int index);
HOST(serial_write) void host_serial_write(const char *data, int size);
HOST(serial_read) int host_serial_read();
HOST(serial_available) int host_serial_available();

// Même ordre que bench/sensors.js.
enum { SENSOR_CARD, SENSOR_ENV, SENSOR_TEMPERATURE, SENSOR_HUMIDITY, SENSOR_PRESSURE };

enum { LOW = 0, HIGH = 1 };
enum { INPUT = 0x01, OUTPUT = 0x03, INPUT_PULLUP = 0x05, INPUT_PULLDOWN = 0x09 };
#define HEX 16
#define DEC 10
#define BIN 2
using byte = uint8_t;
using boolean = bool;
#define F(text) (text)
#define PROGMEM
#define IRAM_ATTR
using word = uint16_t;
using std::abs;
using std::isnan;
using std::max;
using std::min;
using std::round;
constexpr double PI = 3.1415926535897932, HALF_PI = PI / 2, TWO_PI = PI * 2, DEG_TO_RAD = PI / 180, RAD_TO_DEG = 180 / PI;
template <class T> auto sq(T v) { return v * v; }
template <class T> double radians(T v) { return v * DEG_TO_RAD; }
template <class T> double degrees(T v) { return v * RAD_TO_DEG; }
#define bitRead(value, bit) (((value) >> (bit)) & 1)
#define bitSet(value, bit) ((value) |= (1UL << (bit)))
#define bitClear(value, bit) ((value) &= ~(1UL << (bit)))
#define bitWrite(value, bit, on) ((on) ? bitSet(value, bit) : bitClear(value, bit))
#define bit(b) (1UL << (b))
#define lowByte(v) ((uint8_t)((v) & 0xff))
#define highByte(v) ((uint8_t)((v) >> 8))
inline bool isDigit(int c) { return c >= '0' && c <= '9'; }
inline bool isAlpha(int c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); }
inline bool isAlphaNumeric(int c) { return isDigit(c) || isAlpha(c); }
inline bool isSpace(int c) { return c == ' ' || (c >= 9 && c <= 13); }

// Sur l'ESP32, random() utilise le générateur matériel. Avec randomSeed(), la suite se répète.
inline uint32_t seed_ = 0;
inline void randomSeed(unsigned long seed) { seed_ = seed; }
inline uint32_t esp_random() { return (uint32_t)(host_random() * 4294967295.0); }
inline long random(long limit) {
  if (limit <= 0) return 0;
  if (!seed_) return esp_random() % limit;
  seed_ = seed_ * 1103515245u + 12345u;
  return (seed_ >> 8) % limit;
}
inline long random(long low, long high) { return low >= high ? low : low + random(high - low); }
template <class T, class A, class B> T constrain(T v, A lo, B hi) { return v < lo ? lo : v > hi ? hi : v; }
inline long map(long x, long a, long b, long c, long d) { return (x - a) * (d - c) / (b - a) + c; }

inline unsigned long micros() { return (unsigned long)(uint64_t)host_micros(); }
inline unsigned long millis() { return (unsigned long)(uint64_t)(host_micros() / 1000); }
inline void delay(uint32_t ms) { host_delay(ms * 1000.0); }
inline void delayMicroseconds(uint32_t us) { host_delay(us); }
inline void yield() {}
inline void pinMode(int pin, int mode) { host_pin_mode(pin, mode); }
inline void digitalWrite(int pin, int value) { host_pin_write(pin, value); }
inline int digitalRead(int pin) { return host_pin_read(pin); }
inline int analogRead(int pin) { return host_analog_read(pin); }  // 0 à 4095
inline uint32_t analogReadMilliVolts(int pin) { return host_analog_read(pin) * 3300 / 4095; }
inline void analogReadResolution(int) {}
// Le buzzer du Dial est sur G3. Une autre broche ne produit aucun son ici.
inline void tone(uint8_t pin, unsigned frequency, unsigned long ms = 0) { if (pin == 3) host_tone(frequency, ms ? ms : 1e6); }
inline void noTone(uint8_t pin) { if (pin == 3) host_tone(0, 0); }
struct EspClass { [[noreturn]] void restart() { host_restart(); __builtin_unreachable(); } };
inline EspClass ESP;

class String : public std::string {
public:
  String(const char *text = "") : std::string(text ? text : "") {}
  String(const std::string &text) : std::string(text) {}
  String(char c) : std::string(1, c) {}
  String(int v) : std::string(std::to_string(v)) {}
  String(unsigned v) : std::string(std::to_string(v)) {}
  String(long v) : std::string(std::to_string(v)) {}
  String(unsigned long v) : std::string(std::to_string(v)) {}
  String(long long v) : std::string(std::to_string(v)) {}
  String(unsigned long long v) : std::string(std::to_string(v)) {}
  String(unsigned v, int base) : String((long)v, base) {}
  String(unsigned long v, int base) : String((long)v, base) {}
  String(int v, int base) : String((long)v, base) {}
  String(long v, int base) {
    unsigned long n = v;
    do { insert(begin(), "0123456789abcdef"[n % base]); n /= base; } while (n);
  }
  String(double v, int digits = 2) { char b[48]; snprintf(b, sizeof b, "%.*f", digits, v); assign(b); }
  // std::string ajouterait le caractère numéro 5 au lieu du texte « 5 ».
  template <class T> String &operator+=(const T &v) { append(String(v)); return *this; }
  template <class T> bool concat(const T &v) { *this += v; return true; }
  char charAt(size_t i) const { return i < size() ? (*this)[i] : 0; }
  void setCharAt(size_t i, char c) { if (i < size()) (*this)[i] = c; }
  bool isEmpty() const { return empty(); }
  bool endsWith(const String &s) const { return size() >= s.size() && compare(size() - s.size(), npos, s) == 0; }
  bool equalsIgnoreCase(String s) const { String a = *this; a.toLowerCase(); s.toLowerCase(); return a == s; }
  int lastIndexOf(const String &s) const { auto i = rfind(s); return i == npos ? -1 : (int)i; }
  int indexOf(const String &s, size_t from) const { auto i = find(s, from); return i == npos ? -1 : (int)i; }
  void toUpperCase() { for (char &c : *this) if (c >= 'a' && c <= 'z') c -= 32; }
  void toLowerCase() { for (char &c : *this) if (c >= 'A' && c <= 'Z') c += 32; }
  void replace(const String &a, const String &b) { if (a.size()) for (size_t i = 0; (i = find(a, i)) != npos; i += b.size()) std::string::replace(i, a.size(), b); }
  void remove(size_t i, size_t n = npos) { if (i < size()) erase(i, n); }
  double toDouble() const { return strtod(c_str(), nullptr); }
  long toInt() const { return strtol(c_str(), nullptr, 10); }
  float toFloat() const { return strtof(c_str(), nullptr); }
  int indexOf(const String &s) const { auto i = find(s); return i == npos ? -1 : (int)i; }
  bool startsWith(const String &s) const { return rfind(s, 0) == 0; }
  bool equals(const String &s) const { return *this == s; }
  String substring(size_t a, size_t b = npos) const { return a >= size() ? String() : String(substr(a, b == npos ? npos : b - a)); }
  void trim() { const char *w = " \t\r\n"; erase(0, find_first_not_of(w)); erase(find_last_not_of(w) + 1); }
};
template <class T> String operator+(const String &a, const T &b) { std::string s = a; s += String(b); return s; }
inline String operator+(const char *a, const String &b) { std::string s = a; s += b; return s; }

// print, println et printf, partagés par Serial et par l'écran.
class Print {
public:
  virtual ~Print() = default;
  virtual void emit(const char *data, size_t size) = 0;
  template <class T> void print(const T &v) { String s(v); emit(s.data(), s.size()); }
  template <class T> void print(const T &v, int format) { print(String(v, format)); }
  template <class T> void println(const T &v, int format) { print(v, format); println(); }
  template <class T> void println(const T &v) { print(v); emit("\n", 1); }
  void println() { emit("\n", 1); }
  __attribute__((format(printf, 2, 3))) void printf(const char *format, ...) {
    char b[512]; va_list a; va_start(a, format); int n = vsnprintf(b, sizeof b, format, a); va_end(a);
    if (n > 0) emit(b, std::min<size_t>(n, sizeof b - 1));
  }
};
class HardwareSerial : public Print {
public:
  void begin(unsigned long) {}
  void emit(const char *data, size_t size) override { host_serial_write(data, (int)size); }
  size_t write(uint8_t c) { emit((const char *)&c, 1); return 1; }
  size_t write(const uint8_t *data, size_t size) { emit((const char *)data, size); return size; }
  int available() { return host_serial_available(); }
  int read() { return host_serial_read(); }
  String readString() { return readStringUntil(-1); }
  long parseInt() { return readStringUntil('\n').toInt(); }
  float parseFloat() { return readStringUntil('\n').toFloat(); }
  void flush() {}
  void setTimeout(unsigned long ms) { timeout_ = ms; }
  String readStringUntil(int end) {
    String s;
    for (unsigned long start = millis(); millis() - start < timeout_;) {
      int c = read();
      if (c < 0) { delay(1); continue; }
      if (c == end) break;
      s += (char)c;
    }
    return s;
  }
  explicit operator bool() const { return true; }
private:
  unsigned long timeout_ = 1000;
};
inline HardwareSerial Serial;
#include "freertos/queue.h"  // comme sur l'ESP32
#endif  // __cplusplus
