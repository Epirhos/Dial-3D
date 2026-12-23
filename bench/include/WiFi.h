// Banc d'essai : de quoi préparer ESP-NOW. Se connecter à un réseau provoque une erreur de compilation.
#pragma once
#include "esp_wifi.h"
#define WIFI_OFF WIFI_MODE_NULL
#define WIFI_STA WIFI_MODE_STA
#define WIFI_AP WIFI_MODE_AP
#define WIFI_AP_STA WIFI_MODE_APSTA
#define NOT_SIMULATED __attribute__((unavailable("reseau Wi-Fi non simule")))
class WiFiClass {
public:
  bool mode(wifi_mode_t mode) { simRadio.mode = mode; if (mode == WIFI_MODE_NULL) simRadio.channel = 1; simRadio.apply(); return true; }
  wifi_mode_t getMode() const { return simRadio.mode; }
  bool disconnect(bool off = false, bool = false) { if (off) mode(WIFI_MODE_NULL); return true; }
  void setSleep(bool) {}
  int32_t channel() const { return simRadio.channel; }
  int setChannel(uint8_t channel) { return esp_wifi_set_channel(channel, WIFI_SECOND_CHAN_NONE); }
  uint8_t *macAddress(uint8_t *mac) { host_radio_mac(mac); return mac; }
  String macAddress() { uint8_t m[6]; char text[18]; macAddress(m); snprintf(text, sizeof text, "%02X:%02X:%02X:%02X:%02X:%02X", m[0], m[1], m[2], m[3], m[4], m[5]); return text; }
  template <class... T> NOT_SIMULATED int begin(T...);
  template <class... T> NOT_SIMULATED bool softAP(T...);
  template <class... T> NOT_SIMULATED int scanNetworks(T...);
  NOT_SIMULATED int status();
};
#undef NOT_SIMULATED
inline WiFiClass WiFi;
