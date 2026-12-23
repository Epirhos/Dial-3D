// Banc d'essai : ESP-NOW entre les Dials simulés de la page. Aucune onde ne sort du PC.
// Les fonctions de réception et d'envoi acceptent la forme d'Arduino-ESP32 2.x et celle de 3.x.
#pragma once
#include "esp_wifi.h"
#include <vector>
HOST(radio_send) void host_radio_send(const void *to, const void *data, int size, int channel);
HOST(radio_next) int host_radio_next(void *from, void *to, void *data);  // taille, ou -1
HOST(radio_status) int host_radio_status(void *to);                       // 0 reçu, 1 perdu, -1 rien de nouveau

#define ESP_ERR_ESPNOW_BASE (ESP_ERR_WIFI_BASE + 100)
#define ESP_ERR_ESPNOW_NOT_INIT (ESP_ERR_ESPNOW_BASE + 1)
#define ESP_ERR_ESPNOW_ARG (ESP_ERR_ESPNOW_BASE + 2)
#define ESP_ERR_ESPNOW_NO_MEM (ESP_ERR_ESPNOW_BASE + 3)
#define ESP_ERR_ESPNOW_FULL (ESP_ERR_ESPNOW_BASE + 4)
#define ESP_ERR_ESPNOW_NOT_FOUND (ESP_ERR_ESPNOW_BASE + 5)
#define ESP_ERR_ESPNOW_INTERNAL (ESP_ERR_ESPNOW_BASE + 6)
#define ESP_ERR_ESPNOW_EXIST (ESP_ERR_ESPNOW_BASE + 7)
#define ESP_ERR_ESPNOW_IF (ESP_ERR_ESPNOW_BASE + 8)
#define ESP_NOW_ETH_ALEN 6
#define ESP_NOW_KEY_LEN 16
#define ESP_NOW_MAX_TOTAL_PEER_NUM 20
#define ESP_NOW_MAX_DATA_LEN 250

typedef enum { ESP_NOW_SEND_SUCCESS, ESP_NOW_SEND_FAIL } esp_now_send_status_t;
typedef struct esp_now_peer_info {
  uint8_t peer_addr[ESP_NOW_ETH_ALEN], lmk[ESP_NOW_KEY_LEN], channel;
  wifi_interface_t ifidx;
  bool encrypt;
  void *priv;
} esp_now_peer_info_t;
typedef struct { uint8_t *src_addr, *des_addr; void *rx_ctrl; } esp_now_recv_info_t;
typedef struct { uint8_t *des_addr, *src_addr; } wifi_tx_info_t;
typedef wifi_tx_info_t esp_now_send_info_t;

struct SimEspNow {
  std::vector<esp_now_peer_info_t> peers;
  void (*recv2)(const uint8_t *, const uint8_t *, int) = nullptr;
  void (*recv3)(const esp_now_recv_info_t *, const uint8_t *, int) = nullptr;
  void (*send2)(const uint8_t *, esp_now_send_status_t) = nullptr;
  void (*send3)(const wifi_tx_info_t *, esp_now_send_status_t) = nullptr;
  esp_now_peer_info_t *find(const uint8_t *mac) { for (auto &p : peers) if (!memcmp(p.peer_addr, mac, 6)) return &p; return nullptr; }
};
inline SimEspNow simEspNow;

inline esp_err_t esp_now_init() {
  if (simRadio.mode == WIFI_MODE_NULL) return ESP_ERR_ESPNOW_INTERNAL;  // il faut d'abord WiFi.mode(WIFI_STA)
  simRadio.espNow = true;
  simRadio.apply();
  return ESP_OK;
}
inline esp_err_t esp_now_deinit() { simEspNow = {}; simRadio.espNow = false; simRadio.apply(); return ESP_OK; }
inline bool esp_now_is_peer_exist(const uint8_t *mac) { return simEspNow.find(mac); }
inline esp_err_t esp_now_add_peer(const esp_now_peer_info_t *peer) {
  if (!simRadio.espNow) return ESP_ERR_ESPNOW_NOT_INIT;
  if (!peer) return ESP_ERR_ESPNOW_ARG;
  if (peer->encrypt) { Serial.println("[simulateur] ESP-NOW chiffre : non simule."); return ESP_ERR_NOT_SUPPORTED; }
  if (simEspNow.find(peer->peer_addr)) return ESP_ERR_ESPNOW_EXIST;
  if (simEspNow.peers.size() >= ESP_NOW_MAX_TOTAL_PEER_NUM) return ESP_ERR_ESPNOW_FULL;
  simEspNow.peers.push_back(*peer);
  return ESP_OK;
}
inline esp_err_t esp_now_del_peer(const uint8_t *mac) {
  if (!simRadio.espNow) return ESP_ERR_ESPNOW_NOT_INIT;
  auto *peer = simEspNow.find(mac);
  if (!peer) return ESP_ERR_ESPNOW_NOT_FOUND;
  simEspNow.peers.erase(simEspNow.peers.begin() + (peer - simEspNow.peers.data()));
  return ESP_OK;
}
inline esp_err_t esp_now_send(const uint8_t *mac, const uint8_t *data, size_t size) {
  if (!simRadio.espNow) return ESP_ERR_ESPNOW_NOT_INIT;
  if (!data || !size || size > ESP_NOW_MAX_DATA_LEN) return ESP_ERR_ESPNOW_ARG;
  if (!mac) {  // sans adresse : à chaque appareil enregistré
    if (simEspNow.peers.empty()) return ESP_ERR_ESPNOW_NOT_FOUND;
    for (auto &p : simEspNow.peers) host_radio_send(p.peer_addr, data, (int)size, simRadio.channel);
    return ESP_OK;
  }
  auto *peer = simEspNow.find(mac);
  if (!peer) return ESP_ERR_ESPNOW_NOT_FOUND;
  if (peer->channel && peer->channel != simRadio.channel) return ESP_ERR_ESPNOW_ARG;
  host_radio_send(mac, data, (int)size, simRadio.channel);
  return ESP_OK;
}
inline esp_err_t esp_now_register_recv_cb(void (*f)(const uint8_t *, const uint8_t *, int)) { simEspNow.recv2 = f; simEspNow.recv3 = nullptr; return simRadio.espNow ? ESP_OK : ESP_ERR_ESPNOW_NOT_INIT; }
inline esp_err_t esp_now_register_recv_cb(void (*f)(const esp_now_recv_info_t *, const uint8_t *, int)) { simEspNow.recv3 = f; simEspNow.recv2 = nullptr; return simRadio.espNow ? ESP_OK : ESP_ERR_ESPNOW_NOT_INIT; }
inline esp_err_t esp_now_unregister_recv_cb() { simEspNow.recv2 = nullptr; simEspNow.recv3 = nullptr; return ESP_OK; }
inline esp_err_t esp_now_register_send_cb(void (*f)(const uint8_t *, esp_now_send_status_t)) { simEspNow.send2 = f; simEspNow.send3 = nullptr; return simRadio.espNow ? ESP_OK : ESP_ERR_ESPNOW_NOT_INIT; }
inline esp_err_t esp_now_register_send_cb(void (*f)(const wifi_tx_info_t *, esp_now_send_status_t)) { simEspNow.send3 = f; simEspNow.send2 = nullptr; return simRadio.espNow ? ESP_OK : ESP_ERR_ESPNOW_NOT_INIT; }
inline esp_err_t esp_now_unregister_send_cb() { simEspNow.send2 = nullptr; simEspNow.send3 = nullptr; return ESP_OK; }

// Appelée par bench/runtime.js entre deux tours de loop(), à la place de la tâche Wi-Fi.
extern "C" __attribute__((used, export_name("bench_radio"))) inline void bench_radio() {
  uint8_t from[6], to[6], data[ESP_NOW_MAX_DATA_LEN];
  for (int size; (size = host_radio_next(from, to, data)) >= 0;) {
    if (simEspNow.recv2) simEspNow.recv2(from, data, size);
    else if (simEspNow.recv3) { esp_now_recv_info_t info = {from, to, nullptr}; simEspNow.recv3(&info, data, size); }
  }
  for (int status; (status = host_radio_status(to)) >= 0;) {
    if (simEspNow.send2) simEspNow.send2(to, (esp_now_send_status_t)status);
    else if (simEspNow.send3) { host_radio_mac(from); wifi_tx_info_t info = {to, from}; simEspNow.send3(&info, (esp_now_send_status_t)status); }
  }
}
