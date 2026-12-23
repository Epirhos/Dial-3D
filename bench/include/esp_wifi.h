// Banc d'essai : la radio sert seulement à ESP-NOW, entre Dials simulés. Aucun réseau Wi-Fi n'est simulé.
#pragma once
#include "Arduino.h"
#include "esp_err.h"
HOST(radio_listen) void host_radio_listen(int channel);  // 0 : n'écoute pas
HOST(radio_mac) void host_radio_mac(void *mac);

#define ESP_ERR_WIFI_NOT_INIT (ESP_ERR_WIFI_BASE + 1)
#define ESP_ERR_WIFI_NOT_STARTED (ESP_ERR_WIFI_BASE + 2)
typedef enum { WIFI_MODE_NULL, WIFI_MODE_STA, WIFI_MODE_AP, WIFI_MODE_APSTA } wifi_mode_t;
typedef enum { WIFI_IF_STA, WIFI_IF_AP } wifi_interface_t;
typedef enum { WIFI_SECOND_CHAN_NONE, WIFI_SECOND_CHAN_ABOVE, WIFI_SECOND_CHAN_BELOW } wifi_second_chan_t;
#define ESP_IF_WIFI_STA WIFI_IF_STA
#define ESP_IF_WIFI_AP WIFI_IF_AP

struct SimRadio {
  wifi_mode_t mode = WIFI_MODE_NULL;
  uint8_t channel = 1;
  bool espNow = false;
  void apply() { host_radio_listen(mode != WIFI_MODE_NULL && espNow ? channel : 0); }
};
inline SimRadio simRadio;
inline esp_err_t esp_wifi_set_channel(uint8_t channel, wifi_second_chan_t) {
  if (simRadio.mode == WIFI_MODE_NULL) return ESP_ERR_WIFI_NOT_STARTED;
  if (channel < 1 || channel > 13) return ESP_ERR_INVALID_ARG;
  simRadio.channel = channel;
  simRadio.apply();
  return ESP_OK;
}
inline esp_err_t esp_wifi_get_channel(uint8_t *channel, wifi_second_chan_t *second) { *channel = simRadio.channel; if (second) *second = WIFI_SECOND_CHAN_NONE; return ESP_OK; }
inline esp_err_t esp_wifi_get_mac(wifi_interface_t, uint8_t mac[6]) { host_radio_mac(mac); return ESP_OK; }
