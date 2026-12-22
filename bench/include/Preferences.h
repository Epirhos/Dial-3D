// Banc d'essai : mémoire NVS. Son contenu survit à une coupure d'alimentation, pas la SRAM.
#pragma once
#include "Arduino.h"
HOST(nvs_get) int host_nvs_get(const char *key, void *data, int capacity);
HOST(nvs_put) void host_nvs_put(const char *key, const void *data, int size);
HOST(nvs_remove) void host_nvs_remove(const char *prefix_or_key, int all);

class Preferences {
public:
  bool begin(const char *space, bool readOnly = false) { prefix_ = std::string(space) + "/"; readOnly_ = readOnly; return true; }
  void end() { prefix_.clear(); }
  bool clear() { if (!writable()) return false; host_nvs_remove(prefix_.c_str(), 1); return true; }
  bool remove(const char *key) { if (!writable()) return false; host_nvs_remove(path(key).c_str(), 0); return true; }
  bool isKey(const char *key) { return !prefix_.empty() && host_nvs_get(path(key).c_str(), nullptr, 0) >= 0; }
  size_t getBytesLength(const char *key) { return isKey(key) ? host_nvs_get(path(key).c_str(), nullptr, 0) : 0; }
  size_t putBytes(const char *key, const void *data, size_t size) { if (!writable()) return 0; host_nvs_put(path(key).c_str(), data, (int)size); return size; }
  size_t getBytes(const char *key, void *data, size_t capacity) { size_t n = getBytesLength(key); return n && n <= capacity ? host_nvs_get(path(key).c_str(), data, (int)capacity) : 0; }
  size_t putString(const char *key, const char *v) { return putBytes(key, v, strlen(v)); }
  String getString(const char *key, const char *fallback = "") { if (!isKey(key)) return fallback; std::string s(getBytesLength(key), 0); getBytes(key, s.data(), s.size()); return s; }
#define NVS_TYPE(Name, T) \
  size_t put##Name(const char *key, T v) { return putBytes(key, &v, sizeof v); } \
  T get##Name(const char *key, T fallback = T()) { T v; return getBytes(key, &v, sizeof v) == sizeof v ? v : fallback; }
  NVS_TYPE(Int, int32_t) NVS_TYPE(UInt, uint32_t) NVS_TYPE(Short, int16_t) NVS_TYPE(UShort, uint16_t)
  NVS_TYPE(Char, int8_t) NVS_TYPE(UChar, uint8_t) NVS_TYPE(Bool, bool) NVS_TYPE(Float, float)
#undef NVS_TYPE
private:
  bool writable() const { return !prefix_.empty() && !readOnly_; }
  std::string path(const char *key) const { return prefix_ + key; }
  std::string prefix_;
  bool readOnly_ = false;
};
